import * as THREE from 'three'
import { NOISE_GLSL } from '../utils/glsl'

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const scene = new THREE.Scene()
quad.frustumCulled = false
scene.add(quad)

export const FS_VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }'

/** Draw a full-screen fragment shader into a render target. */
export function drawQuad(gl: THREE.WebGLRenderer, mat: THREE.Material, rt: THREE.WebGLRenderTarget | null, layer = 0) {
  quad.material = mat
  gl.setRenderTarget(rt, layer)
  gl.render(scene, cam)
}

function bake(gl: THREE.WebGLRenderer, size: number, main: string, half = false) {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
  })
  rt.texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
  const m = new THREE.ShaderMaterial({
    vertexShader: FS_VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    fragmentShader: `varying vec2 vUv; ${NOISE_GLSL} void main(){ vec2 p=vUv; vec4 o=vec4(1.0); ${main} gl_FragColor=o; }`,
  })
  drawQuad(gl, m, rt)
  gl.setRenderTarget(null)
  m.dispose()
  return rt.texture
}

export interface Baked { pebble: THREE.Texture; moss: THREE.Texture; rock: THREE.Texture; wood: THREE.Texture; wave: THREE.Texture }
export const tex = {} as Baked

/** Colours are stored square-rooted (cheap gamma) with height in alpha. */
export function bakeAll(gl: THREE.WebGLRenderer, size: number) {
  tex.pebble = bake(gl, size, /* glsl */ `
    vec2 w=vec2(pfbm(p*8.0,8.0),pfbm(p*8.0+3.0,8.0))-0.5;
    vec3 a=pvoro(p*13.0+w*0.5,13.0), b=pvoro(p*31.0+w*0.8,31.0);
    float ha=smoothstep(0.0,0.42,a.y-a.x), hb=smoothstep(0.0,0.4,b.y-b.x);
    float big=step(0.42,a.z)*step(0.10,a.y-a.x);
    float id=mix(b.z,a.z*1.7-0.7,big); hb*=1.0-0.75*b.x*b.x; ha*=1.0-0.85*a.x*a.x; float h=mix(hb*0.45,0.30+ha*0.70,big);
    vec3 c1=vec3(0.40,0.36,0.30),c2=vec3(0.24,0.25,0.24),c3=vec3(0.62,0.57,0.48),c4=vec3(0.34,0.25,0.18);
    float k=fract(id*7.31); vec3 c=mix(c1,c2,smoothstep(0.2,0.6,k)); c=mix(c,c3,smoothstep(0.72,0.8,k)); c=mix(c,c4,smoothstep(0.92,0.96,k));
    c*=0.75+0.5*pfbm(p*48.0,48.0); c*=0.35+0.65*smoothstep(0.0,0.5,h);
    o=vec4(sqrt(c),h);`)
  tex.moss = bake(gl, size, /* glsl */ `
    float f=pfbm(p*12.0,12.0), g=pfbm(p*64.0,64.0), v=pvoro(p*44.0,44.0).x; float cl=pnoise(p*9.0+2.0,9.0);
    vec3 c=mix(vec3(0.050,0.085,0.020),vec3(0.125,0.170,0.035),smoothstep(0.3,0.7,f)); c=mix(c,vec3(0.17,0.19,0.06),smoothstep(0.55,0.9,cl)*0.5);
    float h=(1.0-v)*0.6+g*0.4; c*=0.35+1.1*h*h; o=vec4(sqrt(c),h);`)
  tex.rock = bake(gl, size, /* glsl */ `
    vec2 w=vec2(pfbm(p*5.0,5.0),pfbm(p*5.0+1.7,5.0))-0.5;
    float f=pfbm(p*6.0+w*1.2,6.0), r=1.0-abs(2.0*pfbm(p*9.0+w,9.0)-1.0), g=pfbm(p*50.0,50.0);
    float crack=smoothstep(0.0,0.06,pvoro(p*5.0+w*1.6,5.0).y-pvoro(p*5.0+w*1.6,5.0).x);
    float h=f*0.55+pow(r,3.0)*0.3+g*0.22; h*=0.72+0.28*crack;
    vec3 c=mix(vec3(0.115,0.118,0.112),vec3(0.34,0.33,0.30),smoothstep(0.25,0.75,f)); c=mix(c,vec3(0.28,0.23,0.17),smoothstep(0.55,0.75,pfbm(p*4.0+5.0,4.0))*0.6);
    c*=0.6+0.7*g; c*=0.55+0.45*crack; o=vec4(sqrt(c),h);`)
  tex.wood = bake(gl, size, /* glsl */ `
    float n=pfbm(vec2(p.x*4.0,p.y*4.0),4.0); float rings=pnoise(vec2(p.x*6.0,p.y*70.0+n*6.0),70.0*6.0);
    float fine=pnoise(vec2(p.x*16.0,p.y*256.0),256.0); float h=rings*0.6+fine*0.4;
    vec3 c=mix(vec3(0.085,0.046,0.026),vec3(0.30,0.175,0.095),h); c*=0.75+0.5*n; o=vec4(sqrt(c),h);`)
  // Sum of integer-frequency waves: tileable height with analytic slope (rg = slope, b = height).
  tex.wave = bake(gl, 512, /* glsl */ `
    vec3 s=vec3(0.0); for(int i=0;i<42;i++){ float fi=float(i); float a=h21(vec2(fi,1.3))*6.2831; float k=2.0+fi*0.42;
      vec2 kv=floor(vec2(cos(a),sin(a))*k+0.5); float l=max(length(kv),1.0); float am=0.30/pow(l,1.35); float ph=dot(kv,p)*6.28318+h21(vec2(fi,7.7))*6.2831;
      s.xy+=-sin(ph)*am*kv*0.36; s.z+=cos(ph)*am; } o=vec4(s,1.0);`, true)
}
