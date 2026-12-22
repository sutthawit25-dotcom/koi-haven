import * as THREE from 'three'
import { atmos, L_BLEND, L_MAIN, L_UNDER, refs, U } from './shared'
import { drawQuad, FS_VERT } from './bakeTextures'
import { SIM_SIZE } from '../utils/pondShape'

/** Uniforms available to anything drawn in the blend pass (water, spray, mist). */
export const P = {
  uScene: { value: null as THREE.Texture | null }, uDepth: { value: null as THREE.Texture | null }, uReflect: { value: null as THREE.Texture | null },
  uReflectM: { value: new THREE.Matrix4() }, uInvVP: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2(1, 1) },
  uReflOn: { value: 1 }, uUnder: { value: 0 }, uFx: { value: 1 }, uZenith: { value: atmos.zenith }, uHorizon: { value: atmos.horizon },
}
export const WORLD_FROM_DEPTH = /* glsl */ `
uniform sampler2D uScene; uniform sampler2D uDepth; uniform mat4 uInvVP; uniform vec3 uCam; uniform vec2 uRes; uniform float uUnder;
vec3 worldAt(vec2 uv){ vec4 c=uInvVP*vec4(vec3(uv,texture2D(uDepth,uv).r)*2.0-1.0,1.0); return c.xyz/c.w; }
/* water colour seen through \`d\` metres */
vec3 waterT(float d){ return exp(-d*vec3(0.46,0.145,0.19)); }
`
const half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }

/**
 * Frame graph:  main (HDR, MSAA) -> mirror -> copy + water + transparents -> bloom / light shafts -> screen
 */
export class Pipeline {
  private A!: THREE.WebGLRenderTarget; private B!: THREE.WebGLRenderTarget; private R!: THREE.WebGLRenderTarget
  private bloom: THREE.WebGLRenderTarget[] = []
  private rays!: THREE.WebGLRenderTarget
  private mirror = new THREE.PerspectiveCamera()
  private size = new THREE.Vector2()
  private copy: THREE.ShaderMaterial; private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private ray: THREE.ShaderMaterial; private out: THREE.ShaderMaterial
  private sunScreen = new THREE.Vector3()
  private n = 0

  constructor(private gl: THREE.WebGLRenderer, private msaa: number, private reflectScale: number, shafts: number) {
    const mk = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, extra: THREE.ShaderMaterialParameters = {}) =>
      new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...extra })
    this.copy = mk(/* glsl */ `varying vec2 vUv; ${WORLD_FROM_DEPTH} uniform vec3 uScatter; uniform vec3 uSunCol; uniform vec3 uAmbCol; uniform vec3 uSunDir; uniform sampler2D uCaustics; uniform float uTime;
      void main(){ vec3 c=texture2D(uScene,vUv).rgb; float z=texture2D(uDepth,vUv).r;
        if(uUnder>0.5){ vec3 w=worldAt(vUv); vec3 d=w-uCam; float l=length(d); d/=l; if(d.y>0.0) l=min(l,-uCam.y/d.y); l=min(l,30.0);
          vec3 T=waterT(l*0.55); vec3 S=uScatter*(uSunCol*max(uSunDir.y,0.1)*0.42+uAmbCol)*mix(0.28,0.75,smoothstep(-0.6,0.5,d.y)); c=c*T+S*(1.0-T);
          ${shafts ? `float a=0.0, j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5); float m=min(l,8.0);
          for(int i=0;i<${shafts};i++){ float t=(float(i)+j)/${shafts}.0*m; vec3 p=uCam+d*t; vec2 q=p.xz-uSunDir.xz/max(uSunDir.y,0.25)*p.y; a+=max(textureLod(uCaustics,q/${SIM_SIZE.toFixed(2)}+0.5,1.5).r-1.15,0.0)*exp(-t*0.28)*exp(p.y*0.6); }
          c+=uSunCol*vec3(0.55,1.0,0.9)*a*m*${(0.085 / Math.max(shafts, 1)).toFixed(5)};` : ''} }
        gl_FragColor=vec4(c,1.0); gl_FragDepth=z; }`, { ...P, ...U }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth })
    this.down = mk(/* glsl */ `varying vec2 vUv; uniform sampler2D t; uniform vec2 e; uniform float first; uniform float expo;
      vec3 s(vec2 o){ vec3 c=min(texture2D(t,vUv+o*e).rgb,vec3(24.0)); if(first>0.5){ c*=expo; float l=max(c.r,max(c.g,c.b)); c*=smoothstep(0.85,2.2,l); c/=1.0+l*0.12; } return c; }
      void main(){ gl_FragColor=vec4((s(vec2(-1.0))+s(vec2(1.0))+s(vec2(1.0,-1.0))+s(vec2(-1.0,1.0))+s(vec2(0.0))*2.0)/6.0,1.0); }`, { t: { value: null }, e: { value: new THREE.Vector2() }, first: { value: 0 }, expo: { value: 1 } })
    this.up = mk(/* glsl */ `varying vec2 vUv; uniform sampler2D t; uniform vec2 e;
      void main(){ vec3 c=vec3(0.0); for(int i=0;i<8;i++){ float a=float(i)*0.7854; c+=texture2D(t,vUv+vec2(cos(a),sin(a))*e*1.5).rgb; } gl_FragColor=vec4(c/8.0*0.72,1.0); }`, { t: { value: null }, e: { value: new THREE.Vector2() } },
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })
    this.ray = mk(/* glsl */ `varying vec2 vUv; uniform sampler2D uDepth; uniform vec2 sun; uniform float asp; uniform vec3 col;
      void main(){ vec2 d=(sun-vUv); float a=0.0, j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5);
        for(int i=0;i<28;i++){ vec2 u=vUv+d*(float(i)+j)/28.0*0.92; float sky=step(0.99999,texture2D(uDepth,u).r); vec2 q=(u-sun)*vec2(asp,1.0); a+=sky*exp(-dot(q,q)*7.0)*(1.0-float(i)/34.0); }
        gl_FragColor=vec4(col*a/28.0,1.0); }`, { uDepth: P.uDepth, sun: { value: new THREE.Vector2() }, asp: { value: 1 }, col: { value: new THREE.Color() } })
    this.out = mk(/* glsl */ `varying vec2 vUv; uniform sampler2D t; uniform sampler2D b; uniform sampler2D r; uniform float expo; uniform float fade; uniform float under; uniform float uTime; uniform float asp;
      vec3 aces(vec3 v){ const mat3 I=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777); const mat3 O=mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602);
        v=I*v; vec3 a=v*(v+0.0245786)-0.000090537,c=v*(0.983729*v+0.4329510)+0.238081; return clamp(O*(a/c),0.0,1.0); }
      void main(){ vec2 uv=vUv; if(under>0.5) uv+=vec2(sin(uv.y*9.0+uTime*0.9),cos(uv.x*8.0+uTime*0.8))*0.0016;
        vec3 c=texture2D(t,uv).rgb*expo; c+=texture2D(b,uv).rgb*0.11; c+=texture2D(r,uv).rgb*expo;
        c=aces(c*1.28); float l=dot(c,vec3(0.2126,0.7152,0.0722)); c=mix(vec3(l),c,1.10);
        vec2 q=(vUv-0.5)*vec2(min(asp,1.4),1.0); c*=1.0-0.42*smoothstep(0.35,1.05,length(q)*1.25);
        c=mix(12.92*c,1.055*pow(max(c,vec3(0.0)),vec3(1.0/2.4))-0.055,step(0.0031308,c));
        c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23))+uTime)*43758.5)-0.5)/200.0; gl_FragColor=vec4(c*(1.0-fade),1.0); }`,
      { t: { value: null }, b: { value: null }, r: { value: null }, expo: { value: 1 }, fade: { value: 0 }, under: P.uUnder, uTime: U.uTime, asp: { value: 1 } })
  }

  private resize(w: number, h: number) {
    if (this.size.x === w && this.size.y === h) return
    this.disposeTargets()
    this.size.set(w, h)
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType)
    this.A = new THREE.WebGLRenderTarget(w, h, { ...half, samples: this.msaa, depthTexture: depth })
    this.B = new THREE.WebGLRenderTarget(w, h, { ...half })
    this.R = new THREE.WebGLRenderTarget(Math.max(2, Math.round(w * this.reflectScale)), Math.max(2, Math.round(h * this.reflectScale)), { ...half, samples: this.msaa ? 2 : 0 })
    this.rays = new THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), { ...half, depthBuffer: false })
    this.bloom = [1, 2, 3, 4, 5].map((k) => new THREE.WebGLRenderTarget(Math.max(2, w >> k), Math.max(2, h >> k), { ...half, depthBuffer: false }))
    P.uScene.value = this.A.texture; P.uDepth.value = depth; P.uReflect.value = this.R.texture; P.uRes.value.set(w, h)
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, opt: { reflect: boolean; shadowEvery: number }) {
    const { gl } = this
    gl.getDrawingBufferSize(_v2)
    this.resize(_v2.x, _v2.y)
    const under = cam.position.y < 0
    refs.underwater = under
    P.uUnder.value = under ? 1 : 0
    P.uReflOn.value = opt.reflect && !under ? 1 : 0
    cam.updateMatrixWorld()
    P.uCam.value.copy(cam.position)
    P.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); P.uInvVP.value.copy(P.uVP.value).invert()

    gl.autoClear = false
    gl.setClearColor(0x000000, 1)
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = this.n++ % opt.shadowEvery === 0 || refs.shadowDirty
    refs.shadowDirty = false

    cam.layers.set(L_MAIN); cam.layers.enable(L_UNDER)
    gl.setRenderTarget(this.A); gl.clear(); gl.render(scene, cam)

    if (P.uReflOn.value) {
      this.aimMirror(cam)
      gl.setRenderTarget(this.R); gl.clear(); gl.render(scene, this.mirror)
    }

    gl.setRenderTarget(this.B); gl.clear()
    drawQuad(gl, this.copy, this.B)
    cam.layers.set(L_BLEND)
    gl.render(scene, cam)
    cam.layers.set(L_MAIN); cam.layers.enable(L_UNDER)

    // bloom
    let src = this.B
    for (const [i, rt] of this.bloom.entries()) {
      this.down.uniforms.t.value = src.texture; this.down.uniforms.first.value = i === 0 ? 1 : 0; this.down.uniforms.expo.value = atmos.exposure
      this.down.uniforms.e.value.set(1 / src.width, 1 / src.height)
      drawQuad(gl, this.down, rt); src = rt
    }
    for (let i = this.bloom.length - 1; i > 0; i--) {
      this.up.uniforms.t.value = this.bloom[i].texture; this.up.uniforms.e.value.set(1 / this.bloom[i].width, 1 / this.bloom[i].height)
      drawQuad(gl, this.up, this.bloom[i - 1])
    }
    // light shafts through the leaves
    const s = this.sunScreen.copy(cam.position).addScaledVector(U.uSunDir.value, 80).project(cam)
    const facing = cam.getWorldDirection(_v3).dot(U.uSunDir.value)
    const k = under ? 0 : Math.max(0, facing) * (0.10 + 0.20 * atmos.mist) * Math.max(0, 1 - Math.max(Math.abs(s.x), Math.abs(s.y)) * 0.35)
    ;(this.ray.uniforms.col.value as THREE.Color).copy(U.uSunCol.value).multiplyScalar(k)
    this.ray.uniforms.sun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); this.ray.uniforms.asp.value = _v2.x / _v2.y
    if (k > 0.001) drawQuad(gl, this.ray, this.rays)
    else { gl.setRenderTarget(this.rays); gl.clear() }

    const o = this.out.uniforms
    o.t.value = this.B.texture; o.b.value = this.bloom[0].texture; o.r.value = this.rays.texture; o.expo.value = atmos.exposure; o.fade.value = refs.fade; o.asp.value = _v2.x / _v2.y
    drawQuad(gl, this.out, null)

    if (refs.capture) {
      const cb = refs.capture
      refs.capture = null
      gl.domElement.toBlob(cb, 'image/png') // same task as the draw, so the buffer is still intact
    }
  }

  /** Camera mirrored in the water plane, with an oblique near plane so nothing below the surface leaks in. */
  private aimMirror(cam: THREE.PerspectiveCamera) {
    const m = this.mirror
    m.position.copy(cam.position); m.position.y *= -1
    cam.getWorldDirection(_v3); _look.copy(cam.position).add(_v3); _look.y *= -1
    m.up.set(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(_q)).reflect(_n)
    m.lookAt(_look)
    m.near = cam.near; m.far = cam.far; m.updateMatrixWorld(); m.projectionMatrix.copy(cam.projectionMatrix)
    P.uReflectM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse)
    _plane.set(_n, 0.015).applyMatrix4(m.matrixWorldInverse)
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant)
    const e = m.projectionMatrix.elements
    _qv.set((Math.sign(_clip.x) + e[8]) / e[0], (Math.sign(_clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    _clip.multiplyScalar(2 / _clip.dot(_qv))
    e[2] = _clip.x; e[6] = _clip.y; e[10] = _clip.z + 1; e[14] = _clip.w
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert()
    m.layers.set(L_MAIN)
  }

  private disposeTargets() {
    for (const r of [this.A, this.B, this.R, this.rays, ...this.bloom]) { r?.depthTexture?.dispose(); r?.dispose() }
    this.bloom = []
  }
  dispose() { this.disposeTargets(); this.size.set(0, 0); for (const m of [this.copy, this.down, this.up, this.ray, this.out]) m.dispose() }
}
const _v2 = new THREE.Vector2(), _v3 = new THREE.Vector3(), _look = new THREE.Vector3(), _q = new THREE.Quaternion(), _n = new THREE.Vector3(0, 1, 0)
const _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _qv = new THREE.Vector4()
