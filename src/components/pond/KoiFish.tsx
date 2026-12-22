import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { clock, L_UNDER } from '../../engine/shared'
import { bakeKoiSkins, VARIETIES } from '../../engine/koiPatterns'
import { pondMaterial } from '../../engine/pondMaterial'
import { koiGeometry, KOI_DEFORM_HEAD } from '../../utils/koiGeometry'
import { QUALITY, usePond } from '../../store/pondStore'
import { damp, lerp } from '../../utils/math'
import { ai, MAX_FISH } from './FishAI'

const DEFORM = 'koiDeform(transformed,objectNormal);'

function build(gl: THREE.WebGLRenderer, skinSize: number) {
  const geo = koiGeometry()
  const swim = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FISH * 4), 4)
  const body = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FISH * 4), 4)
  const fin = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FISH * 3), 3)
  swim.setUsage(THREE.DynamicDrawUsage); body.setUsage(THREE.DynamicDrawUsage)
  ai.fish.forEach((f, i) => {
    let c = VARIETIES[f.variety].fin
    if (f.variety === 4 && f.tone > 0.55) c = [0.74, 0.72, 0.68]
    if (f.variety === 5 && f.tone > 0.75) c = [0.7, 0.2, 0.1]
    fin.setXYZ(i, ...c)
  })
  geo.setAttribute('iSwim', swim); geo.setAttribute('iBody', body); geo.setAttribute('iFin', fin)

  const skins = bakeKoiSkins(gl, ai.fish, skinSize)
  const uniforms = { tSkin: { value: skins.texture } }
  const mat = pondMaterial({ roughness: 0.34, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true, envMapIntensity: 1.3 }, {
    key: 'koi', uniforms, deform: DEFORM,
    vertexHead: KOI_DEFORM_HEAD + 'attribute vec3 iFin; varying vec2 vK; varying vec4 vFin; varying vec3 vFinC; varying vec3 vI; varying vec3 vVD;',
    world: 'vK=uv; vFin=aFin; vFinC=iFin; vI=vec3(iBody.x,iBody.z,0.0); vVD=cameraPosition-wp.xyz;',
    fragmentHead: 'precision highp sampler2DArray; uniform sampler2DArray tSkin; varying vec2 vK; varying vec4 vFin; varying vec3 vFinC; varying vec3 vI; varying vec3 vVD; float kMetal;',
    color: /* glsl */ `{ kMetal=0.0; float part=vFin.x;
      if(part<0.5||part>6.5){ vec4 k=texture(tSkin,vec3(vK,floor(vI.x+0.5))); diffuseColor.rgb=k.rgb*k.rgb; kMetal=k.a; bumpH=dot(k.rgb,vec3(0.33)); }
      else if(part>5.5){ float r=vK.x; diffuseColor.rgb=mix(vec3(0.008),vec3(0.55,0.46,0.30),smoothstep(0.50,0.58,r)*(1.0-smoothstep(0.80,0.95,r))); }
      else { float r=vFin.y,t=vFin.z; float ray=0.5+0.5*cos(t*6.2831*(part>2.5&&part<3.5?15.0:(part<1.5?11.0:9.0))+r*1.5);
        diffuseColor.rgb=vFinC*(0.78+0.22*ray)*mix(0.95,1.08,r); 
        #ifdef ALPHA_TO_COVERAGE
          diffuseColor.a=mix(1.0,0.62+0.16*ray,smoothstep(0.05,0.75,r))*(1.0-smoothstep(0.90,1.0,r+0.05*ray));
        #endif
      } }`,
    rough: 'roughnessFactor=(vFin.x>5.5&&vFin.x<6.5)?0.06:mix(roughnessFactor,0.24,kMetal);',
    emissive: /* glsl */ `metalnessFactor=kMetal; { float fr=1.0-abs(dot(normalize(vVD),normalize(vWN))); totalEmissiveRadiance+=vI.y*(vec3(0.95,0.86,0.58)*pow(fr,1.8)*0.75+diffuseColor.rgb*0.16);
      if(vFin.x>0.5&&vFin.x<5.5) totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*0.045; }`,
  })
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  depth.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + KOI_DEFORM_HEAD)
      .replace('#include <begin_vertex>', 'vec3 transformed=position; { vec3 objectNormal=vec3(0.0,1.0,0.0); koiDeform(transformed,objectNormal); }')
  }
  const mesh = new THREE.InstancedMesh(geo, mat, MAX_FISH)
  mesh.customDepthMaterial = depth
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  mesh.layers.set(L_UNDER)
  return { mesh, swim, body, dispose: () => { geo.dispose(); mat.dispose(); depth.dispose(); skins.dispose(); mesh.dispose() } }
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YZX'), p = new THREE.Vector3(), s = new THREE.Vector3()
export const hover = { id: null as number | null }

export function KoiFish() {
  const gl = useThree((x) => x.gl)
  const skin = usePond((x) => QUALITY[x.quality].skin)
  const koi = useMemo(() => build(gl, skin), [gl, skin])
  useEffect(() => () => koi.dispose(), [koi])

  useFrame(() => {
    if (clock.skip) return
    const st = usePond.getState()
    ai.count = Math.min(st.fishCount, MAX_FISH)
    // sub-step so that fast playback stays stable
    const n = Math.max(1, Math.ceil(clock.dt / 0.034))
    for (let i = 0; i < n; i++) ai.update(clock.dt / n)
    for (let i = 0; i < ai.count; i++) {
      const f = ai.fish[i]
      f.glow = lerp(f.glow, st.selected === f.id ? 1 : hover.id === f.id ? 0.7 : 0, damp(9, clock.raw))
      e.set(f.roll, -f.yaw, f.pitch)
      koi.mesh.setMatrixAt(i, m.compose(p.set(f.x, f.y, f.z), q.setFromEuler(e), s.setScalar(f.size)))
      koi.swim.setXYZW(i, f.phase % 1256.637, f.amp, f.bend, Math.max(0, f.mouth))
      koi.body.setXYZW(i, i, f.flap, f.glow, 0)
    }
    koi.mesh.count = ai.count
    koi.mesh.instanceMatrix.needsUpdate = koi.swim.needsUpdate = koi.body.needsUpdate = true
  }, -4)
  return <primitive object={koi.mesh} />
}
