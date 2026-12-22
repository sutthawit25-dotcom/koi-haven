import * as THREE from 'three'
import { bankDistance, clampToPond, FALL, groundHeight, OBSTACLES, pondRadius } from '../../utils/pondShape'
import { clamp, damp, lerp, noise3, rng, smoothstep, wrapAngle } from '../../utils/math'
import { VARIETIES } from '../../engine/koiPatterns'
import { water } from '../../engine/waterSim'

export type Mood = 'cruise' | 'circle' | 'explore' | 'school' | 'rest' | 'food' | 'curious' | 'flee' | 'surface' | 'jump'
export const MOOD_TH: Record<Mood, string> = {
  cruise: 'ว่ายน้ำเล่น', circle: 'ว่ายวนรอบบ่อ', explore: 'สำรวจก้นบ่อ', school: 'ว่ายรวมฝูง', rest: 'พักผ่อน',
  food: 'กำลังกินอาหาร', curious: 'สนใจผิวน้ำ', flee: 'ว่ายหนี', surface: 'ขึ้นผิวน้ำ', jump: 'กระโดดเหนือน้ำ',
}
export interface Koi {
  id: number; name: string; variety: number; seed: number; tone: number; size: number
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number; vy: number
  speed: number; wantSpeed: number; yawRate: number; phase: number; amp: number; bend: number; mouth: number; flap: number
  mood: Mood; timer: number; gx: number; gz: number; gy: number; spin: number; pace: number; bold: number; leader: number; eaten: number; glow: number
}
export interface Pellet { on: boolean; x: number; y: number; z: number; vy: number; age: number; floatFor: number; rot: number }

const NAMES = ['ฮานะ', 'ยูกิ', 'คุโระ', 'ซากุระ', 'คิน', 'สุมิ', 'อาโออิ', 'มิซุ', 'โมมิจิ', 'ฮิคาริ', 'คาเงะ', 'สึกิ', 'โคฮารุ', 'โซระ', 'ริว', 'อากาเนะ',
  'นามิ', 'โฮชิ', 'ฟูยุ', 'มัตสึ', 'ทามะ', 'ไค', 'อุเมะ', 'ฮารุ', 'เร็น', 'คาเอเดะ', 'ชิโร่', 'โทระ', 'มิโดริ', 'คาวะ']
// The first eight are one of each variety; after that kohaku-type fish are the most common, as in a real pond.
const LINEUP = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 4, 2, 0, 5, 3, 7, 6, 1, 0, 4, 2, 5, 0, 7, 1, 6, 3, 2, 4, 0]
export const MAX_FISH = 30
export const MAX_PELLETS = 90
const SURFACE = -0.13

export class FishAI {
  fish: Koi[] = []
  pellets: Pellet[] = Array.from({ length: MAX_PELLETS }, () => ({ on: false, x: 0, y: 0, z: 0, vy: 0, age: 0, floatFor: 5, rot: 0 }))
  count = 16
  private r = rng(20261)
  private t = 0

  constructor() {
    for (let i = 0; i < MAX_FISH; i++) {
      const a = this.r() * Math.PI * 2, d = Math.sqrt(this.r()) * 0.72
      const x = Math.cos(a) * pondRadius(a) * d, z = Math.sin(a) * pondRadius(a) * d
      const pace = lerp(0.75, 1.3, this.r())
      this.fish.push({
        id: i + 1, name: NAMES[i], variety: LINEUP[i], seed: 1 + this.r() * 40, tone: i === 4 ? 0.2 : i === 10 ? 0.8 : this.r(), size: lerp(0.92, 1.45, this.r()),
        x, z, y: -0.4 - this.r() * 0.4, yaw: this.r() * 6.28, pitch: 0, roll: 0, vy: 0, speed: 0.3, wantSpeed: 0.3, yawRate: 0, phase: this.r() * 6, amp: 0.05, bend: 0,
        mouth: 0, flap: 0.3, mood: 'cruise', timer: this.r() * 6, gx: 0, gz: 0, gy: -0.5, spin: this.r() < 0.5 ? 1 : -1, pace, bold: this.r(), leader: -1, eaten: 0, glow: 0,
      })
      this.pickGoal(this.fish[i])
    }
  }

  private pickGoal(f: Koi) {
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 0.8
      f.gx = Math.cos(a) * pondRadius(a) * d; f.gz = Math.sin(a) * pondRadius(a) * d
      if (Math.hypot(f.gx - f.x, f.gz - f.z) > 2.2) break
    }
  }

  /** Choose what to do next; weights differ per fish so that no two follow the same loop. */
  private decide(f: Koi) {
    const u = Math.random()
    const floor = groundHeight(f.x, f.z)
    f.leader = -1
    if (u < 0.34) { f.mood = 'cruise'; f.timer = 6 + Math.random() * 9; f.wantSpeed = 0.34 * f.pace; f.gy = -0.3 - Math.random() * 0.6; this.pickGoal(f) }
    else if (u < 0.52) { f.mood = 'circle'; f.timer = 12 + Math.random() * 16; f.wantSpeed = 0.42 * f.pace; f.gy = -0.35 - Math.random() * 0.4; if (Math.random() < 0.3) f.spin *= -1 }
    else if (u < 0.65) { f.mood = 'explore'; f.timer = 7 + Math.random() * 8; f.wantSpeed = 0.2 * f.pace; f.gy = floor + 0.2; this.pickGoal(f) }
    else if (u < 0.80) {
      const o = Math.floor(Math.random() * this.count)
      if (o !== f.id - 1 && this.fish[o].leader < 0) { f.mood = 'school'; f.leader = o; f.timer = 9 + Math.random() * 12; f.wantSpeed = 0.42 * f.pace; f.gy = this.fish[o].y - 0.05 }
      else { f.mood = 'cruise'; f.timer = 5; this.pickGoal(f) }
    } else if (u < 0.91) { f.mood = 'rest'; f.timer = 4 + Math.random() * 6; f.wantSpeed = 0.045; f.gy = f.y - 0.1 }
    else { f.mood = 'surface'; f.timer = 4 + Math.random() * 3; f.wantSpeed = 0.22 * f.pace; f.gy = SURFACE; this.pickGoal(f) }
  }

  addFood(x: number, z: number, n: number, spread = 0.55) {
    for (const p of this.pellets) {
      if (n <= 0) break
      if (p.on) continue
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * spread
      const [px, pz] = clampToPond(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.25)
      Object.assign(p, { on: true, x: px, z: pz, y: 0.9 + Math.random() * 0.9, vy: 0, age: 0, floatFor: 5 + Math.random() * 9, rot: Math.random() * 6 })
      n--
    }
  }

  /** Something touched the water. Timid fish scatter, bold ones come to look. */
  disturb(x: number, z: number, strength: number, attract: boolean) {
    for (let i = 0; i < this.count; i++) {
      const f = this.fish[i], d = Math.hypot(f.x - x, f.z - z)
      if (f.mood === 'jump' || f.mood === 'food') continue
      if (!attract && d < 0.9 + strength * 1.3 + (1 - f.bold) * 0.7) {
        f.mood = 'flee'; f.timer = 0.9 + Math.random() * 1.1; f.gx = x; f.gz = z; f.wantSpeed = 1.5 * f.pace; f.gy = Math.min(-0.5, f.y - 0.3)
      } else if (attract && f.bold > 0.35 && d < 6 && f.mood !== 'flee') {
        f.mood = 'curious'; f.timer = 3.5 + Math.random() * 3.5; f.gx = x + (Math.random() - 0.5) * 0.7; f.gz = z + (Math.random() - 0.5) * 0.7; f.wantSpeed = 0.75 * f.pace; f.gy = -0.2
      }
    }
  }

  jump(): Koi | null {
    const c = this.fish.slice(0, this.count).filter((f) => bankDistance(f.x + Math.cos(f.yaw) * 1.8, f.z + Math.sin(f.yaw) * 1.8) < -1 && f.mood !== 'food' && f.mood !== 'jump')
    if (!c.length) return null
    const f = c[Math.floor(Math.random() * c.length)]
    f.mood = 'jump'; f.timer = 0; f.vy = 0
    return f
  }

  get feeding() { return this.pellets.some((p) => p.on) }

  update(dt: number) {
    if (dt <= 0) return
    this.t += dt
    this.updatePellets(dt)
    for (let i = 0; i < this.count; i++) this.updateFish(this.fish[i], dt)
  }

  private updatePellets(dt: number) {
    for (const p of this.pellets) {
      if (!p.on) continue
      p.age += dt
      if (p.y > 0.01 && p.floatFor > 0) {
        p.vy -= 9.8 * dt; p.y += p.vy * dt
        if (p.y <= 0.01) { p.y = 0; p.age = 0; water.drop(p.x, p.z, 0.12, -0.045) }
      } else if (p.age < p.floatFor) {
        p.y = 0
        // drift away from the waterfall
        const dx = p.x - FALL.x, dz = p.z - FALL.z, d = Math.hypot(dx, dz) + 0.6
        p.x += (dx / d) * dt * 0.12 / d; p.z += (dz / d) * dt * 0.12 / d
        ;[p.x, p.z] = clampToPond(p.x, p.z, 0.18)
      } else {
        p.floatFor = 0
        p.y -= dt * 0.10; p.rot += dt; p.x += Math.sin(this.t * 1.3 + p.rot) * dt * 0.03
        if (p.y < groundHeight(p.x, p.z) + 0.03) { p.y = groundHeight(p.x, p.z) + 0.03; if (p.age > 45) p.on = false }
      }
    }
  }

  private updateFish(f: Koi, dt: number) {
    if (f.mood === 'jump') return this.updateJump(f, dt)
    f.timer -= dt
    const L = f.size
    const fx = Math.cos(f.yaw), fz = Math.sin(f.yaw)
    const mx = f.x + fx * L * 0.47, mz = f.z + fz * L * 0.47 // mouth

    // food beats everything except panic
    let best: Pellet | null = null, bd = 1e9
    if (f.mood !== 'flee') for (const p of this.pellets) {
      if (!p.on || p.y > 0.05) continue
      const d = Math.hypot(p.x - mx, (p.y - f.y) * 0.8, p.z - mz)
      const s = d * (0.8 + 0.4 * noise3(f.id * 3.1, p.rot * 5, 0)) // everyone prefers a slightly different pellet
      if (s < bd && d < 5 + f.bold * 7) { bd = s; best = p }
    }
    if (best) { f.mood = 'food'; f.timer = 0.6 } else if (f.timer <= 0) {
      if (f.mood === 'food') { f.mood = 'cruise'; f.timer = 4 + Math.random() * 6; f.wantSpeed = 0.3 * f.pace; f.gy = -0.45 - Math.random() * 0.4; this.pickGoal(f) } else this.decide(f)
    }

    let dx = 0, dz = 0, want = f.wantSpeed, agility = 1
    const toGoal = () => { const x = f.gx - f.x, z = f.gz - f.z, d = Math.hypot(x, z) + 1e-4; dx = x / d; dz = z / d; return d }
    switch (f.mood) {
      case 'food':
        if (best) {
          const x = best.x - mx, z = best.z - mz, d = Math.hypot(x, z) + 1e-4
          dx = (best.x - f.x) / (d + L * 0.4); dz = (best.z - f.z) / (d + L * 0.4)
          const facing = fx * (x / d) + fz * (z / d)
          want = clamp(d * 1.5, 0.16, 1.35 * f.pace) * (facing < 0.2 ? 0.35 : 1); agility = 2.1
          f.gy = clamp(best.y - 0.055 * L, -1.7, -0.075)
          f.mouth = lerp(f.mouth, d < 0.5 ? 0.55 + 0.45 * Math.sin(this.t * 11 + f.id) : 0, damp(12, dt))
          if (d < 0.13 && Math.abs(best.y - f.y) < 0.24) {
            best.on = false; f.eaten++; f.mouth = 1.3
            water.drop(mx, mz, 0.16, 0.05)
          }
        }
        break
      case 'circle': {
        const a = Math.atan2(f.z, f.x), R = pondRadius(a), rr = Math.hypot(f.x, f.z) / R
        const goal = 0.52 + 0.2 * noise3(f.id * 7.7, this.t * 0.03, 0)
        dx = -Math.sin(a) * f.spin + Math.cos(a) * (goal - rr) * 3; dz = Math.cos(a) * f.spin + Math.sin(a) * (goal - rr) * 3
        break
      }
      case 'school': {
        const o = this.fish[f.leader]
        if (!o || f.leader >= this.count) { f.timer = 0; break }
        const side = f.id % 2 ? 1 : -1, bx = o.x - Math.cos(o.yaw) * 0.9 - Math.sin(o.yaw) * 0.55 * side, bz = o.z - Math.sin(o.yaw) * 0.9 + Math.cos(o.yaw) * 0.55 * side
        const x = bx - f.x, z = bz - f.z, d = Math.hypot(x, z) + 1e-4
        dx = (x / d) * Math.min(d, 1.4) + Math.cos(o.yaw) * 0.7; dz = (z / d) * Math.min(d, 1.4) + Math.sin(o.yaw) * 0.7
        want = clamp(o.speed * (0.75 + d * 0.35), 0.12, 0.8); f.gy = lerp(f.gy, o.y - 0.04 * side, dt)
        break
      }
      case 'flee': { const d = -toGoal(); if (d < -3) f.timer = 0; dx = -dx; dz = -dz; agility = 2.6; break }
      case 'curious': { const d = toGoal(); want *= clamp(d / 1.2, 0.12, 1); if (d < 0.6) f.mouth = lerp(f.mouth, 0.3 + 0.3 * Math.sin(this.t * 5 + f.id), damp(4, dt)); break }
      case 'rest': dx = fx; dz = fz; break
      default: if (toGoal() < 0.7) this.pickGoal(f)
    }

    // meander: slow noise keeps paths from ever being straight
    if (f.mood !== 'food' && f.mood !== 'flee') {
      const a = Math.atan2(dz, dx) + (noise3(f.id * 13.7, this.t * 0.22, 4) - 0.5) * 2.3, l = Math.hypot(dx, dz)
      dx = Math.cos(a) * l; dz = Math.sin(a) * l
    }
    // personal space
    for (let j = 0; j < this.count; j++) {
      const o = this.fish[j]
      if (o === f) continue
      const x = f.x - o.x, z = f.z - o.z, y = (f.y - o.y) * 2.2, d = Math.hypot(x, y, z), R = (L + o.size) * (f.mood === 'food' ? 0.31 : 0.42)
      if (d < R && d > 1e-3) {
        const k = 1 - d / R, w = f.mood === 'food' ? 1.5 : 2
        dx += (x / d) * k * w; dz += (z / d) * k * w
        f.vy += Math.sign(f.y - o.y || f.id - o.id) * k * dt * 0.6 // pass above / below one another
        f.x += (x / d) * k * dt * 0.45; f.z += (z / d) * k * dt * 0.45
      }
    }
    // look ahead for bank, shallows and boulders
    const look = 0.55 + f.speed * 1.1, ax = f.x + fx * look, az = f.z + fz * look
    const margin = f.mood === 'food' ? 0.35 : 0.8
    const wall = smoothstep(-margin - 0.55, -margin + 0.35, bankDistance(ax, az))
    if (wall > 0) {
      const l = Math.hypot(f.x, f.z) + 1e-4, ix = -f.x / l, iz = -f.z / l
      const side = Math.sign(fx * -iz + fz * ix) || 1
      dx += (ix * 1.5 - iz * side * 0.9) * wall * 1.8; dz += (iz * 1.5 + ix * side * 0.9) * wall * 1.8
      want *= 1 - wall * 0.35; agility = Math.max(agility, 1 + wall)
    }
    for (const o of OBSTACLES) {
      const x = f.x - o.x, z = f.z - o.z, d = Math.hypot(x, z), R = o.r + 0.75
      if (d < R) { const k = 1 - d / R; const s = Math.sign(fx * -z + fz * x) || 1; dx += (x / d - (z / d) * s) * k * 3; dz += (z / d + (x / d) * s) * k * 3; if (d < o.r + 0.2) { f.x += (x / d) * dt * 0.6; f.z += (z / d) * dt * 0.6 } }
    }

    // steering: yaw rate is itself smoothed, so turns ease in and out
    const diff = Math.hypot(dx, dz) > 1e-3 ? wrapAngle(Math.atan2(dz, dx) - f.yaw) : 0
    const maxTurn = (0.75 + f.speed * 0.9) * agility
    f.yawRate = lerp(f.yawRate, clamp(diff * 1.7 * agility, -maxTurn, maxTurn), damp(3.2 * Math.sqrt(agility), dt))
    f.yaw = wrapAngle(f.yaw + f.yawRate * dt)

    // burst-and-coast swimming
    const burst = 0.72 + 0.56 * smoothstep(0.35, 0.7, noise3(f.id * 5.3, this.t * 0.45, 9))
    const target = f.mood === 'food' || f.mood === 'flee' ? want : want * burst
    const accel = target - f.speed
    f.speed += accel * damp(accel > 0 ? 2.6 : 1.1, dt)

    // depth
    const floor = groundHeight(f.x, f.z) + 0.17 * L, top = f.mood === 'food' ? -0.055 : SURFACE
    if (f.mood === 'explore') f.gy = floor + 0.08
    const gy = clamp(f.gy, Math.min(floor, top), top)
    f.vy = lerp(f.vy, clamp((gy - f.y) * 1.3, -0.5, 0.5), damp(2.4, dt))
    f.x += Math.cos(f.yaw) * f.speed * dt; f.z += Math.sin(f.yaw) * f.speed * dt
    f.y += f.vy * dt
    if (f.y < floor) f.y = lerp(f.y, floor, damp(6, dt))
    if (f.y > top) f.y = lerp(f.y, top, damp(5, dt))
    const over = bankDistance(f.x, f.z) + 0.32 + 0.1 * L
    if (over > 0) { const l = Math.hypot(f.x, f.z), k = over * damp(6, dt); f.x -= (f.x / l) * k; f.z -= (f.z / l) * k }

    // body language
    const nose = f.mood === 'food' && f.speed < 0.5 ? 0.3 : 0
    f.pitch = lerp(f.pitch, clamp(Math.atan2(f.vy, Math.max(f.speed, 0.25)) + nose, -0.55, 0.6) + (f.mood === 'explore' ? -0.16 : 0), damp(3, dt))
    f.roll = lerp(f.roll, clamp(f.yawRate * 0.16, -0.3, 0.3), damp(3, dt))
    f.bend = lerp(f.bend, clamp(f.yawRate * 0.62, -1.1, 1.1), damp(5, dt))
    const effort = clamp(accel * 1.6, 0, 1)
    f.amp = lerp(f.amp, 0.035 + 0.05 * smoothstep(0.05, 0.9, f.speed) + 0.06 * effort, damp(4, dt))
    f.phase += dt * (1.6 + (f.speed / L) * 9.5 + effort * 5)
    f.flap = lerp(f.flap, f.speed > 0.7 ? 0.95 : f.speed > 0.35 ? 0.5 : 0.1, damp(2, dt)) // fins fold back at speed
    if (f.mood !== 'food' && f.mood !== 'curious') f.mouth = lerp(f.mouth, 0.10 + 0.10 * Math.sin(this.t * 2.2 + f.id), damp(3, dt))
    // wake when cruising just below the surface
    if (f.y > -0.24 && f.speed > 0.25 && Math.random() < dt * 9 * f.speed) water.drop(f.x - fx * L * 0.3, f.z - fz * L * 0.3, 0.16, 0.012)
  }

  private updateJump(f: Koi, dt: number) {
    const prev = f.y
    f.timer += dt
    if (f.vy <= 0 && f.timer < 0.05) { f.vy = 0.1; f.speed = Math.max(f.speed, 0.8) }
    if (f.y < -0.02 && f.vy >= 0) { f.speed = lerp(f.speed, 1.9, damp(4, dt)); f.vy = Math.min(f.vy + dt * 6.5, 3.5) } else f.vy -= 9.8 * dt * (f.y > -0.1 ? 1 : 0.25)
    if (f.y < -0.1 && f.vy < 0) { f.vy = lerp(f.vy, 0, damp(4, dt)); f.speed = lerp(f.speed, 0.6, damp(2, dt)) }
    f.y += f.vy * dt; f.x += Math.cos(f.yaw) * f.speed * dt; f.z += Math.sin(f.yaw) * f.speed * dt
    f.pitch = lerp(f.pitch, clamp(Math.atan2(f.vy, f.speed), -1.1, 1.1), damp(9, dt))
    f.phase += dt * 16; f.amp = lerp(f.amp, 0.12, damp(5, dt)); f.bend = lerp(f.bend, 0, damp(4, dt)); f.yawRate = lerp(f.yawRate, 0, damp(4, dt)); f.roll = lerp(f.roll, 0.35, dt * 2)
    if ((prev < 0 && f.y >= 0) || (prev > 0 && f.y <= 0)) {
      for (let k = 0; k < 7; k++) water.drop(f.x + (Math.random() - 0.5) * 0.5, f.z + (Math.random() - 0.5) * 0.5, 0.22 + Math.random() * 0.15, prev > 0 ? -0.10 : 0.05)
      this.onSplash(f.x, f.z, prev > 0 ? 1 : 0.5)
    }
    if (f.y < -0.35 && f.vy < 0 && f.timer > 0.5) { f.mood = 'cruise'; f.timer = 5; f.gy = -0.6; f.wantSpeed = 0.35; this.pickGoal(f) }
  }
  onSplash: (x: number, z: number, s: number) => void = () => {}
}

export const ai = new FishAI()
export const varietyOf = (f: Koi) => VARIETIES[f.variety]

/** Nearest fish hit by a ray (capsule test along the spine). */
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3()
export function pickFish(ray: THREE.Ray): Koi | null {
  let hit: Koi | null = null, near = 1e9
  for (let i = 0; i < ai.count; i++) {
    const f = ai.fish[i], h = f.size * 0.42, cp = Math.cos(f.pitch)
    _a.set(f.x + Math.cos(f.yaw) * cp * h, f.y + Math.sin(f.pitch) * h, f.z + Math.sin(f.yaw) * cp * h)
    _b.set(2 * f.x - _a.x, 2 * f.y - _a.y, 2 * f.z - _a.z)
    if (ray.distanceSqToSegment(_a, _b, _p, _q) < (0.13 * f.size + 0.03) ** 2) {
      const d = _p.distanceTo(ray.origin)
      if (d < near) { near = d; hit = f }
    }
  }
  return hit
}
