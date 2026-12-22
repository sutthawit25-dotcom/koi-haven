import * as THREE from 'three'
import { U } from './shared'
import { drawQuad, FS_VERT } from './bakeTextures'
import { FALL, POND_GLSL, SIM_SIZE } from '../utils/pondShape'
import { WAVE_GLSL } from '../utils/glsl'

const MAX_DROPS = 24
const rtOpts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }

/** GPU height-field ripples (r = height, g = velocity, b = pond mask) and the caustics they focus. */
export class WaterSim {
  private a: THREE.WebGLRenderTarget
  private b: THREE.WebGLRenderTarget
  private caustics: THREE.WebGLRenderTarget
  private step: THREE.ShaderMaterial
  private cScene = new THREE.Scene()
  private cCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private cMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private queue: number[][] = []
  private acc = 0
  private drops = Array.from({ length: MAX_DROPS }, () => new THREE.Vector4())

  constructor(private gl: THREE.WebGLRenderer, size: number, causticSize: number, grid: number) {
    this.a = new THREE.WebGLRenderTarget(size, size, rtOpts)
    this.b = new THREE.WebGLRenderTarget(size, size, rtOpts)
    this.caustics = new THREE.WebGLRenderTarget(causticSize, causticSize, { ...rtOpts, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    U.uSimTexel.value = 1 / size
    const init = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, blending: THREE.NoBlending,
      fragmentShader: `varying vec2 vUv; ${POND_GLSL} void main(){ vec2 p=(vUv-0.5)*${SIM_SIZE.toFixed(2)}; gl_FragColor=vec4(0.0,0.0,step(bankDistance(p),0.12),1.0); }`,
    })
    drawQuad(gl, init, this.a); drawQuad(gl, init, this.b); init.dispose()
    this.step = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, blending: THREE.NoBlending, depthTest: false,
      uniforms: { t: { value: null }, e: { value: 1 / size }, d: { value: this.drops }, n: { value: 0 } },
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D t; uniform float e; uniform vec4 d[${MAX_DROPS}]; uniform int n;
        void main(){ vec4 c=texture2D(t,vUv);
          if(c.b<0.5){ gl_FragColor=vec4(0.0,0.0,0.0,1.0); return; }
          vec4 l=texture2D(t,vUv-vec2(e,0.0)),r=texture2D(t,vUv+vec2(e,0.0)),u=texture2D(t,vUv+vec2(0.0,e)),b=texture2D(t,vUv-vec2(0.0,e));
          float avg=(mix(c.r,l.r,l.b)+mix(c.r,r.r,r.b)+mix(c.r,u.r,u.b)+mix(c.r,b.r,b.b))*0.25;
          c.g+=(avg-c.r)*1.05; c.g*=0.9935; c.r+=c.g; c.r*=0.9985;
          vec2 p=(vUv-0.5)*${SIM_SIZE.toFixed(2)};
          for(int i=0;i<${MAX_DROPS};i++){ if(i>=n) break; float k=max(0.0,1.0-length(p-d[i].xy)/d[i].z); c.r+=(0.5-cos(k*3.14159)*0.5)*d[i].w; }
          c.r=clamp(c.r,-0.25,0.25); gl_FragColor=c; }`,
    })
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `varying vec2 vO; varying vec2 vN; ${WAVE_GLSL(SIM_SIZE)}
        void main(){ vec2 p=position.xy*${(SIM_SIZE / 2).toFixed(3)}; vec2 g=windWave(p).xy*uWaveAmp*0.62+simGrad(p)*0.75;
          g=g/(1.0+0.9*length(g)); vO=p; vN=p-g*1.05; gl_Position=vec4(vN/${(SIM_SIZE / 2).toFixed(3)},0.0,1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vO; varying vec2 vN;
        void main(){ vec2 a=dFdx(vO),b=dFdy(vO),c=dFdx(vN),d=dFdy(vN); float o=abs(a.x*b.y-a.y*b.x),n=abs(c.x*d.y-c.y*d.x);
          gl_FragColor=vec4(vec3(min(o/max(n,1e-7),4.5)),1.0); }`,
    })
    this.cMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, grid, grid), mat)
    this.cMesh.frustumCulled = false
    this.cScene.add(this.cMesh)
    U.uSim.value = this.a.texture
    U.uCaustics.value = this.caustics.texture
  }

  /** Disturb the surface. Radius in metres, strength in metres of displacement. */
  drop(x: number, z: number, radius: number, strength: number) {
    if (this.queue.length < 160) this.queue.push([x, z, Math.max(radius, 0.07), strength])
  }

  update(dt: number, caustics: boolean) {
    const { gl } = this
    this.acc = Math.min(this.acc + dt, 3 / 60)
    while (this.acc >= 1 / 60) {
      this.acc -= 1 / 60
      // the waterfall keeps feeding ripples into the pond
      for (let i = 0; i < 3; i++) this.drop(FALL.x + (Math.random() - 0.5) * 1.05, FALL.z + (Math.random() - 0.5) * 0.3, 0.13, (Math.random() - 0.5) * 0.05)
      const n = Math.min(this.queue.length, MAX_DROPS)
      for (let i = 0; i < n; i++) this.drops[i].fromArray(this.queue[i])
      this.queue.splice(0, n)
      this.step.uniforms.n.value = n
      this.step.uniforms.t.value = this.a.texture
      drawQuad(gl, this.step, this.b)
      ;[this.a, this.b] = [this.b, this.a]
    }
    U.uSim.value = this.a.texture
    if (caustics) {
      gl.setRenderTarget(this.caustics)
      gl.setClearColor(0x000000, 1)
      gl.clear(true, false, false)
      gl.render(this.cScene, this.cCam)
    }
  }

  dispose() {
    this.a.dispose(); this.b.dispose(); this.caustics.dispose(); this.step.dispose()
    this.cMesh.geometry.dispose(); this.cMesh.material.dispose()
  }
}

/** Current simulation; safe to call before it exists. */
export const water = { sim: null as WaterSim | null, drop(x: number, z: number, r: number, s: number) { this.sim?.drop(x, z, r, s) } }
