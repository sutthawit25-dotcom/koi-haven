import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { materials } from '../../engine/materials'
import { bankDistance, FALL, groundHeight, OBSTACLES, pointOnBank } from '../../utils/pondShape'
import { Instances, rockGeometry, trs } from '../../utils/geometry'
import { lerp, rng } from '../../utils/math'
import { PATH_STONES } from './Garden'

/** Every stone in the garden: shoreline, waterfall, boulders, submerged ledges, stepping stones. */
export function Rocks() {
  const meshes = useMemo(() => {
    // 0-5: full detail, 6-11: same shapes with a quarter of the triangles for small stones
    const r = rng(77), sets = Array.from({ length: 12 }, () => new Instances())
    const col = () => { const v = lerp(0.72, 1.18, r()), w = r(); return new THREE.Color(v * lerp(0.96, 1.06, w), v, v * lerp(1.04, 0.90, w)) }
    const put = (x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = r() * 6.28, k = Math.floor(r() * 6), tilt = 0.25) =>
      sets[Math.max(sx, sz) < 0.42 ? k + 6 : k].add(trs(x, y, z, (r() - 0.5) * tilt, ry, (r() - 0.5) * tilt, sx, sy, sz), col())

    // shoreline: overlapping stones of very different sizes, with a few gaps where moss meets water
    for (let a = 0; a < Math.PI * 2;) {
      const big = r() < 0.22, s = big ? lerp(0.42, 0.72, r()) : lerp(0.15, 0.36, r())
      const [x, z] = pointOnBank(a, lerp(-0.12, 0.18, r()))
      const fall = z < -2 && Math.abs(x - FALL.x) < 0.78
      const bridge = Math.abs(x - 4.7) < 0.9 && Math.abs(z) > 1.5
      if (r() > 0.07 && !fall) put(x, lerp(-0.06, 0.05, r()) - (big ? 0.08 : 0), z, s * lerp(1, 1.35, r()), s * (bridge ? 0.45 : lerp(0.55, 0.95, r())), s, -a + r() * 0.8)
      if (r() < 0.55) { const [u, v] = pointOnBank(a + 0.03, lerp(0.35, 0.8, r())); const q = lerp(0.08, 0.24, r()); put(u, groundHeight(u, v) + q * 0.15, v, q * 1.2, q * 0.8, q) }
      if (r() < 0.75) { const [u, v] = pointOnBank(a, -lerp(0.3, 0.75, r())); const q = lerp(0.16, 0.42, r()); put(u, groundHeight(u, v) + q * 0.1, v, q * 1.3, q * 0.7, q) }
      a += (s * 1.45) / Math.hypot(x, z)
    }
    // pond floor: ledges and loose stones, leaving open water in the middle
    for (let i = 0; i < 95; i++) {
      const [x, z] = pointOnBank(r() * 6.28, -lerp(0.7, 4.0, Math.pow(r(), 1.3))), s = lerp(0.06, 0.34, Math.pow(r(), 2))
      if (bankDistance(x, z) < -0.4) put(x, groundHeight(x, z) + s * 0.12, z, s * 1.25, s * 0.7, s)
    }
    for (const o of OBSTACLES) {
      const y = groundHeight(o.x, o.z)
      put(o.x + 0.1, y * 0.80, o.z - 0.1, o.r * 1.75, -y * 0.42, o.r * 1.5, 1.1, 4, 0.2)
      put(o.x, y * 0.22, o.z, o.r * 1.3, -y * 0.42 + 0.26, o.r * 1.1, 0.6, 2, 0.1)
      put(o.x + o.r * 1.3, y * 0.82, o.z + 0.45, o.r * 0.95, -y * 0.27, o.r * 0.8)
    }
    // waterfall cliff
    const fx = FALL.x, fz = FALL.z
    const cliff: number[][] = [
      [0, 0.62, -2.02, 1.10, 1.0, 0.86], [0, 0.02, -0.92, 0.95, 0.80, 0.56], [0.1, 1.05, -2.7, 1.2, 0.60, 1.0],
      [-1.02, 0.62, -0.95, 0.62, 1.05, 0.66], [1.05, 0.60, -1.0, 0.64, 1.10, 0.70], [-0.98, 0.10, -0.15, 0.50, 0.62, 0.52], [1.02, 0.08, -0.12, 0.52, 0.55, 0.50],
      [-1.75, 0.50, -1.35, 0.78, 0.92, 0.72], [1.85, 0.42, -1.45, 0.82, 0.84, 0.78], [-1.70, 0.08, -0.35, 0.56, 0.46, 0.5], [1.80, 0.05, -0.38, 0.62, 0.45, 0.52],
      [-1.0, 1.45, -2.0, 0.58, 0.62, 0.55], [1.02, 1.42, -2.0, 0.52, 0.55, 0.60], [-2.65, 0.35, -1.0, 0.6, 0.5, 0.55], [2.75, 0.30, -1.1, 0.55, 0.46, 0.6], [-0.42, -0.1, 0.42, 0.24, 0.17, 0.2], [0.58, -0.08, 0.50, 0.20, 0.16, 0.2],
    ]
    cliff.forEach(([x, y, z, sx, sy, sz], i) => put(fx + x, y, fz + z, sx, sy, sz, i * 1.3, i % 6, 0.12))
    // garden boulders in groups of three
    for (const [x, z, s] of [[-6.9, 2.7, 0.85], [-7.6, 3.4, 0.5], [-6.3, 3.5, 0.36], [6.9, -1.4, 0.75], [7.6, -0.9, 0.42], [1.0, 5.7, 0.55], [1.7, 6.0, 0.32], [-3.2, -6.3, 0.6], [7.6, 3.2, 0.62]])
      put(x, groundHeight(x, z) + s * 0.22, z, s * 1.15, s * 0.95, s)
    for (const [x, z, s, ry] of PATH_STONES) put(x, groundHeight(x, z) + 0.005, z, s, 0.075, s * 0.8, ry, Math.floor(r() * 6), 0.03)

    return sets.map((s, i) => {
      const m = s.build(rockGeometry((i % 6) + 1, i < 6 ? 4 : 2), materials().stone, false)
      m.castShadow = m.receiveShadow = true
      return m
    })
  }, [])
  useEffect(() => () => meshes.forEach((m) => { m.geometry.dispose(); m.dispose() }), [meshes])
  return <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</>
}
