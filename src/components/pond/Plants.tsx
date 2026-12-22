import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { materials } from '../../engine/materials'
import { L_UNDER } from '../../engine/shared'
import { bankDistance, FALL, groundHeight, OBSTACLES, pointOnBank } from '../../utils/pondShape'
import { Instances, merge, tint, trs } from '../../utils/geometry'
import { lerp, rng, smoothstep } from '../../utils/math'
import { occupied } from './Trees'
import { PATH_STONES } from './Garden'
import { QUALITY, usePond } from '../../store/pondStore'

/** Tuft of curved blades; uv.y runs root to tip and drives wind and shading. */
function tuft(blades: number, h: number, w: number, spread: number, seed: number, droop = 0.35) {
  const r = rng(seed), pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], S = 4
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * spread, hh = h * lerp(0.55, 1, r()), out = droop * lerp(0.4, 1.3, r()) * hh, ca = Math.cos(a), sa = Math.sin(a), f = r() * 6.28, base = pos.length / 3
    for (let i = 0; i <= S; i++) {
      const t = i / S, ww = w * (1 - t * t) * 0.5 + 0.0008, x = ca * (d + out * t * t), z = sa * (d + out * t * t), y = hh * t * (1 - 0.25 * droop * t)
      for (const s of [-1, 1]) { pos.push(x + Math.cos(f) * ww * s, y, z + Math.sin(f) * ww * s); uv.push(s * 0.5 + 0.5, t); nor.push(ca * 0.35, 0.93, sa * 0.35) }
      if (i < S) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx)
  return g
}

function padGeometry() {
  const pos: number[] = [0, 0, 0], uv = [0.5, 0.5], idx: number[] = [], n = 40, rings = 4, notch = 0.20
  for (let k = 1; k <= rings; k++) for (let i = 0; i <= n; i++) {
    const a = notch + (i / n) * (Math.PI * 2 - notch * 2), rr = k / rings, R = rr * (1 + 0.025 * Math.sin(a * 5) + 0.015 * Math.sin(a * 9 + 1))
    pos.push(Math.cos(a) * R, 0.012 * Math.sin(a * 4) * rr * rr + 0.035 * smoothstep(0.8, 1, rr), Math.sin(a) * R); uv.push(0.5 + Math.cos(a) * rr * 0.5, 0.5 + Math.sin(a) * rr * 0.5)
  }
  const at = (k: number, i: number) => (k === 0 ? 0 : 1 + (k - 1) * (n + 1) + i)
  for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) { if (k > 0) idx.push(at(k, i), at(k, i + 1), at(k + 1, i)); idx.push(at(k + 1, i), k ? at(k, i + 1) : 0, at(k + 1, i + 1)) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  if (g.attributes.normal.getY(5) < 0) { const x = g.index!.array; for (let i = 0; i < x.length; i += 3) { const t = x[i]; x[i] = x[i + 1]; x[i + 1] = t } g.computeVertexNormals() }
  return g
}

/** Water lily: layered cupped petals around a golden centre. */
function flower(base: string, tip: string) {
  const parts: THREE.BufferGeometry[] = []
  const petal = () => {
    const g = new THREE.PlaneGeometry(1, 1, 4, 7), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(base), b = new THREE.Color(tip), k = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) + 0.5, u = p.getX(i) * 2, w = 0.21 * Math.pow(Math.sin(Math.PI * Math.min(0.98, 0.10 + t * 0.89)), 0.8)
      p.setXYZ(i, u * w, 0.16 * u * u * (1 - t * 0.6) + 0.30 * t * t, t); k.copy(a).lerp(b, smoothstep(0.1, 1, t)).toArray(c, i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals()
    return g
  }
  ;[[9, 0.24, 0.12], [8, 0.215, 0.50], [7, 0.175, 0.90], [5, 0.13, 1.2]].forEach(([n, s, up], ring) => {
    for (let i = 0; i < n; i++) parts.push(petal().applyMatrix4(new THREE.Matrix4().makeRotationY((i / n) * 6.283 + ring * 0.4).multiply(new THREE.Matrix4().makeRotationX(-up)).multiply(new THREE.Matrix4().makeScale(s, s, s))))
  })
  for (let i = 0; i < 16; i++) { const a = i * 2.4, d = Math.sqrt(i / 16) * 0.035; parts.push(tint(new THREE.CylinderGeometry(0.004, 0.004, 0.055, 4), '#e0a21e').applyMatrix4(trs(Math.cos(a) * d, 0.045, Math.sin(a) * d, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4))) }
  return merge(parts)
}

export function Plants() {
  const foliage = usePond((s) => QUALITY[s.quality].foliage)
  const o = useMemo(() => {
    const mat = materials(), r = rng(909), out: THREE.InstancedMesh[] = [], green = (h: number, s: number, l: number) => new THREE.Color().setHSL(h + (r() - 0.5) * 0.03, s, l * lerp(0.7, 1.3, r()))
    const lawn = new Instances(), sedge = new Instances(), reed = new Instances(), weed = new Instances(), pads = new Instances(), white = new Instances(), pink = new Instances()
    const onPath = (x: number, z: number) => PATH_STONES.some(([a, b]) => Math.hypot(a - x, b - z) < 0.36)
    for (let i = 0; i < 5200; i++) {
      const [x, z] = pointOnBank(r() * 6.283, lerp(0.25, 7.5, Math.pow(r(), 1.5)))
      if (!occupied(x, z) && !onPath(x, z)) lawn.add(trs(x, groundHeight(x, z) - 0.01, z, 0, r() * 6, 0, lerp(0.6, 1.25, r())), green(0.225, 0.50, 0.24))
    }
    // ornamental sedge at the water's edge, in drifts
    for (let i = 0; i < 190; i++) {
      const a = r() * 6.283, drift = Math.sin(a * 3 + 1) + Math.sin(a * 7) * 0.6
      if (drift < -0.1) continue
      const [x, z] = pointOnBank(a, lerp(0.12, 0.95, r()))
      if (!occupied(x, z)) sedge.add(trs(x, groundHeight(x, z) - 0.02, z, 0, r() * 6, 0, lerp(0.55, 1.15, r())), green(0.21, 0.44, 0.19))
    }
    for (const c of [2.75, 0.42, -2.55, 3.45, 1.30]) for (let i = 0; i < 9; i++) {
      const [x, z] = pointOnBank(c + (r() - 0.5) * 0.26, -lerp(0.05, 0.42, r()))
      reed.add(trs(x, groundHeight(x, z) - 0.03, z, 0, r() * 6, 0, lerp(0.7, 1.15, r())), green(0.25, 0.46, 0.17))
    }
    for (let i = 0; i < 150; i++) {
      const [x, z] = pointOnBank(r() * 6.283, -lerp(0.55, 3.6, Math.pow(r(), 1.4))), k = Math.sin(x * 1.9) + Math.sin(z * 2.3 + 1)
      if (k > 0.15 && bankDistance(x, z) < -0.5) weed.add(trs(x, groundHeight(x, z) - 0.02, z, 0, r() * 6, 0, lerp(0.5, 1.1, r())), green(0.27, 0.42, 0.13))
    }
    // lily colonies; pads never overlap
    const placed: [number, number, number][] = []
    for (const [cx, cz, rad, n] of [[-4.1, 2.35, 1.25, 17], [2.5, 2.75, 1.15, 14], [1.3, -2.9, 0.85, 8], [-5.0, -0.6, 0.7, 6]]) for (let i = 0, tries = 0; i < n && tries < 260; tries++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = lerp(0.13, 0.30, r())
      if (bankDistance(x, z) > -0.3 - s || Math.hypot(x - FALL.x, z - FALL.z) < 1.5 || OBSTACLES.some((q) => Math.hypot(x - q.x, z - q.z) < q.r * 1.3 + s) || placed.some(([u, v, w]) => Math.hypot(x - u, z - v) < (s + w) * 0.93)) continue
      placed.push([x, z, s]); i++
      pads.add(trs(x, 0.012, z, 0, r() * 6.283, 0, s), new THREE.Color().setHSL(lerp(0.24, 0.31, r()), 0.44, lerp(0.10, 0.19, r())))
      if (r() < 0.24 && s > 0.17) (r() < 0.5 ? white : pink).add(trs(x + s * 0.7, 0.035, z + s * 0.7, (r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3, lerp(0.75, 1.1, r())), new THREE.Color(1, 1, 1))
    }
    const push = (s: Instances, g: THREE.BufferGeometry, m: THREE.Material, thin: boolean, cast = false, under = false) => { const x = s.build(g, m); x.receiveShadow = true; x.castShadow = cast; x.userData.thin = thin; if (under) x.layers.set(L_UNDER); out.push(x) }
    push(lawn, tuft(8, 0.16, 0.011, 0.11, 1, 0.5), mat.grass, true)
    push(sedge, tuft(48, 0.55, 0.013, 0.07, 2, 0.85), mat.grass, false, true)
    push(reed, tuft(13, 1.05, 0.026, 0.09, 3, 0.20), mat.grass, false, true)
    push(weed, tuft(12, 0.55, 0.030, 0.10, 4, 0.35), mat.weed, false, true, true)
    push(pads, padGeometry(), mat.pad, false, true)
    push(white, flower('#f3e6c8', '#fbf7ee'), mat.petal, false, true)
    push(pink, flower('#f0d9cf', '#d9698a'), mat.petal, false, true)
    return out
  }, [])
  useEffect(() => () => o.forEach((m) => { m.geometry.dispose(); m.dispose() }), [o])
  useEffect(() => { o.forEach((m) => { if (m.userData.thin) m.count = Math.floor(m.userData.full * foliage) }) }, [o, foliage])
  return <>{o.map((m, i) => <primitive key={i} object={m} />)}</>
}
