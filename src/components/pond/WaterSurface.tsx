import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { P, WORLD_FROM_DEPTH } from '../../engine/pipeline'
import { clock, L_BLEND, refs, U } from '../../engine/shared'
import { water, WaterSim } from '../../engine/waterSim'
import { FALL, POND_GLSL, SIM_SIZE } from '../../utils/pondShape'
import { NOISE_GLSL, WAVE_GLSL } from '../../utils/glsl'
import { QUALITY, usePond } from '../../store/pondStore'

const vertexShader = /* glsl */ `
varying vec3 vW; ${WAVE_GLSL(SIM_SIZE)}
void main(){ vec3 p=(modelMatrix*vec4(position,1.0)).xyz; float h=texture2D(uSim,simUv(p.xz)).r;
  p.y+=clamp(h,-0.12,0.12)*0.9+windWave(p.xz).z*uWaveAmp*0.018; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`

const fragmentShader = /* glsl */ `
varying vec3 vW; ${WAVE_GLSL(SIM_SIZE)} ${WORLD_FROM_DEPTH} ${NOISE_GLSL} ${POND_GLSL}
uniform sampler2D uReflect; uniform mat4 uReflectM; uniform float uReflOn; uniform float uFx; uniform float uRain;
uniform mat4 projectionMatrixU; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmbCol; uniform vec3 uScatter; uniform vec3 uZenith; uniform vec3 uHorizon;
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; vec3 toC=uCam-vW; float dist=length(toC); vec3 V=toC/dist;
  vec2 g=windWave(vW.xz).xy*uWaveAmp*0.42+simGrad(vW.xz)*0.95; g/=1.0+0.35*length(g);
  vec3 N=normalize(vec3(-g.x,1.0,-g.y));
  vec3 light=uSunCol*max(uSunDir.y,0.08)*0.34+uAmbCol;
  if(uUnder>0.5){
    // seen from below: Snell's window, total internal reflection outside it
    vec3 I=-V; float c=dot(I,N); float k=1.0-1.777*(1.0-c*c); float win=smoothstep(-0.02,0.16,k);
    vec2 o=N.xz*vec2(1.0,-1.0)*0.085*uFx; vec3 sky=texture2D(uScene,clamp(uv+o,0.002,0.998)).rgb*1.05;
    vec3 R=reflect(I,N); vec4 mp=projectionMatrixU*vec4(vW+R*1.6,1.0); vec2 mu=clamp(mp.xy/mp.w*0.5+0.5,0.002,0.998); vec3 tir=mix(uScatter*light*0.6,texture2D(uScene,mu).rgb*vec3(0.55,0.82,0.76),mp.w>0.0?0.75:0.0)*(0.75+0.5*clamp(-R.y,0.0,1.0))+uSunCol*0.03*max(0.0,1.0-k*2.0)*max(g.x+g.y+0.1,0.0);
    vec3 col=mix(tir,sky,win*0.94); vec3 T=waterT(dist*0.55); vec3 S=uScatter*(uSunCol*max(uSunDir.y,0.1)*0.42+uAmbCol)*mix(0.28,0.75,smoothstep(-0.6,0.5,-V.y));
    gl_FragColor=vec4(col*T+S*(1.0-T),1.0); return;
  }
  vec3 s0=worldAt(uv); float th0=max(vW.y-s0.y,0.0);
  // refraction, clamped so that things in front of the water never bleed into it
  vec2 off=N.xz*vec2(1.0,-1.0)*0.30*uFx*min(th0+0.05,1.0)/(1.0+dist*0.32); vec2 u2=clamp(uv+off,0.001,0.999); vec3 s=worldAt(u2);
  if(s.y>vW.y+0.03){ u2=uv; s=s0; }
  vec3 bed=texture2D(uScene,u2).rgb; float th=distance(s,vW); vec3 T=waterT(th);
  vec3 body=bed*T+uScatter*light*(1.0-T);
  // mirror
  float c=clamp(dot(N,V),0.0,1.0); float F=0.02+0.98*pow(1.0-c,5.0); F=min(F*1.12,0.92);
  vec3 R=reflect(-V,N); R.y=abs(R.y); vec3 skyc=mix(uHorizon,uZenith,smoothstep(0.0,0.55,R.y)); vec3 refl=skyc*0.75;
  if(uReflOn>0.5){ vec4 q=uReflectM*vec4(vW,1.0); vec2 ru=q.xy/q.w+N.xz*vec2(1.0,1.0)*0.16/(1.0+dist*0.05); refl=texture2D(uReflect,clamp(ru,0.002,0.998)).rgb; }
  refl*=min(1.0,1.9/max(max(refl.r,refl.g),0.001));
  vec3 col=mix(body,refl,F);
  // sun or moon glitter
  vec3 H=normalize(uSunDir+V); float nh=max(dot(N,H),0.0); float sp=pow(nh,900.0)*7.0+pow(nh,140.0)*0.05; col+=uSunCol*sp*F*4.0;
  // foam where the fall lands, thin froth lines at the bank
  vec2 fd=vW.xz-vec2(${FALL.x.toFixed(3)},${FALL.z.toFixed(3)}); fd.x*=0.72; float d=length(fd); vec2 fl=normalize(fd+0.001);
  float fn=fbm(vW.xz*5.5-fl*uTime*0.55)*0.6+fbm(vW.xz*13.0-fl*uTime*0.9+7.0)*0.4;
  float foam=smoothstep(0.0,0.26,fn-0.30-d*0.24)*smoothstep(1.7,0.2,d);
  float bank=smoothstep(0.10,0.0,th0)*smoothstep(0.50,0.66,fbm(vW.xz*7.0+uTime*0.05)); foam=max(foam,bank*0.35);
  col=mix(col,vec3(0.80,0.84,0.84)*light*1.05,clamp(foam,0.0,1.0)*0.82);
  col=mix(texture2D(uScene,uv).rgb,col,smoothstep(0.0,0.045,th0));
  gl_FragColor=vec4(col,1.0);
}`

export function WaterSurface() {
  const gl = useThree((s) => s.gl)
  const quality = usePond((s) => s.quality)
  const mesh = useRef<THREE.Mesh>(null)
  const geo = useMemo(() => new THREE.PlaneGeometry(SIM_SIZE, SIM_SIZE, 200, 200).rotateX(-Math.PI / 2), [])
  const mat = useMemo(() => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, ...P, projectionMatrixU: P.uVP }, side: THREE.DoubleSide }), [])

  useEffect(() => {
    const q = QUALITY[quality], sim = new WaterSim(gl, q.sim, q.caustic, q.grid)
    water.sim = sim
    return () => { water.sim = null; sim.dispose() }
  }, [gl, quality])
  useEffect(() => { mesh.current?.layers.set(L_BLEND); return () => { geo.dispose(); mat.dispose() } }, [geo, mat])

  useFrame(() => {
    if (clock.skip || !water.sim) return
    const s = usePond.getState()
    // rain makes its own rings
    if (U.uRain.value > 0.02) {
      const n = U.uRain.value * 11 * Math.min(clock.dt * 60, 2)
      for (let i = 0; i < Math.floor(n + Math.random()); i++) water.drop((Math.random() - 0.5) * SIM_SIZE * 0.92, (Math.random() - 0.5) * SIM_SIZE * 0.72, 0.09 + Math.random() * 0.05, 0.018 + 0.02 * Math.random())
    }
    U.uWaveAmp.value = s.waves * (0.65 + U.uWind.value * 0.75)
    P.uFx.value = s.waterFx ? 1 : 0.25
    water.sim.update(clock.dt, s.waterFx && refs.draw)
    if (!s.waterFx) U.uCausticAmt.value = 0
  }, -5)
  return <mesh ref={mesh} geometry={geo} material={mat} frustumCulled={false} renderOrder={0} />
}
