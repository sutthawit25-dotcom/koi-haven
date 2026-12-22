import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { atmos, clock, refs, U } from '../../engine/shared'
import { NOISE_GLSL } from '../../utils/glsl'
import { isTravelling } from '../../engine/daylight'

const skyMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { ...U, uZen: { value: atmos.zenith }, uHor: { value: atmos.horizon }, uCloud: { value: 0 }, uStars: { value: 0 }, uMoon: { value: 0 }, uDisc: { value: 1 }, uMist: { value: 0 }, uShoot: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*50.0,1.0); gl_Position=p.xyww; }',
  fragmentShader: /* glsl */ `varying vec3 vD; uniform vec3 uZen,uHor,uSunDir,uSunCol,uAmbCol; uniform float uCloud,uStars,uMoon,uDisc,uTime,uMist,uShoot; ${NOISE_GLSL}
    void main(){ vec3 d=normalize(vD); float y=d.y; vec3 c=mix(uHor,uZen,pow(smoothstep(-0.02,0.75,y),0.62));
      float sd=max(dot(d,uSunDir),0.0); float day=1.0-uMoon; float clear=1.0-smoothstep(0.35,1.0,uCloud);
      c+=uSunCol*(pow(sd,7.0)*0.050+pow(sd,60.0)*0.16)*mix(0.35,1.0,clear)*(0.35+0.65*day);
      if(uStars>0.01&&y>0.0){ vec2 g=d.xz/(1.0+y)*95.0; vec2 i=floor(g); vec2 o=h22(i)*0.7+0.15; float s=h21(i+9.1); float tw=0.65+0.35*sin(uTime*(1.0+s*2.5)+s*40.0);
        c+=vec3(0.85,0.92,1.0)*smoothstep(0.10+0.10*s,0.0,length(fract(g)-o))*step(0.86,s)*tw*uStars*smoothstep(0.02,0.25,y)*0.9; }
      if(uShoot>0.0){ vec3 a=normalize(vec3(-0.5,0.62,-0.6)),b=normalize(vec3(0.1,0.42,-0.9)); vec3 h=normalize(mix(a,b,1.0-uShoot)); vec3 ax=normalize(b-a); vec3 q=d-h; float al=dot(q,ax); float l=length(q-ax*al);
        c+=vec3(1.0,0.95,0.85)*smoothstep(0.004,0.0,l)*smoothstep(-0.16,0.0,al)*step(al,0.0)*2.5*smoothstep(0.0,0.2,uShoot); }
      if(uDisc>0.5){ c+=uSunCol*day*smoothstep(0.99935,0.9997,sd)*7.0*clear;
        float md=smoothstep(0.99885,0.99905,sd); if(uMoon>0.01&&md>0.0){ vec3 t=normalize(cross(uSunDir,vec3(0.0,1.0,0.0))),b=cross(t,uSunDir); vec2 q=vec2(dot(d,t),dot(d,b))*55.0; c=mix(c,vec3(0.92,0.95,1.0)*(1.25+0.75*fbm(q+4.0)),md*uMoon); } }
      if(y>0.0){ vec2 p=d.xz/(y+0.14)*0.85+uTime*vec2(0.0065,0.0028); float n=fbm(p*1.35+fbm(p*2.6+uTime*0.004)*0.55); float cov=mix(0.72,0.20,uCloud); float k=smoothstep(cov,cov+0.30,n)*smoothstep(0.0,0.20,y);
        float n2=fbm(p*1.35+uSunDir.xz*0.18+0.2); float lit=clamp(0.62+(n-n2)*1.8,0.25,1.2); vec3 cc=(uSunCol*(0.075+0.16*pow(sd,5.0))+uAmbCol*mix(0.95,0.62,uCloud)+uHor*0.16)*lit; c=mix(c,cc,k*mix(0.75,0.94,uCloud)); }
      // distant ridgelines
      float az=atan(d.z,d.x); vec2 rp=vec2(cos(az),sin(az)); float r1=0.10+0.10*fbm(rp*2.6+3.0), r2=0.05+0.075*fbm(rp*4.6+11.0);
      vec3 fogc=mix(uHor,uAmbCol,0.35); c=mix(c,mix(fogc,uZen*0.5+uAmbCol*0.15,0.42*(1.0-uMist)),smoothstep(0.004,-0.004,y-r1)); c=mix(c,mix(fogc,uAmbCol*vec3(0.20,0.27,0.24),0.62*(1.0-uMist)),smoothstep(0.003,-0.003,y-r2));
      c=mix(c,mix(uHor,uAmbCol,0.45),uMist*smoothstep(0.55,0.0,y)*0.9);
      if(y<0.0) c=mix(c,uAmbCol*vec3(0.20,0.24,0.15),smoothstep(0.0,-0.15,y));
      gl_FragColor=vec4(c,1.0); }`,
})

/** Sky dome plus image-based light rebuilt from it as the day moves on. */
export function Environment() {
  const { scene, gl } = useThree()
  const o = useMemo(() => {
    const geo = new THREE.SphereGeometry(1, 48, 32), mat = skyMat(), mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false; mesh.renderOrder = -10
    const envMat = skyMat(); envMat.uniforms.uDisc.value = 0
    const envMesh = new THREE.Mesh(geo, envMat); envMesh.frustumCulled = false
    const envScene = new THREE.Scene(); envScene.add(envMesh)
    return { geo, mat, mesh, envMat, envScene }
  }, [])
  const pm = useRef<{ gen: THREE.PMREMGenerator; rt: THREE.WebGLRenderTarget | null; t: number; key: number } | null>(null)
  useEffect(() => {
    pm.current = { gen: new THREE.PMREMGenerator(gl), rt: null, t: 0, key: -99 }
    scene.fog = new THREE.FogExp2(0xffffff, 0.02)
    return () => { pm.current?.rt?.dispose(); pm.current?.gen.dispose(); scene.environment = null; scene.fog = null; o.geo.dispose(); o.mat.dispose(); o.envMat.dispose() }
  }, [gl, scene, o])

  useFrame(() => {
    if (clock.skip || !pm.current) return
    for (const m of [o.mat, o.envMat]) {
      const u = m.uniforms
      u.uCloud.value = atmos.cloud; u.uStars.value = atmos.stars; u.uMoon.value = atmos.moon; u.uMist.value = atmos.mist; u.uShoot.value = atmos.shoot
    }
    const f = scene.fog as THREE.FogExp2
    f.color.copy(atmos.fog); f.density = refs.underwater ? 0 : atmos.fogDensity
    const p = pm.current, key = atmos.hour * 3 + atmos.cloud * 6 + atmos.mist * 6 + atmos.rain * 2
    p.t += clock.raw
    if (!p.rt || (refs.draw && Math.abs(key - p.key) > 0.12 && p.t > (isTravelling() ? 0.12 : 0.5))) {
      const old = p.rt, ac = gl.autoClear
      gl.autoClear = true
      p.rt = p.gen.fromScene(o.envScene, 0, 0.1, 100)
      gl.autoClear = ac
      scene.environment = p.rt.texture
      old?.dispose(); p.t = 0; p.key = key
    }
    scene.environmentIntensity = 0.62
  }, -6)
  return <primitive object={o.mesh} />
}
