import * as THREE from 'three'
import { U } from './shared'
import { SIM_SIZE } from '../utils/pondShape'

interface Opts {
  key: string
  uniforms?: Record<string, { value: unknown }>
  vertexHead?: string
  /** may edit `transformed` (local position) and `objectNormal` */
  deform?: string
  /** may edit `wp` (world position), e.g. for wind */
  world?: string
  fragmentHead?: string
  /** runs after map/vertex colours; may edit diffuseColor and set `bumpH` */
  color?: string
  bump?: number
  rough?: string
  emissive?: string
  leaf?: boolean
  /** keep the authored normal on both faces (grass, petals) */
  oneNormal?: boolean
  /** `color` fills bumpD (height change per screen pixel) from extra samples: smoother than dFdx */
  bumpGrad?: boolean
}

const FRAG_HEAD = /* glsl */ `
varying vec3 vWPos; varying vec3 vWN;
uniform sampler2D uCaustics; uniform float uCausticAmt; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uWet;
vec3 bumpNormal(vec3 pos, vec3 N, vec2 dh, float k, float fd){
  vec3 sx=dFdx(pos), sy=dFdy(pos); dh*=k;
  vec3 r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1)*fd;
  vec3 g=sign(det)*(dh.x*r1+dh.y*r2); return normalize(abs(det)*N-g);
}
float causticAt(vec3 p){
  vec2 q=p.xz-uSunDir.xz/max(uSunDir.y,0.25)*p.y;
  return texture2D(uCaustics,q/${SIM_SIZE.toFixed(2)}+0.5).r;
}
`

/** MeshStandardMaterial that knows about the pond: caustics, wet stone, wind, procedural surfaces. */
export function pondMaterial(params: THREE.MeshStandardMaterialParameters, o: Opts) {
  const m = new THREE.MeshStandardMaterial(params)
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; varying vec3 vWN; uniform float uTime; uniform float uWind; ${o.vertexHead ?? ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec3 transformedP=position; ${o.deform ? `{ vec3 transformed=position; ${o.deform} transformedP=transformed; }` : ''}`)
      .replace('#include <begin_vertex>', 'vec3 transformed=transformedP;')
      .replace('#include <project_vertex>', `
        vec4 wp=vec4(transformed,1.0); vec3 wn=objectNormal;
        #ifdef USE_INSTANCING
          wp=instanceMatrix*wp; wn=mat3(instanceMatrix)*wn;
        #endif
        wp=modelMatrix*wp; vWN=normalize(mat3(modelMatrix)*wn);
        ${o.world ?? ''}
        vWPos=wp.xyz; vec4 mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition=wp;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}${o.fragmentHead ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bumpH=0.0; vec2 bumpD=vec2(0.0); ${o.color ?? ''}
        { float wet=max(uWet*0.7*smoothstep(-0.2,0.6,vWN.y),smoothstep(0.10,0.0,vWPos.y)); diffuseColor.rgb*=1.0-0.38*wet*step(-0.02,vWPos.y); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${o.rough ?? ''} roughnessFactor*=1.0-0.5*max(uWet*smoothstep(0.0,0.8,vWN.y),smoothstep(0.12,0.0,vWPos.y)*step(-0.02,vWPos.y));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${o.bump ? `normal=bumpNormal(-vViewPosition,normal,${o.bumpGrad ? 'bumpD' : 'vec2(dFdx(bumpH),dFdy(bumpH))'},${o.bump.toFixed(4)},faceDirection);` : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float uw=smoothstep(0.02,-0.45,vWPos.y); float c=mix(1.0,causticAt(vWPos),uw*uCausticAmt);
          reflectedLight.directDiffuse*=c; reflectedLight.directSpecular*=mix(1.0,c*0.6,uw); }
        ${o.leaf ? `{ vec3 Lv=normalize((viewMatrix*vec4(uSunDir,0.0)).xyz); float bl=pow(max(dot(normalize(-vViewPosition),Lv),0.0),2.0);
          reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*0.12*(0.35+bl); }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emissive ?? ''}`)
    // cards and blades are lit with their outward normal on both faces
    if (o.leaf || o.oneNormal) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
    if (o.leaf) {
      s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>',
        `{ float a=diffuseColor.a; a=clamp((a-0.42)/max(fwidth(a),0.0001)+0.5,0.0,1.0); if(a<0.04) discard; diffuseColor.a=a; }`)
    }
  }
  m.customProgramCacheKey = () => 'pond-' + o.key
  return m
}

/** Wind sway in world space; `amount` scales the movement in metres. */
export const swayGLSL = (amount: number, base = '0.0') => /* glsl */ `
  { float hgt=max(wp.y-(${base}),0.0); float ph=wp.x*0.55+wp.z*0.4;
    float g=0.55+0.45*sin(uTime*0.45+ph*0.35);
    vec2 w=vec2(sin(uTime*1.25+ph)+0.45*sin(uTime*2.9+ph*2.3),0.6*sin(uTime*1.05+ph*1.3+1.0)+0.3*sin(uTime*3.4+ph*2.9));
    wp.xz+=w*g*uWind*${amount.toFixed(4)}*min(hgt,5.0);
    wp.y+=0.5*sin(uTime*4.2+ph*7.0+wp.y*5.0)*uWind*${(amount * 0.8).toFixed(4)}; }`
