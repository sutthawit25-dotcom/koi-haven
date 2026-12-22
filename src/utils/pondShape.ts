import { clamp, fbm3, smoothstep } from './math'

/** Single source of truth for the shape of the pond. Everything (terrain, water, AI, planting) reads this. */
const AX = 6.4, AZ = 4.5
/** World size of the square area covered by the ripple simulation and caustics. */
export const SIM_SIZE = 15.5

export function pondRadius(a: number) {
  const c = Math.cos(a) / AX, s = Math.sin(a) / AZ
  const e = 1 / Math.sqrt(c * c + s * s)
  return e * (1 + 0.075 * Math.sin(2 * a + 0.6) + 0.07 * Math.sin(3 * a + 2.0) + 0.03 * Math.sin(5 * a + 1.0) + 0.012 * Math.sin(11 * a))
}
/** Approximate signed distance to the bank: negative in the water, positive on land. */
export const bankDistance = (x: number, z: number) => Math.hypot(x, z) - pondRadius(Math.atan2(z, x))

export const pointOnBank = (a: number, offset = 0): [number, number] => {
  const r = pondRadius(a) + offset
  return [Math.cos(a) * r, Math.sin(a) * r]
}

/** The waterfall enters at the back of the pond. */
const [fx, fz] = pointOnBank(-1.86)
export const FALL = { x: fx, z: fz + 0.42, topZ: fz - 1.75, topY: 1.72 }

/** Boulders that stand in the water; fish swim around them. */
export const OBSTACLES = [
  { x: -3.9, z: 1.35, r: 0.62 },
  { x: 1.9, z: -2.05, r: 0.55 },
  { x: 2.45, z: 1.9, r: 0.42 },
]

export function groundHeight(x: number, z: number) {
  const d = bankDistance(x, z)
  const n = fbm3(x * 0.55 + 9, 0, z * 0.55 + 4, 3) - 0.5
  if (d < 0) {
    const t = -d
    let h = -0.5 * smoothstep(0, 0.45, t) - 1.35 * smoothstep(0.95, 2.7, t)
    h += n * 0.62 * smoothstep(0.35, 1.6, t)
    h += (fbm3(x * 2.1, 3, z * 2.1, 2) - 0.5) * 0.16 * smoothstep(0.1, 0.6, t)
    return Math.min(h, -0.01 * smoothstep(0, 0.05, t))
  }
  let h = 0.24 * smoothstep(0, 0.4, d) + 0.1 * smoothstep(0.4, 1.6, d)
  h += n * 1.15 * smoothstep(1.6, 7, d)
  // hill that carries the waterfall
  const hx = (x - FALL.x) / 3.1, hz = (z - (FALL.z - 3.4)) / 2.35
  h += 1.75 * Math.exp(-(hx * hx + hz * hz)) * smoothstep(0.15, 1.7, d)
  // land rises toward the edge of the garden
  h += 1.6 * smoothstep(9, 24, d)
  return Math.max(h, 0.0)
}

export function clampToPond(x: number, z: number, margin: number): [number, number] {
  const a = Math.atan2(z, x), r = Math.hypot(x, z), m = pondRadius(a) - margin
  if (r <= m) return [x, z]
  const k = clamp(m / r, 0, 1)
  return [x * k, z * k]
}

export const POND_GLSL = /* glsl */ `
float pondRadius(float a){
  float c=cos(a)/${AX.toFixed(3)}, s=sin(a)/${AZ.toFixed(3)};
  return (1.0/sqrt(c*c+s*s))*(1.0+0.075*sin(2.0*a+0.6)+0.07*sin(3.0*a+2.0)+0.03*sin(5.0*a+1.0)+0.012*sin(11.0*a));
}
float bankDistance(vec2 p){ return length(p)-pondRadius(atan(p.y,p.x)); }
`
