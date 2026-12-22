import * as THREE from 'three'
import { pondMaterial, swayGLSL } from './pondMaterial'
import { tex } from './bakeTextures'
import { leafTextures, type LeafKind } from '../utils/leafTextures'
import { SIM_SIZE } from '../utils/pondShape'
import { lampState } from './daylight'
import { atmos } from './shared'

const TRI = /* glsl */ `
uniform sampler2D tRock; uniform sampler2D tMoss; uniform sampler2D tPebble; uniform sampler2D tWood;
vec4 tri(sampler2D t, vec3 p, vec3 n){ vec3 b=pow(abs(n),vec3(4.0)); b/=b.x+b.y+b.z; vec4 c=texture2D(t,p.zy)*b.x+texture2D(t,p.xz)*b.y+texture2D(t,p.xy)*b.z; c.rgb*=c.rgb; return c; }
vec4 flat2(sampler2D t, vec2 p){ vec4 c=texture2D(t,p); c.rgb*=c.rgb; return c; }
`
/** Makes a flat thing ride the simulated surface, vertex by vertex. */
export const FLOAT_HEAD = 'uniform sampler2D uSim; uniform sampler2D uWave; uniform float uWaveAmp;'
export const FLOAT_WORLD = /* glsl */ `{ vec2 fuv=wp.xz/${SIM_SIZE.toFixed(2)}+0.5;
  float fh=texture2D(uSim,fuv).r*0.9+(texture2D(uWave,wp.xz*0.115+uTime*vec2(0.011,0.007)).z)*uWaveAmp*0.018;
  wp.y+=clamp(fh,-0.05,0.05)+0.006*sin(uTime*0.9+wp.x*1.7+wp.z)*uWaveAmp*2.0; }`

function create() {
  const T = { tRock: { value: tex.rock }, tMoss: { value: tex.moss }, tPebble: { value: tex.pebble }, tWood: { value: tex.wood } }
  const leaves = leafTextures()

  const terrain = pondMaterial({ roughness: 0.95 }, {
    key: 'terrain', uniforms: T, vertexHead: 'attribute float aBank; varying float vBank;', world: 'vBank=aBank;',
    fragmentHead: TRI + 'varying float vBank;', bump: 0.032, bumpGrad: true,
    color: /* glsl */ `{ vec2 p=vWPos.xz; float n=texture2D(tMoss,p*0.045).a, n2=texture2D(tRock,p*0.09).a;
      vec4 pe=flat2(tPebble,p*0.23), pf=flat2(tPebble,p*0.61+0.3), ro=flat2(tRock,p*0.30), mo=mix(flat2(tMoss,p*0.37),flat2(tMoss,mat2(0.78,0.62,-0.62,0.78)*p*0.53+0.4),smoothstep(0.38,0.62,n)), mf=flat2(tMoss,p*0.085);
      float deep=smoothstep(-0.55,-1.5,vWPos.y);
      vec3 sand=vec3(0.33,0.275,0.19)*(0.72+0.5*pf.a);
      float sandy=smoothstep(0.43,0.60,n2+0.10*deep); vec4 bed=mix(pe,pf,smoothstep(0.35,0.62,n)); bed=mix(bed,vec4(sand,0.30+pf.a*0.22),sandy*0.72);
      bed.rgb*=1.25; bed.rgb=mix(bed.rgb,bed.rgb*vec3(0.62,0.80,0.42),smoothstep(0.42,0.62,n)*0.55*(1.0-0.5*deep));
      vec3 grass=mo.rgb*(0.8+1.1*mf.a)*1.55; grass=mix(grass,vec3(0.105,0.075,0.042)*(0.6+ro.a),smoothstep(0.60,0.72,n2)*0.5); float gh=mo.a;
      float bank=smoothstep(0.06,0.34,vBank+(n2-0.5)*0.35); vec4 g=mix(bed,vec4(grass,gh),bank);
      float steep=smoothstep(0.80,0.55,vWN.y)*step(0.0,vBank); g=mix(g,vec4(ro.rgb*vec3(0.8,0.78,0.7),ro.a),steep*0.85);
      diffuseColor.rgb=g.rgb; vec2 ux=dFdx(p),uy=dFdy(p); if(bank<0.5){ vec2 q=p*0.23; float h=texture2D(tPebble,q).a; bumpD=vec2(texture2D(tPebble,q+ux*0.23).a-h,texture2D(tPebble,q+uy*0.23).a-h)*(1.0-0.7*sandy)*1.5; }
      else { vec2 q=p*0.37; float h=texture2D(tMoss,q).a; bumpD=vec2(texture2D(tMoss,q+ux*0.37).a-h,texture2D(tMoss,q+uy*0.37).a-h)*0.7; } }`,
  })
  const stone = pondMaterial({ roughness: 0.88 }, {
    key: 'stone', uniforms: T, fragmentHead: TRI + 'float triH(vec3 p,vec3 b){ return texture2D(tRock,p.zy).a*b.x+texture2D(tRock,p.xz).a*b.y+texture2D(tRock,p.xy).a*b.z; }', bump: 0.075, bumpGrad: true,
    color: /* glsl */ `{ vec3 p=vWPos; vec4 r=tri(tRock,p*0.42,vWN), f=tri(tRock,p*1.35+0.37,vWN); vec3 c=r.rgb*(0.55+0.9*f.a)*1.35;
      #ifdef USE_INSTANCING_COLOR
        c*=vColor;
      #endif
      float n=texture2D(tMoss,p.xz*0.17+p.y*0.11).a; float mossy=smoothstep(0.52,0.80,vWN.y*0.72+n*0.62-0.06)*smoothstep(0.10,0.45,p.y);
      vec4 m=tri(tMoss,p*0.75,vWN); c=mix(c,m.rgb*1.25,mossy);
      float alg=smoothstep(0.05,-0.30,p.y); c=mix(c,c*vec3(0.62,0.82,0.50),alg*0.75); diffuseColor.rgb=c;
      vec3 b=pow(abs(vWN),vec3(4.0)); b/=b.x+b.y+b.z; vec3 q=p*0.62; float h0=triH(q,b); bumpD=vec2(triH(q+dFdx(p)*0.62,b)-h0,triH(q+dFdy(p)*0.62,b)-h0)*(1.0-0.6*mossy); }`,
  })
  const wood = pondMaterial({ roughness: 0.72, vertexColors: true }, {
    key: 'wood', uniforms: T, vertexHead: 'varying vec2 vW;', world: 'vW=uv;', fragmentHead: TRI + 'varying vec2 vW;', bump: 0.006,
    color: 'vec4 wd=flat2(tWood,vW*0.55); diffuseColor.rgb=wd.rgb*vColor*2.6; bumpH=wd.a;',
  })
  const bark = pondMaterial({ roughness: 0.95 }, {
    key: 'bark', uniforms: T, fragmentHead: TRI, bump: 0.03, world: swayGLSL(0.004, '1.0'),
    color: '{ vec4 r=tri(tRock,vWPos*vec3(1.6,0.45,1.6),vWN); diffuseColor.rgb*=r.rgb*4.2; bumpH=r.a; }',
  })
  const culm = pondMaterial({ roughness: 0.42 }, {
    key: 'culm', world: swayGLSL(0.010, '0.8'),
    color: 'float nd=fract(vWPos.y*2.9); diffuseColor.rgb*=0.82+0.18*smoothstep(0.0,0.35,nd); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.42,0.44,0.30),(1.0-smoothstep(0.015,0.045,abs(nd-0.03)))*0.8);',
  })
  const roof = pondMaterial({ roughness: 0.9, side: THREE.DoubleSide }, {
    key: 'roof', uniforms: T, vertexHead: 'varying vec2 vW;', world: 'vW=uv;', fragmentHead: TRI + 'varying vec2 vW;', bump: 0.03,
    color: '{ float row=vW.y*38.0; float f=fract(row); vec4 wd=flat2(tWood,vec2(floor(row)*0.17,vW.x*0.9)); vec4 m=flat2(tMoss,vWPos.xz*0.4); vec3 c=vec3(0.105,0.088,0.072)*(0.55+0.9*wd.a)*(0.72+0.28*smoothstep(0.0,0.35,f)); float ms=smoothstep(0.50,0.70,texture2D(tMoss,vWPos.xz*0.13).a)*step(0.0,vWN.y); diffuseColor.rgb=mix(c,m.rgb,ms*0.7); bumpH=f*0.6+wd.a*0.4; }',
  })
  const paper = new THREE.MeshBasicMaterial({ color: 0x000000 })

  const leaf = (kind: LeafKind, sway: number) => pondMaterial({ alphaMap: leaves[kind], alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.62, alphaToCoverage: true }, {
    key: 'leaf-' + kind + sway, leaf: true, world: swayGLSL(sway),
    color: 'diffuseColor.rgb*=0.30+1.05*texture2D(alphaMap,vAlphaMapUv).r;',
  })
  const grass = pondMaterial({ side: THREE.DoubleSide, roughness: 0.7 }, {
    key: 'grass', oneNormal: true, vertexHead: 'varying float vTip;', world: `vTip=uv.y; { vec3 o=(modelMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz; float ph=o.x*0.8+o.z*0.6; float b=uv.y*uv.y*uWind*0.16; wp.x+=(sin(uTime*1.5+ph)+0.4*sin(uTime*3.7+ph*2.0))*b; wp.z+=0.6*sin(uTime*1.2+ph*1.4)*b; }`,
    fragmentHead: 'varying float vTip;', color: 'diffuseColor.rgb*=0.28+0.95*vTip;',
    emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*0.05*vTip;',
  })
  const pad = pondMaterial({ side: THREE.DoubleSide, roughness: 0.82 }, {
    key: 'pad', vertexHead: FLOAT_HEAD + 'varying vec2 vL;', world: 'vL=uv;' + FLOAT_WORLD, fragmentHead: 'varying vec2 vL;', bump: 0.0012,
    color: '{ vec2 q=vL*2.0-1.0; float a=atan(q.y,q.x),r=length(q); float v=abs(fract(a*3.5)-0.5)*2.0; float vein=smoothstep(0.10,0.0,(1.0-v)*r)*smoothstep(1.0,0.5,r); diffuseColor.rgb*=0.80+0.35*r; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.7+0.01,vein*0.55); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.16,0.07,0.03),smoothstep(0.90,1.0,r)*0.6); bumpH=vein; if(!gl_FrontFacing) diffuseColor.rgb=vec3(0.13,0.055,0.045); }',
  })
  const petal = pondMaterial({ side: THREE.DoubleSide, roughness: 0.5, vertexColors: true }, {
    key: 'petal', oneNormal: true, vertexHead: FLOAT_HEAD, world: FLOAT_WORLD + swayGLSL(0.03),
    emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(uSunCol*0.035);',
  })
  const floatLeaf = pondMaterial({ alphaMap: leaves.single, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.6, alphaToCoverage: true }, {
    key: 'floatleaf', leaf: true, vertexHead: FLOAT_HEAD, world: `if(wp.y<0.03) ${FLOAT_WORLD}`, color: 'diffuseColor.rgb*=0.35+0.9*texture2D(alphaMap,vAlphaMapUv).r;',
  })
  const weed = pondMaterial({ side: THREE.DoubleSide, roughness: 0.6 }, {
    key: 'weed', oneNormal: true, vertexHead: 'varying float vTip;', world: 'vTip=uv.y; { float ph=wp.x*1.7+wp.z; float b=uv.y*uv.y*0.13; wp.x+=sin(uTime*0.8+ph+uv.y*2.0)*b; wp.z+=cos(uTime*0.65+ph*1.2+uv.y*1.6)*b; }',
    fragmentHead: 'varying float vTip;', color: 'diffuseColor.rgb*=0.35+0.9*vTip;',
  })
  return {
    terrain, stone, wood, bark, culm, roof, paper, grass, pad, petal, floatLeaf, weed,
    maple: leaf('maple', 0.030), broad: leaf('broad', 0.022), bamboo: leaf('bamboo', 0.034), needle: leaf('needle', 0.016),
    leaves,
  }
}
export type Materials = ReturnType<typeof create>
let cache: Materials | null = null
export const materials = () => (cache ??= create())
export function disposeMaterials() {
  if (!cache) return
  const { leaves, ...m } = cache
  Object.values(m).forEach((x) => x.dispose()); Object.values(leaves).forEach((x) => x.dispose())
  cache = null
}
/** Lantern paper glows with dusk. */
export const updatePaper = () => { const k = (0.05 + atmos.lantern * 3.6) * lampState.flicker; cache?.paper.color.setRGB(1.0 * k, 0.56 * k, 0.24 * k) }
