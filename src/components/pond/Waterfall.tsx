import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { P } from '../../engine/pipeline'
import { L_BLEND, U } from '../../engine/shared'
import { FALL } from '../../utils/pondShape'
import { NOISE_GLSL } from '../../utils/glsl'
import { usePond } from '../../store/pondStore'

/** Two-step cascade: overlapping flowing sheets, falling droplets, and mist where it lands. */
const PATH = [
  [0, 0.05, -1.55], [0, 0.05, -0.75], [0, 0.0, -0.20], [0, -0.20, 0.0], [0, -0.62, 0.10], [0, -0.80, 0.16], [0, -0.84, 0.50], [0, -0.92, 0.82], [0, -1.25, 0.98], [0, -1.82, 1.10],
].map(([x, y, z]) => new THREE.Vector3(FALL.x + x, FALL.topY + y, FALL.z - 1.10 + z))

function ribbon(width: number, off: number, seed: number) {
  const curve = new THREE.CatmullRomCurve3(PATH, false, 'centripetal'), n = 90, m = 22, len = curve.getLength()
  const pos: number[] = [], uv: number[] = [], drop: number[] = [], idx: number[] = []
  const p = new THREE.Vector3(), t = new THREE.Vector3()
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, p); curve.getTangentAt(i / n, t)
    const w = width * (0.80 + 0.25 * (i / n)), nx = -t.y, ny = t.z // normal in the y/z plane
    for (let j = 0; j <= m; j++) {
      const u = j / m - 0.5, bulge = off + Math.sin(j * 1.9 + seed) * 0.022 + Math.cos(u * Math.PI) * 0.035
      pos.push(p.x + u * w + Math.sin(i * 0.12 + seed) * 0.03, p.y + ny * bulge, p.z + nx * bulge); uv.push(j / m, (i / n) * len); drop.push(Math.max(0, -t.y))
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; idx.push(a, a + m + 1, a + 1, a + 1, a + m + 1, a + m + 2) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aDrop', new THREE.Float32BufferAttribute(drop, 1))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}

export function Waterfall() {
  const particles = usePond((s) => s.particles)
  const o = useMemo(() => {
    const u = { ...U }
    const sheet = (seed: number, alpha: number) => new THREE.ShaderMaterial({
      uniforms: { ...u, uSeed: { value: seed }, uA: { value: alpha } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float aDrop; varying vec2 vUv; varying float vD; varying vec3 vN; varying vec3 vP; void main(){ vUv=uv; vD=aDrop; vN=normal; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vD; varying vec3 vN; varying vec3 vP; uniform float uTime,uSeed,uA; uniform vec3 uSunCol,uAmbCol,uSunDir; ${NOISE_GLSL}
        void main(){ float sp=mix(0.75,2.1,vD); vec2 p=vec2(vUv.x*mix(9.0,17.0,vD)+uSeed*9.0,vUv.y*mix(3.0,1.15,vD)-uTime*sp);
          float n=fbm(p)*0.65+fbm(p*vec2(2.7,1.7)+4.0-vec2(0.0,uTime*0.7))*0.35; float edge=smoothstep(0.0,0.10+0.10*fbm(vec2(vUv.y*4.0-uTime*sp,uSeed)),min(vUv.x,1.0-vUv.x));
          float white=smoothstep(0.42,0.74,n)*mix(0.40,0.95,vD); float a=mix(0.18,0.26,vD)+white*0.68; a*=edge*uA; a*=smoothstep(-0.10,0.12,vP.y);
          vec3 light=uSunCol*(0.07+0.13*max(dot(normalize(vN),uSunDir)*0.5+0.5,0.0))+uAmbCol*0.80;
          vec3 V=normalize(cameraPosition-vP); vec3 H=normalize(V+uSunDir); float g=pow(max(abs(dot(normalize(vN+vec3((n-0.5)*1.6,0.0,0.0)),H)),0.0),50.0);
          vec3 c=mix(vec3(0.30,0.44,0.43),vec3(0.84,0.90,0.92),white)*light+uSunCol*g*0.35; gl_FragColor=vec4(c,clamp(a,0.0,0.96)); }`,
    })
    const group = new THREE.Group()
    ;[[1.10, 0.0, 1, 1], [0.92, 0.05, 2, 0.75], [0.55, 0.09, 3, 0.6]].forEach(([w, off, seed, a], i) => {
      const m = new THREE.Mesh(ribbon(w, off, seed), sheet(seed, a)); m.renderOrder = 3 + i; group.add(m)
    })
    // ballistic droplets + soft mist, animated entirely in the vertex shader
    const pts = (n: number, mist: boolean) => {
      const g = new THREE.BufferGeometry(), a = new Float32Array(n * 4)
      for (let i = 0; i < a.length; i++) a[i] = Math.random()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aR', new THREE.BufferAttribute(a, 4))
      const m = new THREE.ShaderMaterial({
        uniforms: { ...u, uRes: P.uRes }, transparent: true, depthWrite: false,
        vertexShader: /* glsl */ `attribute vec4 aR; uniform float uTime,uWind; uniform vec2 uRes; varying float vA; varying float vS;
          void main(){ float life=${mist ? '4.2' : '0.75'}; float t=fract(uTime/life*(0.7+aR.w*0.6)+aR.x); float s=t*life; vS=aR.y;
            vec3 p=vec3(${FALL.x.toFixed(3)}+(aR.y-0.5)*1.15,0.02,${FALL.z.toFixed(3)}+(aR.z-0.5)*0.3);
            ${mist ? 'p.x+=(aR.w-0.5)*1.6*t+uWind*s*0.10; p.z+=(0.1+aR.x*0.8)*t; p.y+=0.12+(0.25+aR.y*0.65)*t; vA=smoothstep(0.0,0.25,t)*smoothstep(1.0,0.35,t)*0.085;'
            : 'vec3 v=vec3((aR.w-0.5)*1.5,1.0+aR.x*1.5,0.15+aR.y*0.95); p+=v*s; p.y-=4.9*s*s; vA=smoothstep(0.0,0.05,t)*smoothstep(1.0,0.7,t)*0.75*step(0.0,p.y);'}
            vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=${mist ? '620.0*(0.5+t)' : '(9.0+10.0*aR.z)'}*uRes.y*0.00042/-mv.z*projectionMatrix[1][1]; }`,
        fragmentShader: `varying float vA; varying float vS; uniform vec3 uSunCol,uAmbCol; void main(){ float r=length(gl_PointCoord-0.5)*2.0; float a=vA*${mist ? 'pow(max(1.0-r,0.0),1.6)' : 'smoothstep(1.0,0.3,r)'}; if(a<0.002) discard; gl_FragColor=vec4((uSunCol*0.26+uAmbCol)*0.95,a); }`,
      })
      const x = new THREE.Points(g, m); x.frustumCulled = false; x.renderOrder = 8; return x
    }
    const spray = new THREE.Group(); spray.add(pts(260, false), pts(34, true)); group.add(spray)
    group.traverse((x) => x.layers.set(L_BLEND))
    return { group, spray }
  }, [])
  useEffect(() => () => o.group.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material)?.dispose?.() }), [o])
  o.spray.visible = particles
  return <primitive object={o.group} />
}
