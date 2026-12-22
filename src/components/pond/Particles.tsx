import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { atmos, clock, L_BLEND, refs, U } from '../../engine/shared'
import { P } from '../../engine/pipeline'
import { materials } from '../../engine/materials'
import { water } from '../../engine/waterSim'
import { bankDistance, clampToPond, FALL, groundHeight, pointOnBank } from '../../utils/pondShape'
import { card } from '../../utils/geometry'
import { lerp } from '../../utils/math'
import { QUALITY, usePond } from '../../store/pondStore'
import { ai } from './FishAI'
import { audio } from '../../engine/audio'

const LIGHT = 'uniform vec3 uSunCol,uAmbCol;'
function points(n: number, seedFn: (i: number, a: Float32Array) => void, vert: string, frag: string, uniforms: Record<string, { value: unknown }>, blend: THREE.Blending = THREE.NormalBlending) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * 4), p = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { a.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4) }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aR', new THREE.BufferAttribute(a, 4))
  for (let i = 0; i < n; i++) seedFn(i, p)
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, uRes: P.uRes, ...uniforms }, transparent: true, depthWrite: false, blending: blend,
    vertexShader: `attribute vec4 aR; uniform float uTime,uWind; uniform vec2 uRes; varying float vA; varying vec4 vR; ${vert}`, fragmentShader: `varying float vA; varying vec4 vR; ${LIGHT} uniform float uTime; ${frag}`,
  })
  const x = new THREE.Points(g, m); x.frustumCulled = false; x.renderOrder = 6; x.layers.set(L_BLEND)
  return x
}
const inPond = (margin: number, y: (x: number, z: number) => number) => (i: number, p: Float32Array) => {
  const a = Math.random() * 6.283, [bx, bz] = pointOnBank(a), k = Math.sqrt(Math.random()) * margin
  p.set([bx * k, y(bx * k, bz * k), bz * k], i * 3)
}

/** Everything small that drifts, falls or floats. Positions are animated on the GPU wherever possible. */
export function Particles() {
  const on = usePond((s) => s.particles), rainScale = usePond((s) => QUALITY[s.quality].rain)
  const o = useMemo(() => {
    const SIZE = '*uRes.y*0.00042/-mv.z*projectionMatrix[1][1];'
    const motes = points(420, inPond(0.92, (x, z) => lerp(-0.08, groundHeight(x, z), Math.random())),
      `void main(){ vec3 p=position+vec3(sin(uTime*0.11+aR.x*40.0),0.35*sin(uTime*0.17+aR.y*40.0),cos(uTime*0.09+aR.z*40.0))*0.28; p.y=min(p.y,-0.03); vR=aR; vec4 mv=modelViewMatrix*vec4(p,1.0); vA=(0.10+0.22*aR.w)*smoothstep(9.0,1.5,-mv.z); gl_Position=projectionMatrix*mv; gl_PointSize=(7.0+8.0*aR.x)${SIZE} }`,
      'void main(){ float a=smoothstep(1.0,0.0,length(gl_PointCoord-0.5)*2.0)*vA; if(a<0.004) discard; gl_FragColor=vec4((uSunCol*0.22+uAmbCol)*vec3(0.75,0.88,0.62),a); }', {})
    const bubbles = points(150, (i, p) => {
      // a few vents on the floor, plus the churn under the waterfall
      if (i < 62) p.set([FALL.x + (Math.random() - 0.5) * 1.2, -0.55, FALL.z + 0.1 + (Math.random() - 0.5) * 0.7], i * 3)
      else { const v = [[-1.4, 0.7], [2.9, 0.2], [0.5, 2.2], [-3.0, -1.0]][i % 4], x = v[0] + (Math.random() - 0.5) * 0.16, z = v[1] + (Math.random() - 0.5) * 0.16; p.set([x, groundHeight(x, z), z], i * 3) }
    }, `uniform float uBurst; void main(){ vR=aR; float vent=step(-0.549,position.y)+step(position.y,-0.551); float sp=mix(0.55,0.13,vent); float t=fract(uTime*sp*(0.6+aR.y*0.7)+aR.x); vec3 p=position; p.y=mix(position.y,-0.004,t);
        p.x+=sin(uTime*2.6+aR.z*30.0+t*9.0)*0.035*(0.3+t); p.z+=cos(uTime*2.2+aR.w*30.0+t*8.0)*0.035*(0.3+t);
        float gate=mix(1.0,max(step(0.72,fract(uTime*0.031+floor(aR.x*4.0)*0.25+aR.z*0.14)),uBurst),vent); vec4 mv=modelViewMatrix*vec4(p,1.0); vA=gate*smoothstep(0.0,0.06,t); gl_Position=projectionMatrix*mv; gl_PointSize=(9.0+20.0*aR.w*aR.w)*(0.7+0.5*t)${SIZE} }`,
      'void main(){ vec2 q=gl_PointCoord*2.0-1.0; float r=length(q); if(r>1.0||vA<0.01) discard; float rim=smoothstep(0.55,0.98,r)*smoothstep(1.0,0.93,r); float hl=smoothstep(0.30,0.0,length(q-vec2(-0.35,-0.4))); gl_FragColor=vec4((uSunCol*0.35+uAmbCol)*vec3(0.85,1.0,0.98),(rim*0.6+hl*0.9+0.06)*vA); }', { uBurst: { value: 0 } })
    const pollen = points(130, (i, p) => p.set([(Math.random() - 0.5) * 18, 0.2 + Math.random() * 3.2, (Math.random() - 0.5) * 14], i * 3),
      `uniform float uFly; void main(){ vR=aR; vec3 p=position; float w=mix(0.25+uWind*0.6,0.10,uFly); p.x=mod(p.x+uTime*w*(0.4+aR.x)+9.0,18.0)-9.0; p.y+=sin(uTime*(0.4+aR.y)+aR.z*30.0)*0.35; p.z+=sin(uTime*0.33+aR.w*30.0)*0.7; vec4 mv=modelViewMatrix*vec4(p,1.0);
        float blink=pow(max(sin(uTime*(0.9+aR.x)+aR.y*40.0),0.0),3.0); vA=mix(0.35*smoothstep(0.6,2.0,-mv.z),blink*step(aR.z,0.42),uFly); gl_Position=projectionMatrix*mv; gl_PointSize=mix(6.0,30.0,uFly)${SIZE} }`,
      'uniform float uFly; uniform float uAmt; void main(){ float r=length(gl_PointCoord-0.5)*2.0; float a=mix(smoothstep(1.0,0.2,r),pow(max(1.0-r,0.0),2.5),uFly)*vA*uAmt; if(a<0.004) discard; gl_FragColor=vec4(mix(uSunCol*0.55+uAmbCol*0.3,vec3(2.6,2.9,0.7),uFly),a); }', { uFly: { value: 0 }, uAmt: { value: 1 } })
    const mist = points(46, (i, p) => { const a = Math.random() * 6.283, r = lerp(1, 11, Math.random()); p.set([Math.cos(a) * r, 0.15 + Math.random() * 0.6, Math.sin(a) * r], i * 3) },
      `void main(){ vR=aR; vec3 p=position; p.x+=sin(uTime*0.05+aR.x*20.0)*1.8+uWind*sin(uTime*0.03+aR.y*9.0); p.z+=cos(uTime*0.04+aR.z*20.0)*1.4; vec4 mv=modelViewMatrix*vec4(p,1.0); vA=smoothstep(1.5,5.0,-mv.z)*(0.5+0.5*sin(uTime*0.12+aR.w*20.0)); gl_Position=projectionMatrix*mv; gl_PointSize=(1700.0+1500.0*aR.x)${SIZE} }`,
      'uniform float uAmt; void main(){ float r=length((gl_PointCoord-0.5)*vec2(1.0,2.1))*2.0; float a=pow(max(1.0-r,0.0),1.5)*vA*uAmt*0.17; if(a<0.002) discard; gl_FragColor=vec4((uSunCol*0.16+uAmbCol)*0.95,a); }', { uAmt: { value: 0 } })

    // rain: camera-relative box of streaks
    const N = 5200, rg = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), a = new Float32Array(N * 4)
    rg.index = q.index; rg.setAttribute('position', q.attributes.position)
    for (let i = 0; i < a.length; i++) a[i] = Math.random()
    rg.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); rg.instanceCount = N
    const rain = new THREE.Mesh(rg, new THREE.ShaderMaterial({
      uniforms: { ...U }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aR; uniform float uTime,uWind; varying vec2 vU; varying float vF; void main(){ vU=position.xy+0.5; vec3 b=vec3(20.0,11.0,20.0); vec3 v=vec3(uWind*1.3,-9.5-aR.w*2.5,uWind*0.4);
        vec3 p=aR.xyz*b+v*uTime; vec3 c=vec3(cameraPosition.x,max(cameraPosition.y,1.0)+0.5,cameraPosition.z); p=mod(p-c+b*0.5,b)-b*0.5+c; vec3 d=normalize(v); vec3 s=normalize(cross(d,p-cameraPosition)); float l=length(p-cameraPosition);
        p+=d*position.y*(0.34+0.2*aR.w)+s*position.x*(0.0042+l*0.0007); vF=step(0.0,p.y)*smoothstep(0.7,2.0,l); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`,
      fragmentShader: `varying vec2 vU; varying float vF; ${LIGHT} uniform float uRain; void main(){ float a=(1.0-abs(vU.x*2.0-1.0))*smoothstep(0.0,0.4,vU.y)*smoothstep(1.0,0.6,vU.y)*vF*0.30*min(uRain*1.6,1.0); if(a<0.003) discard; gl_FragColor=vec4(uSunCol*0.25+uAmbCol*1.35,a); }`,
    }))
    rain.frustumCulled = false; rain.renderOrder = 7; rain.layers.set(L_BLEND); rain.userData.n = N

    // one-shot droplets for splashes
    const SP = 220, sg = new THREE.BufferGeometry(), sp = new Float32Array(SP * 3).fill(-50), sv = new Float32Array(SP * 3)
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3))
    const splash = new THREE.Points(sg, new THREE.ShaderMaterial({
      uniforms: { ...U, uRes: P.uRes }, transparent: true, depthWrite: false,
      vertexShader: `uniform vec2 uRes; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=14.0${SIZE} }`,
      fragmentShader: `${LIGHT} void main(){ float a=smoothstep(1.0,0.4,length(gl_PointCoord-0.5)*2.0)*0.75; if(a<0.01) discard; gl_FragColor=vec4(uSunCol*0.3+uAmbCol,a); }`,
    }))
    splash.frustumCulled = false; splash.renderOrder = 8; splash.layers.set(L_BLEND)

    // falling, then floating, maple leaves
    const LN = 24, leaves = new THREE.InstancedMesh(card(0.15, 0.15, 0.2), materials().floatLeaf, LN)
    leaves.frustumCulled = false; leaves.castShadow = true
    const lv = Array.from({ length: LN }, (_, i) => ({ x: 0, y: -9, z: 0, a: Math.random() * 6, b: Math.random() * 6, on: i < 9, life: Math.random() * 30, float: i < 9, wait: i < 9 ? 0 : 3 + i * 4, s: lerp(0.75, 1.25, Math.random()), sink: 0 }))
    lv.forEach((l, i) => {
      if (l.on) { const t = Math.random() * 6.283, [bx, bz] = pointOnBank(t), k = Math.sqrt(Math.random()) * 0.85; l.x = bx * k; l.z = bz * k; l.y = 0.014 }
      leaves.setColorAt(i, new THREE.Color(['#b8361a', '#cf6a22', '#9a2415', '#c98c2c', '#7d8a2c'][i % 5]))
    })
    return { motes, bubbles, pollen, mist, rain, splash, sp, sv, leaves, lv, next: 0 }
  }, [])
  useEffect(() => {
    o.motes.layers.set(L_BLEND)
    ai.onSplash = (x, z, s) => {
      audio.plop(s)
      if (!usePond.getState().particles) return
      for (let i = 0; i < 46 * s; i++) {
        const k = (o.next++ % (o.sp.length / 3)) * 3, a = Math.random() * 6.28, v = 0.4 + Math.random() * 1.1
        o.sp.set([x + Math.cos(a) * 0.12, 0.02, z + Math.sin(a) * 0.12], k); o.sv.set([Math.cos(a) * v, 1.3 + Math.random() * 2.2, Math.sin(a) * v], k)
      }
    }
    return () => {
      ai.onSplash = () => {}
      for (const x of [o.motes, o.bubbles, o.pollen, o.mist, o.rain, o.splash]) { x.geometry.dispose(); (x.material as THREE.Material).dispose() }
      o.leaves.geometry.dispose(); o.leaves.dispose()
    }
  }, [o])

  useFrame(() => {
    if (clock.skip) return
    const dt = clock.dt, under = refs.underwater
    const u = (x: THREE.Points) => (x.material as THREE.ShaderMaterial).uniforms
    o.motes.visible = on; o.bubbles.visible = on
    bubbleBurst.t = Math.max(0, bubbleBurst.t - dt)
    u(o.bubbles).uBurst.value = bubbleBurst.t > 0 ? 1 : 0
    const fly = atmos.night > 0.5 ? 1 : 0
    u(o.pollen).uFly.value = fly; u(o.pollen).uAmt.value = (fly ? (atmos.night - 0.5) * 2 : 1 - atmos.night * 2) * (1 - atmos.rain)
    o.pollen.visible = on && !under
    u(o.mist).uAmt.value = Math.min(1, atmos.mist + atmos.rain * 0.25 + 0.05); o.mist.visible = on && !under
    o.rain.visible = atmos.rain > 0.02 && !under
    o.rain.geometry.instanceCount = Math.floor(o.rain.userData.n * rainScale * (0.35 + 0.65 * atmos.rain) * (on ? 1 : 0.4))

    let live = false
    for (let i = 0; i < o.sp.length; i += 3) if (o.sp[i + 1] > -40) {
      live = true
      o.sv[i + 1] -= 9.8 * dt; o.sp[i] += o.sv[i] * dt; o.sp[i + 1] += o.sv[i + 1] * dt; o.sp[i + 2] += o.sv[i + 2] * dt
      if (o.sp[i + 1] < 0) { if (Math.random() < 0.35) water.drop(o.sp[i], o.sp[i + 2], 0.09, 0.025); o.sp[i + 1] = -50 }
    }
    if (live) o.splash.geometry.attributes.position.needsUpdate = true

    // leaves
    for (let i = 0; i < o.lv.length; i++) {
      const l = o.lv[i]
      if (!l.on) {
        l.wait -= dt * (0.5 + atmos.wind * 1.6 + atmos.gust * 9)
        if (l.wait <= 0) Object.assign(l, { on: true, float: false, sink: 0, x: lerp(-7.4, -2.2, Math.random()), z: lerp(-3.8, 1.2, Math.random()), y: lerp(2.6, 4.8, Math.random()), life: 0 })
      } else if (!l.float) {
        l.life += dt
        const w = atmos.wind
        l.x += (0.10 + w * 0.75 + Math.sin(l.life * 2.1 + l.b) * 0.45) * dt; l.z += (0.12 + w * 0.2 + Math.cos(l.life * 1.7 + l.a) * 0.40) * dt
        l.y -= (0.42 + 0.22 * Math.sin(l.life * 3.3 + l.a)) * dt; l.a += dt * 1.4; l.b += dt * 2.1
        const g = bankDistance(l.x, l.z) < -0.05 ? 0.014 : groundHeight(l.x, l.z) + 0.02
        if (l.y <= g) { l.y = g; l.float = true; l.life = 30 + Math.random() * 45; if (g < 0.02) water.drop(l.x, l.z, 0.12, -0.014) }
      } else {
        l.life -= dt
        if (l.y < 0.02) {
          // surface current: away from the fall, slow clockwise drift, nudged by wind
          const dx = l.x - FALL.x, dz = l.z - FALL.z, d2 = dx * dx + dz * dz + 0.5, r = Math.hypot(l.x, l.z) + 0.5
          l.x += (dx / d2 * 0.22 - (l.z / r) * 0.035 + atmos.wind * 0.035) * dt; l.z += (dz / d2 * 0.22 + (l.x / r) * 0.035 + atmos.wind * 0.01) * dt; l.a += dt * 0.06
          ;[l.x, l.z] = clampToPond(l.x, l.z, 0.22)
        }
        if (l.life < 0) { l.sink += dt * 0.25; if (l.sink >= 1) { l.on = false; l.float = false; l.wait = 5 + Math.random() * 22 } }
      }
      const flat = l.float ? 0 : 1
      _e.set(-Math.PI / 2 + flat * Math.sin(l.b) * 0.9, flat * Math.cos(l.a * 1.3) * 0.8, l.a)
      o.leaves.setMatrixAt(i, _m.compose(_p.set(l.x, l.on ? l.y : -9, l.z), _q.setFromEuler(_e), _s.setScalar(l.s * (1 - l.sink))))
    }
    o.leaves.instanceMatrix.needsUpdate = true
  })
  return <>{[o.motes, o.bubbles, o.pollen, o.mist, o.rain, o.splash, o.leaves].map((x, i) => <primitive key={i} object={x} />)}</>
}
export const bubbleBurst = { t: 0 }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3()
