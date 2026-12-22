import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { materials } from '../../engine/materials'
import { bankDistance, FALL, groundHeight } from '../../utils/pondShape'
import { card, Instances, limb, merge, trs } from '../../utils/geometry'
import { lerp, rng } from '../../utils/math'
import { BRIDGE_X, LANTERNS, PAVILION } from './Garden'
import { QUALITY, usePond } from '../../store/pondStore'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Japanese maple: low forks, long horizontal limbs, foliage in flat layers. */
function mapleTree(x: number, z: number, h: number, lean: THREE.Vector3, seed: number, palette: string[], wood: THREE.BufferGeometry[], leaves: Instances) {
  const r = rng(seed), cols = palette.map((c) => new THREE.Color(c)), top = V(x, groundHeight(x, z) + h * 0.8, z).addScaledVector(lean, h * 0.35)
  const layer = (p: THREE.Vector3, rad: number) => {
    const n = Math.round(46 * rad * rad + 18)
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * rad, q = V(p.x + Math.cos(a) * d, p.y + (r() - 0.5) * 0.24 * rad - d * 0.16, p.z + Math.sin(a) * d)
      const nrm = V(Math.cos(a) * d * 0.55 + (r() - 0.5) * 0.9, 1.0 + (r() - 0.5) * 0.5, Math.sin(a) * d * 0.55 + (r() - 0.5) * 0.9).normalize()
      leaves.leaf(q, nrm, lerp(0.34, 0.56, r()), r() * 6.28, cols[Math.floor(r() * cols.length)].clone().multiplyScalar(lerp(0.65, 1.2, r())))
    }
  }
  const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => {
    let a = p.clone()
    const dir = d.clone(), seg = 3
    for (let i = 0; i < seg; i++) {
      dir.x += (r() - 0.5) * 0.45; dir.z += (r() - 0.5) * 0.45; dir.y += depth > 1 ? -0.04 : 0.04; dir.normalize()
      const b = a.clone().addScaledVector(dir, len / seg)
      wood.push(limb(a, b, rad * (1 - (i / seg) * 0.35), rad * (1 - ((i + 1) / seg) * 0.35), depth > 2 ? 5 : 8)); a = b
    }
    if (depth >= 2) layer(a.clone().add(V(0, 0.05, 0)), lerp(0.6, 1.0, r()) * h * 0.21)
    if (depth >= 4) return
    const kids = depth === 0 ? 3 : depth === 3 ? 1 : 2 + (r() < 0.45 ? 1 : 0), off = r() * 6.28
    for (let k = 0; k < kids; k++) {
      const t = off + (k / kids) * 6.28 + (r() - 0.5) * 0.7, flat = depth === 0 ? 0.75 : 1.25
      const nd = dir.clone().multiplyScalar(0.55).add(V(Math.cos(t) * flat, depth === 0 ? 0.65 : 0.12, Math.sin(t) * flat)).addScaledVector(lean, 0.35).normalize()
      grow(a, nd, len * lerp(0.66, 0.86, r()), rad * 0.60, depth + 1)
    }
  }
  grow(V(x, groundHeight(x, z) - 0.1, z), V(0, 1, 0).addScaledVector(lean, 0.45).normalize(), h * 0.34, h * 0.040, 0)
  return top
}

export function Trees() {
  const foliage = usePond((s) => QUALITY[s.quality].foliage)
  const o = useMemo(() => {
    const mat = materials(), wood: THREE.BufferGeometry[] = [], maple = new Instances(), broad = new Instances(), needle = new Instances(), bamboo = new Instances(), culm = new Instances()
    mapleTree(-6.7, -2.3, 5.4, V(0.85, 0, 0.30), 21, ['#8f1d10', '#a62a12', '#b23a14', '#7c140f', '#c4501a'], wood, maple)
    mapleTree(7.9, -4.3, 4.8, V(-0.5, 0, 0.35), 8, ['#4d6b1c', '#5f7a22', '#74862a', '#3f5c18'], wood, maple)
    mapleTree(-3.9, 8.4, 4.2, V(-0.4, 0, 0.3), 33, ['#9c4a14', '#b5641c', '#7d3410', '#c07a26'], wood, maple)

    const r = rng(404)
    // bamboo grove behind the waterfall
    for (let i = 0; i < 46; i++) {
      const right = i > 33, x = right ? lerp(8.6, 11.2, r()) : lerp(-7.8, -3.6, r()), z = right ? lerp(-9.6, -7.0, r()) : lerp(-10.6, -6.9, r()), y = groundHeight(x, z)
      const h = lerp(4.6, 7.4, r()), rad = lerp(0.032, 0.055, r()), lx = (r() - 0.5) * 0.14, lz = (r() - 0.5) * 0.14 + 0.03
      const c = new THREE.Color().setHSL(lerp(0.20, 0.27, r()), 0.42, lerp(0.20, 0.33, r()))
      culm.add(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lz, 0, -lx))).multiply(trs(0, h / 2, 0, 0, 0, 0, rad, h, rad)), c)
      for (let k = 0; k < 24; k++) {
        const t = lerp(0.34, 1.02, Math.pow(r(), 0.8)), a = r() * 6.28, d = lerp(0.15, 0.75, r()) * (1.15 - t * 0.5)
        const p = V(x + lx * h * t + Math.cos(a) * d, y + h * t - d * 0.25, z + lz * h * t + Math.sin(a) * d)
        bamboo.leaf(p, V(Math.cos(a), 0.65 + r() * 0.5, Math.sin(a)).normalize(), lerp(0.55, 0.95, r()), r() * 6.28, new THREE.Color().setHSL(lerp(0.20, 0.26, r()), 0.52, lerp(0.14, 0.28, r())))
      }
    }
    // clipped shrubs
    const shrub = (x: number, z: number, s: number, hue: number) => {
      const y = groundHeight(x, z), n = Math.round(150 * s * s + 60)
      for (let i = 0; i < n; i++) {
        const u = r() * 6.28, v = Math.acos(lerp(-0.12, 1, r())), nn = V(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)), q = lerp(0.72, 1.0, r())
        broad.leaf(V(x + nn.x * s * 1.15 * q, y + nn.y * s * 0.78 * q, z + nn.z * s * q), nn.clone().add(V((r() - 0.5) * 0.7, (r() - 0.5) * 0.5, (r() - 0.5) * 0.7)).normalize(), lerp(0.24, 0.40, r()), r() * 6.28,
          new THREE.Color().setHSL(hue + (r() - 0.5) * 0.03, 0.46, lerp(0.075, 0.20, q * r() + 0.25 * nn.y)))
      }
    }
    for (const [x, z, s, h] of [[-4.6, -5.4, 0.85, 0.26], [-5.7, -5.0, 0.6, 0.24], [1.5, -6.0, 0.8, 0.25], [2.5, -6.7, 0.95, 0.28], [7.0, -5.9, 0.75, 0.25], [7.3, 1.2, 0.7, 0.26], [8.2, 1.9, 0.95, 0.24], [6.3, 4.6, 0.7, 0.27], [-7.4, 0.6, 0.65, 0.25],
      [-8.4, 4.6, 1.0, 0.26], [-2.2, 8.0, 0.8, 0.25], [0.6, 8.6, 1.0, 0.27], [3.6, 8.2, 0.8, 0.24], [9.2, -2.6, 1.0, 0.26], [-9.8, -4.0, 1.1, 0.25], [FALL.x - 2.9, FALL.z - 1.9, 0.7, 0.24], [FALL.x + 2.9, FALL.z - 2.2, 0.75, 0.27], [FALL.x + 0.2, FALL.z - 3.6, 0.8, 0.26]]) shrub(x, z, s, h)

    // surrounding woodland: closes the garden and fades into haze
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * 6.283 + (r() - 0.5) * 0.09, near = i % 2, d = near ? lerp(14.2, 16.5, r()) : lerp(18, 25, r()), x = Math.cos(a) * d, z = Math.sin(a) * d * 0.95, y = groundHeight(x, z), h = lerp(5.5, 9.5, r()) * (near ? 0.82 : 1.15), pine = r() < 0.5
      wood.push(limb(V(x, y - 0.2, z), V(x + (r() - 0.5) * 0.7, y + h * 0.85, z + (r() - 0.5) * 0.7), 0.17, 0.05, 6))
      const n = pine ? 92 : 104, set = pine ? needle : broad, hue = pine ? 0.33 : lerp(0.20, 0.29, r()), warm = !pine && r() < 0.16
      for (let k = 0; k < n; k++) {
        const t = r(), u = r() * 6.28
        let p: THREE.Vector3, nn: THREE.Vector3
        if (pine) { const lv = Math.floor(t * 7) / 7, R = (1.05 - lv) * h * 0.27, q = Math.sqrt(r()); p = V(x + Math.cos(u) * R * q, y + h * (0.20 + lv * 0.78) - q * 0.35, z + Math.sin(u) * R * q); nn = V(Math.cos(u) * 0.6, 1, Math.sin(u) * 0.6).normalize() }
        else { const v = Math.acos(lerp(-0.7, 1, t)), q = lerp(0.6, 1, r()); nn = V(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)); p = V(x + nn.x * h * 0.32 * q, y + h * 0.66 + nn.y * h * 0.30 * q, z + nn.z * h * 0.32 * q) }
        const c = warm ? new THREE.Color().setHSL(lerp(0.03, 0.10, r()), 0.62, lerp(0.12, 0.25, r())) : new THREE.Color().setHSL(hue + (r() - 0.5) * 0.03, pine ? 0.26 : 0.38, lerp(0.05, 0.15, r()))
        set.leaf(p, nn, lerp(1.1, 1.9, r()), u * 3, c)
      }
    }
    // undergrowth between the trunks
    for (let i = 0; i < 620; i++) {
      const a = r() * 6.28, d = lerp(11.8, 17.5, r()), x = Math.cos(a) * d, z = Math.sin(a) * d * 0.95
      broad.leaf(V(x, groundHeight(x, z) + r() * 0.8, z), V(-Math.cos(a) * 0.5, 0.9, -Math.sin(a) * 0.5).normalize(), lerp(0.7, 1.4, r()), r() * 6, new THREE.Color().setHSL(lerp(0.22, 0.29, r()), 0.42, lerp(0.05, 0.13, r())))
    }
    const barkGeo = merge(wood), leaf = card(1, 1, 0.16)
    const bark = new THREE.Mesh(barkGeo, mat.bark)
    mat.bark.color.set('#6d5c4b')
    const meshes = [maple.build(leaf, mat.maple), broad.build(leaf, mat.broad), needle.build(leaf, mat.needle), bamboo.build(leaf, mat.bamboo)]
    const culms = culm.build(new THREE.CylinderGeometry(0.75, 1, 1, 9, 6, true), mat.culm, false)
    ;[...meshes, culms, bark].forEach((m) => { m.castShadow = m.receiveShadow = true })
    return { meshes, culms, bark, leaf }
  }, [])
  useEffect(() => () => { o.meshes.forEach((m) => m.dispose()); o.culms.geometry.dispose(); o.culms.dispose(); o.bark.geometry.dispose(); o.leaf.dispose() }, [o])
  useEffect(() => { o.meshes.forEach((m) => { m.count = Math.floor(m.userData.full * foliage) }) }, [o, foliage])
  return <><primitive object={o.bark} /><primitive object={o.culms} />{o.meshes.map((m, i) => <primitive key={i} object={m} />)}</>
}

/** True where grass or plants would get in the way of something built. */
export const occupied = (x: number, z: number) =>
  (Math.abs(x - BRIDGE_X) < 0.95 && Math.abs(z) < 6) || (Math.abs(x - PAVILION.x) < 1.9 && Math.abs(z - PAVILION.z) < 1.8) || LANTERNS.some(([a, b]) => Math.hypot(x - a, z - b) < 0.5) || (Math.abs(x - FALL.x) < 1.5 && z < FALL.z + 0.4 && z > FALL.z - 3.2) || bankDistance(x, z) < 0.18
