import * as THREE from 'three'
import { rng } from './math'

/** Leaf atlases drawn on canvas. R = shading, G = coverage. No image files are used. */
function sheet(draw: (c: CanvasRenderingContext2D, r: () => number, s: number) => void, seed: number) {
  const s = 512, el = document.createElement('canvas')
  el.width = el.height = s
  const c = el.getContext('2d')!
  c.fillStyle = 'rgb(170,0,0)'; c.fillRect(0, 0, s, s)
  c.lineCap = 'round'; c.lineJoin = 'round'
  draw(c, rng(seed), s)
  const t = new THREE.CanvasTexture(el)
  t.anisotropy = 4
  return t
}
const shade = (v: number) => `rgb(${Math.max(20, Math.min(255, v | 0))},255,0)`

function maple(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, v: number) {
  c.save(); c.translate(x, y); c.rotate(a)
  c.fillStyle = shade(v); c.beginPath()
  const lobes = [-2.15, -1.38, -0.68, 0, 0.68, 1.38, 2.15], len = [0.5, 0.78, 0.95, 1.05, 0.95, 0.78, 0.5]
  c.moveTo(0, r * 0.12)
  lobes.forEach((t, i) => {
    const L = len[i] * r, px = Math.sin(t), py = -Math.cos(t), qx = -py, qy = px
    c.quadraticCurveTo(px * L * 0.42 - qx * r * 0.17, py * L * 0.42 - qy * r * 0.17, px * L, py * L)
    c.quadraticCurveTo(px * L * 0.42 + qx * r * 0.17, py * L * 0.42 + qy * r * 0.17, Math.sin(t + 0.35) * r * 0.2, -Math.cos(t + 0.35) * r * 0.2)
  })
  c.fill(); c.strokeStyle = shade(v * 0.72); c.lineWidth = r * 0.03
  lobes.forEach((t, i) => { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.sin(t) * len[i] * r * 0.8, -Math.cos(t) * len[i] * r * 0.8); c.stroke() })
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, r * 0.55); c.stroke()
  c.restore()
}
function blade(c: CanvasRenderingContext2D, x: number, y: number, len: number, w: number, a: number, v: number) {
  c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = shade(v)
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(w, -len * 0.35, 0, -len); c.quadraticCurveTo(-w, -len * 0.35, 0, 0); c.fill()
  c.strokeStyle = shade(v * 0.75); c.lineWidth = Math.max(1, w * 0.12); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -len * 0.85); c.stroke()
  c.restore()
}
export type LeafKind = 'maple' | 'broad' | 'bamboo' | 'needle' | 'single'
export const leafTextures = (): Record<LeafKind, THREE.Texture> => ({
  maple: sheet((c, r, s) => { for (let i = 0; i < 17; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * s * 0.36; maple(c, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.09 + r() * 0.055), r() * 6.28, 120 + i * 7) } }, 3),
  broad: sheet((c, r, s) => { for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * s * 0.33; blade(c, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.12 + r() * 0.06), s * 0.045, a + 1.57 + (r() - 0.5) * 1.6, 95 + i * 3.2) } }, 5),
  bamboo: sheet((c, r, s) => {
    c.strokeStyle = shade(110); c.lineWidth = 4; c.beginPath(); c.moveTo(s * 0.5, s * 0.98); c.quadraticCurveTo(s * 0.52, s * 0.5, s * 0.46, s * 0.2); c.stroke()
    for (let i = 0; i < 15; i++) { const t = i / 14; blade(c, s * (0.5 - t * 0.03), s * (0.92 - t * 0.68), s * (0.24 + r() * 0.12), s * 0.026, (i % 2 ? 1 : -1) * (0.7 + r() * 0.8), 120 + r() * 110) }
  }, 7),
  needle: sheet((c, r, s) => { for (let i = 0; i < 520; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * s * 0.36; const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d, b = a + (r() - 0.5) * 2, l = s * (0.05 + r() * 0.07); c.strokeStyle = shade(70 + i * 0.3); c.lineWidth = 2.6 + r() * 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke() } }, 9),
  single: sheet((c, _r, s) => maple(c, s * 0.5, s * 0.52, s * 0.44, 0, 205), 11),
})
