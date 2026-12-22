import * as THREE from 'three'
import { atmos, U } from './shared'
import { clamp, damp, lerp, smoothstep } from '../utils/math'
import type { TimeMode, Weather } from '../store/pondStore'

type RGB = [number, number, number]
interface Key { h: number; el: number; az: number; sun: RGB; int: number; zen: RGB; hor: RGB; amb: RGB; stars: number; lamp: number; moon: number; scat: RGB; exp: number }
// az: 0 = +x (right), 90 = behind the waterfall, 180 = left
const MOON = { el: 46, az: 68 }
const KEYS: Key[] = [
  { h: 0.5, ...MOON, sun: [0.55, 0.70, 1.0], int: 1.25, zen: [0.010, 0.018, 0.045], hor: [0.035, 0.060, 0.105], amb: [0.085, 0.125, 0.20], stars: 1, lamp: 0.7, moon: 1, scat: [0.010, 0.075, 0.095], exp: 1.73 },
  { h: 4.6, ...MOON, sun: [0.5, 0.6, 0.9], int: 0, zen: [0.022, 0.035, 0.085], hor: [0.13, 0.12, 0.16], amb: [0.11, 0.13, 0.20], stars: 0.35, lamp: 0.7, moon: 0, scat: [0.015, 0.09, 0.10], exp: 1.66 },
  { h: 4.61, el: 6, az: 28, sun: [1, 0.45, 0.25], int: 0, zen: [0.022, 0.035, 0.085], hor: [0.13, 0.12, 0.16], amb: [0.11, 0.13, 0.20], stars: 0.35, lamp: 0.7, moon: 0, scat: [0.015, 0.09, 0.10], exp: 1.66 },
  { h: 6.1, el: 24, az: 38, sun: [1, 0.64, 0.38], int: 5.0, zen: [0.16, 0.25, 0.42], hor: [0.95, 0.58, 0.38], amb: [0.36, 0.34, 0.38], stars: 0, lamp: 0.25, moon: 0, scat: [0.05, 0.135, 0.115], exp: 1.34 },
  { h: 9, el: 44, az: 52, sun: [1, 0.90, 0.74], int: 4.4, zen: [0.13, 0.31, 0.62], hor: [0.62, 0.74, 0.82], amb: [0.46, 0.53, 0.58], stars: 0, lamp: 0, moon: 0, scat: [0.045, 0.140, 0.112], exp: 1.22 },
  { h: 12.5, el: 68, az: 98, sun: [1, 0.96, 0.89], int: 5.2, zen: [0.10, 0.28, 0.64], hor: [0.60, 0.76, 0.88], amb: [0.54, 0.62, 0.68], stars: 0, lamp: 0, moon: 0, scat: [0.040, 0.150, 0.122], exp: 1.09 },
  { h: 16, el: 40, az: 135, sun: [1, 0.84, 0.62], int: 4.4, zen: [0.13, 0.29, 0.58], hor: [0.74, 0.70, 0.62], amb: [0.46, 0.48, 0.50], stars: 0, lamp: 0, moon: 0, scat: [0.04, 0.145, 0.12], exp: 1.22 },
  { h: 17.8, el: 25, az: 128, sun: [1, 0.56, 0.25], int: 5.6, zen: [0.15, 0.17, 0.34], hor: [1.05, 0.50, 0.22], amb: [0.36, 0.29, 0.31], stars: 0, lamp: 0.4, moon: 0, scat: [0.06, 0.115, 0.09], exp: 1.34 },
  { h: 19.2, el: 4, az: 158, sun: [1, 0.35, 0.18], int: 0, zen: [0.035, 0.045, 0.11], hor: [0.22, 0.12, 0.15], amb: [0.13, 0.12, 0.18], stars: 0.3, lamp: 0.9, moon: 0, scat: [0.02, 0.08, 0.085], exp: 1.60 },
  { h: 19.21, ...MOON, sun: [0.55, 0.65, 1], int: 0, zen: [0.035, 0.045, 0.11], hor: [0.22, 0.12, 0.15], amb: [0.13, 0.12, 0.18], stars: 0.3, lamp: 0.9, moon: 0, scat: [0.02, 0.08, 0.085], exp: 1.60 },
  { h: 21, ...MOON, sun: [0.5, 0.62, 1.0], int: 0.32, zen: [0.008, 0.012, 0.032], hor: [0.030, 0.038, 0.066], amb: [0.060, 0.075, 0.125], stars: 0.8, lamp: 1, moon: 0.12, scat: [0.015, 0.07, 0.075], exp: 1.92 },
]
export const HOURS: Record<TimeMode, number> = { sunrise: 6.1, morning: 9, noon: 12.5, sunset: 17.8, night: 21, moon: 0.5 }
export const nearestMode = (h: number): TimeMode => {
  let best: TimeMode = 'morning', d = 99
  for (const k in HOURS) { const x = Math.abs(((h - HOURS[k as TimeMode] + 36) % 24) - 12); if (x < d) { d = x; best = k as TimeMode } }
  return best
}

const SKY: Record<Weather, { cloud: number; rain: number; mist: number; wind: number }> = {
  clear: { cloud: 0.14, rain: 0, mist: 0, wind: 0 },
  cloudy: { cloud: 0.86, rain: 0, mist: 0.10, wind: 0.18 },
  drizzle: { cloud: 0.80, rain: 0.32, mist: 0.25, wind: 0.10 },
  rain: { cloud: 1, rain: 1, mist: 0.18, wind: 0.42 },
  mist: { cloud: 0.5, rain: 0, mist: 1, wind: -0.2 },
}

const c1 = new THREE.Color(), c2 = new THREE.Color(), grey = new THREE.Color()
const mix = (out: THREE.Color, a: RGB, b: RGB, t: number) => out.copy(c1.setRGB(...a)).lerp(c2.setRGB(...b), t)
const lum = (c: THREE.Color) => c.r * 0.25 + c.g * 0.6 + c.b * 0.15
const ambient = new THREE.Color()
export const lampState = { flicker: 1 }

let travel: { from: number; to: number; t: number; len: number } | null = null
let lastMode: TimeMode | null = null

/** Advance the clock. A chosen mode plays the sky forward (or back) to that hour over a few seconds. */
export function updateClock(raw: number, dt: number, mode: TimeMode, auto: boolean) {
  if (lastMode === null) { atmos.hour = HOURS[mode]; lastMode = mode }
  if (mode !== lastMode) {
    lastMode = mode
    let d = (HOURS[mode] - atmos.hour + 24) % 24
    if (d > 15) d -= 24
    if (Math.abs(d) > 0.02) travel = { from: atmos.hour, to: atmos.hour + d, t: 0, len: 3.5 + Math.abs(d) * 0.22 }
  }
  if (travel) {
    travel.t += raw / travel.len
    atmos.hour = (lerp(travel.from, travel.to, smoothstep(0, 1, travel.t)) + 24) % 24
    if (travel.t >= 1) travel = null
  } else if (auto) atmos.hour = (atmos.hour + dt * (24 / 480)) % 24 // one day = 8 minutes
}
/** Lets the auto clock move the selected mode without starting a transition. */
export const syncMode = (m: TimeMode) => { lastMode = m }
export const isTravelling = () => travel !== null

export function updateAtmosphere(raw: number, weather: Weather, windSetting: number, brightness: number, t: number) {
  const w = SKY[weather], k = damp(0.75, raw)
  atmos.cloud = lerp(atmos.cloud, w.cloud, k)
  atmos.rain = lerp(atmos.rain, w.rain, k * (w.rain > atmos.rain ? 0.7 : 1.3))
  atmos.mist = lerp(atmos.mist, w.mist, k)
  atmos.gust = lerp(atmos.gust, 0, damp(0.35, raw))
  atmos.wind = lerp(atmos.wind, clamp(windSetting * (1 + w.wind * 1.6) + w.wind * 0.35 + atmos.gust, 0.02, 1.8), damp(1.2, raw))

  const h = atmos.hour
  let i = KEYS.findIndex((x) => x.h > h)
  const b = i === -1 ? KEYS[0] : KEYS[i], a = i <= 0 ? KEYS[KEYS.length - 1] : KEYS[i - 1]
  const span = (b.h - a.h + 24) % 24 || 24, f = clamp(((h - a.h + 24) % 24) / span)
  const el = THREE.MathUtils.degToRad(lerp(a.el, b.el, f)), az = THREE.MathUtils.degToRad(lerp(a.az, b.az, f))
  U.uSunDir.value.set(Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az))

  const cl = atmos.cloud, over = smoothstep(0.35, 1, cl)
  atmos.sunIntensity = lerp(a.int, b.int, f) * (1 - 0.9 * over) * (1 - 0.35 * atmos.mist)
  mix(U.uSunCol.value, a.sun, b.sun, f).multiplyScalar(atmos.sunIntensity)
  mix(atmos.zenith, a.zen, b.zen, f); mix(atmos.horizon, a.hor, b.hor, f); mix(ambient, a.amb, b.amb, f)
  // overcast skies lose colour and even out
  const g = lum(atmos.horizon) * 0.62 + lum(atmos.zenith) * 0.3
  grey.setRGB(g * 0.93, g * 0.99, g * 1.05)
  atmos.zenith.lerp(grey, over * 0.88); atmos.horizon.lerp(grey, over * 0.72 + atmos.mist * 0.12)
  const ag = lum(ambient); ambient.lerp(grey.setRGB(ag * 0.95, ag, ag * 1.04), over * 0.7).multiplyScalar(1 - 0.12 * atmos.rain)
  U.uAmbCol.value.copy(ambient)
  mix(U.uScatter.value, a.scat, b.scat, f)
  const sg = lum(U.uScatter.value); U.uScatter.value.lerp(grey.setRGB(sg * 0.72, sg, sg * 0.98), over * 0.6 + atmos.mist * 0.2)

  atmos.night = clamp(1 - smoothstep(0.1, 0.32, ag))
  atmos.lantern = Math.max(lerp(a.lamp, b.lamp, f), atmos.rain * 0.35, atmos.mist * 0.25)
  atmos.stars = lerp(a.stars, b.stars, f) * (1 - over); atmos.moon = lerp(a.moon, b.moon, f) * (1 - over * 0.9)
  atmos.exposure = lerp(a.exp, b.exp, f) * brightness * (1 + 0.22 * over)
  atmos.fog.copy(atmos.horizon).lerp(ambient, 0.45)
  atmos.fogDensity = 0.011 + atmos.mist * 0.036 + atmos.rain * 0.008
  atmos.shoot = Math.max(0, atmos.shoot - raw * 0.9)
  U.uWind.value = atmos.wind; U.uWet.value = lerp(U.uWet.value, atmos.rain > 0.05 ? 1 : 0, damp(0.25, raw)); U.uRain.value = atmos.rain
  U.uCausticAmt.value = clamp(atmos.sunIntensity / 2.2) * 0.8
  lampState.flicker = 0.93 + 0.05 * Math.sin(t * 7.3) + 0.03 * Math.sin(t * 17.1 + 1)
}
