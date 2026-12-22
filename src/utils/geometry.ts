import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { fbm3, lerp, rng } from './math'

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler()
export function trs(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))
}

/** Box whose UVs are in metres with u along the longest side, so wood grain runs the right way. */
export function plank(w: number, h: number, d: number, seed = 0) {
  const g = new THREE.BoxGeometry(w, h, d)
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
  const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2
  const o = (seed * 0.377) % 1
  for (let i = 0; i < p.count; i++) {
    const c = [p.getX(i), p.getY(i), p.getZ(i)], a = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))]
    const axis = a.indexOf(Math.max(...a)), rest = [0, 1, 2].filter((k) => k !== axis)
    const u = rest.includes(long) ? long : rest[0], v = rest.find((k) => k !== u)!
    uv.setXY(i, c[u] * 0.5 + o, c[v] * 0.8 + o * 3.1)
  }
  return g
}
export function post(r1: number, r2: number, h: number, seg = 10, seed = 0) {
  const g = new THREE.CylinderGeometry(r1, r2, h, seg)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * h * 0.5 + seed * 0.31, uv.getX(i) * r1 * 6)
  return g
}
/** Tapered limb between two points. */
export function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, seg = 7) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length()
  const g = post(rb, ra, len * 1.04, seg)
  _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
  g.applyMatrix4(_m.compose(a.clone().add(b).multiplyScalar(0.5), _q, new THREE.Vector3(1, 1, 1)))
  return g
}
export const merge = (list: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)))
  list.forEach((x) => x.dispose())
  return g
}
export const tint = (g: THREE.BufferGeometry, c: THREE.ColorRepresentation) => {
  const k = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < a.length; i += 3) k.toArray(a, i)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}

/** Weathered boulder: icosphere cut by a few soft planes, then eroded with noise. */
export function rockGeometry(seed: number, detail = 4) {
  const r = rng(seed * 977 + 5)
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail * 3)
  g.deleteAttribute('normal'); g.deleteAttribute('uv')
  g = mergeVertices(g, 1e-4)
  const cuts = Array.from({ length: 9 }, () => ({ n: new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.9, r() - 0.5).normalize(), d: lerp(0.62, 0.92, r()) }))
  const p = g.attributes.position, v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    for (const c of cuts) { const k = v.dot(c.n) - c.d; if (k > 0) v.addScaledVector(c.n, -k * 0.86) }
    const n = fbm3(v.x * 1.6 + seed * 9, v.y * 1.6, v.z * 1.6, 4) - 0.5, f = fbm3(v.x * 5 + seed, v.y * 5, v.z * 5, 3) - 0.5
    v.multiplyScalar(1 + n * 0.42 + f * 0.11)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

/** Single leaf card with normals that will be oriented by the instance matrix. */
export function card(w = 1, h = 1, bend = 0.12) {
  const g = new THREE.PlaneGeometry(w, h, 2, 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, -bend * (Math.pow(p.getX(i) / w, 2) + Math.pow(p.getY(i) / h, 2)) * 2)
  return g
}

/** Collects instances, shuffled so that lowering `count` thins foliage evenly. */
export class Instances {
  m: THREE.Matrix4[] = []
  c: THREE.Color[] = []
  add(m: THREE.Matrix4, c: THREE.Color) { this.m.push(m); this.c.push(c) }
  leaf(pos: THREE.Vector3, normal: THREE.Vector3, size: number, spin: number, color: THREE.Color) {
    _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
    const q = _q.clone().multiply(new THREE.Quaternion().setFromEuler(_e.set(0, 0, spin)))
    this.add(new THREE.Matrix4().compose(pos, q, new THREE.Vector3(size, size, size)), color)
  }
  build(g: THREE.BufferGeometry, mat: THREE.Material, shuffle = true) {
    const n = this.m.length, order = [...Array(n).keys()], r = rng(n)
    if (shuffle) for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
    const mesh = new THREE.InstancedMesh(g, mat, Math.max(n, 1))
    order.forEach((k, i) => { mesh.setMatrixAt(i, this.m[k]); mesh.setColorAt(i, this.c[k]) })
    mesh.count = n
    mesh.userData.full = n
    mesh.frustumCulled = false
    return mesh
  }
}
