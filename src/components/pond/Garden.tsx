import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { materials } from '../../engine/materials'
import { bankDistance, groundHeight, pointOnBank } from '../../utils/pondShape'
import { merge, plank, post, tint, trs } from '../../utils/geometry'
import { rng } from '../../utils/math'

export const BRIDGE_X = 4.7
export const LANTERNS: [number, number, number][] = (() => {
  const a = pointOnBank(2.42, 0.75), b = pointOnBank(-1.08, 0.85)
  return [[a[0], a[1], 1], [b[0], b[1], 0.92]]
})()
export const PAVILION = { x: 4.9, z: -7.6 }

/** x, z, size, rotation */
export const PATH_STONES: [number, number, number, number][] = (() => {
  const r = rng(12), out: [number, number, number, number][] = []
  const lay = (pts: number[][]) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))), n = Math.floor(c.getLength() / 0.62)
    for (let i = 0; i <= n; i++) {
      const p = c.getPointAt(i / n), x = p.x + (r() - 0.5) * 0.22, z = p.z + (r() - 0.5) * 0.22
      if (bankDistance(x, z) > 0.55) out.push([x, z, 0.30 + r() * 0.10, r() * 6])
    }
  }
  lay([[4.7, 4.0], [4.3, 5.4], [2.4, 6.9], [-1.5, 6.9], [-5.6, 5.9], [-8.4, 2.4], [-9.2, -1.4]])
  lay([[4.7, -3.9], [4.8, -4.9], [4.9, -5.9]])
  return out
})()

function bridge() {
  const g: THREE.BufferGeometry[] = []
  let z0 = 0, z1 = 0
  for (let z = 0; z < 6; z += 0.02) { if (bankDistance(BRIDGE_X, z) < 0) z1 = z; if (bankDistance(BRIDGE_X, -z) < 0) z0 = -z }
  z0 -= 0.75; z1 += 0.75
  const L = z1 - z0, y = (t: number) => 0.30 + 0.92 * Math.sin(t * Math.PI) ** 0.9, N = 40
  const deck = '#a9846a', rail = '#8d6148'
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N, dy = (y(t + 0.01) - y(t - 0.01)) / (0.02 * L), r = Math.atan(dy)
    g.push(tint(plank(1.35, 0.055, (L / N) * 0.93, i), deck).applyMatrix4(trs(BRIDGE_X, y(t), z0 + t * L, -r)))
  }
  const beam = (x: number, h: number, w: number, d: number, col: string, from = 0, to = 1) => {
    const M = 22
    for (let i = 0; i < M; i++) {
      const a = from + ((to - from) * i) / M, b = from + ((to - from) * (i + 1)) / M, za = z0 + a * L, zb = z0 + b * L, dy = y(b) - y(a), len = Math.hypot(dy, zb - za) * 1.03
      g.push(tint(plank(w, d, len, 3), col).applyMatrix4(trs(x, (y(a) + y(b)) / 2 + h, (za + zb) / 2, -Math.atan2(dy, zb - za))))
    }
  }
  for (const s of [-1, 1]) {
    const x = BRIDGE_X + s * 0.60
    beam(x, -0.14, 0.12, 0.20, rail)
    beam(x, 0.36, 0.045, 0.05, rail); beam(x, 0.66, 0.085, 0.075, rail)
    for (let i = 0; i <= 8; i++) {
      const t = 0.02 + (i / 8) * 0.96, end = i === 0 || i === 8, h = end ? 0.98 : 0.80
      g.push(tint(post(end ? 0.065 : 0.043, end ? 0.07 : 0.045, h, 10, i), rail).applyMatrix4(trs(x, y(t) + h / 2 - 0.12, z0 + t * L)))
      if (end) g.push(tint(new THREE.SphereGeometry(0.078, 12, 8), '#4b463d').applyMatrix4(trs(x, y(t) + h - 0.10, z0 + t * L, 0, 0, 0, 1, 1.25, 1)))
    }
    for (const t of [0.30, 0.70]) g.push(tint(post(0.075, 0.085, y(t) + 1.7, 10, t), '#6c4e3c').applyMatrix4(trs(BRIDGE_X + s * 0.48, (y(t) - 1.9) / 2, z0 + t * L)))
  }
  return g
}

/** Curved hip roof (irimoya-like silhouette): surface sagging between ridge and eaves. */
function hipRoof(w: number, d: number, h: number, ridge: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = 14, m = 16
  const sides = [[1, 0], [0, 1], [-1, 0], [0, -1]]
  sides.forEach(([sx, sz]) => {
    const base = pos.length / 3
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const t = i / n, k = (j / m) * 2 - 1, hx = ridge + (w - ridge) * t, hz = 0.02 + (d - 0.02) * t
      const x = sx ? sx * hx : k * hx, z = sz ? sz * hz : k * hz
      pos.push(x, h * Math.pow(1 - t, 1.45) + 0.16 * Math.pow(Math.abs(k), 3) * t * t, z); uv.push(k * (sx ? d : w) * t, t)
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base + i * (m + 1) + j; const q = [a, a + m + 1, a + 1, a + 1, a + m + 1, a + m + 2]; idx.push(...(sx - sz > 0 ? [q[0], q[2], q[1], q[3], q[5], q[4]] : q)) }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  const nn = g.attributes.normal, flip = nn.getY(Math.floor(nn.count / 8)) < 0
  if (flip) { const ix = g.index!.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t }; g.computeVertexNormals() }
  return g
}

function pavilion() {
  const { x, z } = PAVILION, y = groundHeight(x, z), g: THREE.BufferGeometry[] = [], c = '#8a6a54'
  const at = (q: THREE.BufferGeometry, m: THREE.Matrix4) => g.push(q.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).multiply(m)))
  for (let i = 0; i < 16; i++) at(tint(plank(2.9, 0.05, 0.165, i), '#a08068'), trs(0, 0.42, -1.33 + i * 0.177))
  for (const s of [-1, 1]) {
    at(tint(plank(3.0, 0.14, 0.12, 4), c), trs(0, 0.32, s * 1.36)); at(tint(plank(0.12, 0.14, 2.8, 5), c), trs(s * 1.44, 0.32, 0))
    at(tint(plank(3.3, 0.13, 0.11, 6), c), trs(0, 2.36, s * 1.25)); at(tint(plank(0.11, 0.13, 3.0, 7), c), trs(s * 1.32, 2.48, 0))
    for (const t of [-1, 1]) at(tint(post(0.075, 0.08, 2.5, 12, s + t), c), trs(s * 1.32, 1.25, t * 1.25))
    // low rail and bench on three sides
    at(tint(plank(0.05, 0.06, 2.4, 8), c), trs(s * 1.32, 0.98, 0))
    for (let i = -3; i <= 3; i++) at(tint(plank(0.035, 0.5, 0.035, i), c), trs(s * 1.32, 0.70, i * 0.33))
  }
  at(tint(plank(2.5, 0.06, 0.06, 8), c), trs(0, 0.98, -1.25)); at(tint(plank(2.4, 0.06, 0.42, 9), '#a08068'), trs(0, 0.82, -1.0))
  for (let i = -4; i <= 4; i++) at(tint(plank(0.035, 0.5, 0.035, i), c), trs(i * 0.29, 0.70, -1.25))
  for (let i = -7; i <= 7; i++) for (const s of [-1, 1]) at(tint(plank(0.05, 0.06, 1.5, i), '#6e5342'), trs(i * 0.27, 2.62, s * 1.18, s * 0.36))
  const roof = hipRoof(2.35, 2.2, 1.05, 0.7).applyMatrix4(new THREE.Matrix4().makeTranslation(x, y + 2.42, z))
  at(tint(plank(1.6, 0.13, 0.16, 2), '#4b3a2f'), trs(0, 3.50, 0))
  return { wood: g, roof }
}

/** Yukimi-style stone lantern. */
function lantern(x: number, z: number, s: number) {
  const y = groundHeight(x, z) - 0.03, stone: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = []
  const at = (q: THREE.BufferGeometry, m: THREE.Matrix4, l = stone) => l.push(q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)).multiply(m)))
  const hex = (a: number, b: number, h: number) => new THREE.CylinderGeometry(a, b, h, 6, 3)
  at(hex(0.30, 0.36, 0.14), trs(0, 0.07, 0)); at(hex(0.22, 0.29, 0.07), trs(0, 0.17, 0))
  at(new THREE.CylinderGeometry(0.105, 0.125, 0.62, 18, 4), trs(0, 0.50, 0)); at(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 18), trs(0, 0.52, 0))
  at(hex(0.31, 0.19, 0.13), trs(0, 0.86, 0)); at(hex(0.29, 0.31, 0.04), trs(0, 0.94, 0))
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; at(new THREE.BoxGeometry(0.052, 0.30, 0.052), trs(Math.sin(a) * 0.198, 1.10, Math.cos(a) * 0.198, 0, a)) }
  at(hex(0.235, 0.235, 0.035), trs(0, 0.965, 0)); at(hex(0.235, 0.235, 0.035), trs(0, 1.24, 0))
  at(hex(0.158, 0.158, 0.26), trs(0, 1.10, 0), glow)
  const cap = new THREE.LatheGeometry([[0.0, 0.30], [0.07, 0.285], [0.10, 0.23], [0.20, 0.14], [0.34, 0.075], [0.45, 0.065], [0.455, 0.015], [0.0, 0.0]].map(([a, b]) => new THREE.Vector2(a, b)), 6)
  at(cap, trs(0, 1.25, 0)); at(new THREE.SphereGeometry(0.075, 14, 10), trs(0, 1.60, 0, 0, 0, 0, 1, 1.2, 1)); at(new THREE.ConeGeometry(0.035, 0.09, 10), trs(0, 1.71, 0))
  return { stone, glow }
}

export function Garden() {
  const o = useMemo(() => {
    const p = pavilion(), l = LANTERNS.map((a) => lantern(...a)), strip = (x: THREE.BufferGeometry) => { x.deleteAttribute('uv'); return x }
    return { wood: merge([...bridge(), ...p.wood]), roof: p.roof, stone: merge(l.flatMap((a) => a.stone).map(strip)), glow: merge(l.flatMap((a) => a.glow).map(strip)) }
  }, [])
  useEffect(() => () => Object.values(o).forEach((g) => g.dispose()), [o])
  const m = materials()
  return (
    <>
      <mesh geometry={o.wood} material={m.wood} castShadow receiveShadow />
      <mesh geometry={o.roof} material={m.roof} castShadow receiveShadow />
      <mesh geometry={o.stone} material={m.stone} castShadow receiveShadow />
      <mesh geometry={o.glow} material={m.paper} />
    </>
  )
}
