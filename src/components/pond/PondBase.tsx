import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { materials } from '../../engine/materials'
import { bankDistance, groundHeight, pondRadius } from '../../utils/pondShape'

/** Terrain in one mesh: basin, shelf, banks, waterfall hill and garden. Rings follow the shoreline. */
function terrain() {
  const seg = 260, inner = 58, outer = 62, pos: number[] = [], bank: number[] = [], idx: number[] = []
  for (let i = 0; i <= inner + outer; i++) for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * Math.PI * 2, R = pondRadius(a)
    const r = i <= inner ? R * Math.pow(i / inner, 0.8) : R + 40 * Math.pow((i - inner) / outer, 2.3) + (i - inner) * 0.035
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    pos.push(x, groundHeight(x, z), z); bank.push(bankDistance(x, z))
  }
  const w = seg + 1
  for (let i = 0; i < inner + outer; i++) for (let j = 0; j < seg; j++) { const a = i * w + j; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aBank', new THREE.Float32BufferAttribute(bank, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  const n = g.attributes.normal
  for (let i = 0; i <= inner + outer; i++) { const a = i * w, b = a + seg; const v = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z) }
  return g
}

export function PondBase() {
  const geo = useMemo(terrain, [])
  useEffect(() => () => geo.dispose(), [geo])
  return <mesh geometry={geo} material={materials().terrain} receiveShadow />
}
