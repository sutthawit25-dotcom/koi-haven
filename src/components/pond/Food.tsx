import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clock } from '../../engine/shared'
import { ai, MAX_PELLETS } from './FishAI'

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3()

export function Food() {
  const mesh = useMemo(() => {
    const x = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.026, 1), new THREE.MeshStandardMaterial({ color: '#8a5526', roughness: 0.85 }), MAX_PELLETS)
    x.frustumCulled = false; x.castShadow = true
    return x
  }, [])
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose() }, [mesh])
  useFrame(() => {
    if (clock.skip) return
    let n = 0
    for (const f of ai.pellets) if (f.on) mesh.setMatrixAt(n++, m.compose(p.set(f.x, f.y + 0.006, f.z), q.setFromEuler(e.set(f.rot, f.rot * 2, 0)), s.setScalar(0.8 + ((f.rot * 7) % 1) * 0.4)))
    mesh.count = n
    mesh.visible = n > 0
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}
