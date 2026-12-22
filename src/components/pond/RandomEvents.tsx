import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { atmos, clock } from '../../engine/shared'
import { usePond } from '../../store/pondStore'
import { ai } from './FishAI'
import { bubbleBurst } from './Particles'
import { water } from '../../engine/waterSim'
import { merge, tint, trs } from '../../utils/geometry'

type EventId = 'jump' | 'gust' | 'dragonfly' | 'bubbles' | 'star' | 'gather'
/** Small things that happen now and then. `trigger` lets the UI (and tests) start one. */
export const events = { trigger(_: EventId) {} }

export function RandomEvents() {
  const next = useRef(16)
  const fly = useMemo(() => {
    const body = new THREE.Mesh(merge([
      tint(new THREE.CapsuleGeometry(0.008, 0.10, 4, 8), '#2c7f86').applyMatrix4(trs(-0.055, 0, 0, 0, 0, Math.PI / 2)), tint(new THREE.SphereGeometry(0.018, 10, 8), '#1d4f58').applyMatrix4(trs(0.012, 0.003, 0, 0, 0, 0, 1.4, 1, 1)), tint(new THREE.SphereGeometry(0.014, 10, 8), '#7a2d18').applyMatrix4(trs(0.040, 0.002, 0)),
    ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.2 }))
    const wing = new THREE.PlaneGeometry(0.030, 0.11, 1, 4).rotateX(-Math.PI / 2).translate(0, 0, 0.06), wm = new THREE.MeshStandardMaterial({ color: '#dfeaf0', roughness: 0.15, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })
    const g = new THREE.Group(), wings: THREE.Object3D[] = []
    for (const x of [0.012, -0.022]) for (const s of [0, Math.PI]) { const p = new THREE.Group(); p.position.set(x, 0.012, 0); p.rotation.y = s; p.add(new THREE.Mesh(wing, wm)); g.add(p); wings.push(p) }
    body.castShadow = true; g.add(body); g.visible = false; g.scale.setScalar(1.5)
    return { g, wings, t: -1, a: new THREE.Vector3(), wing, wm, body }
  }, [])
  useEffect(() => {
    const say = usePond.getState().say
    events.trigger = (id) => {
      if (id === 'jump') { const f = ai.jump(); if (f) say(`${f.name} กระโดดขึ้นเหนือน้ำ`) }
      if (id === 'gust') { atmos.gust = 0.85; say('ลมพัดผ่านสวน ใบเมเปิลร่วงลงน้ำ') }
      if (id === 'dragonfly') { fly.t = 0; say('แมลงปอบินมาเยือนกอบัว') }
      if (id === 'bubbles') { bubbleBurst.t = 7; say('ฟองอากาศลอยขึ้นจากก้นบ่อ') }
      if (id === 'star') { atmos.shoot = 1; say('ดาวตกพาดผ่านท้องฟ้า') }
      if (id === 'gather') { const f = ai.fish[Math.floor(Math.random() * ai.count)]; let n = 0; for (const k of ai.fish.slice(0, ai.count)) if (k !== f && k.mood !== 'food' && k.mood !== 'jump' && n < 6) { k.mood = 'school'; k.leader = f.id - 1; k.timer = 16; n++ } f.mood = 'circle'; f.timer = 18; f.leader = -1; f.wantSpeed = 0.45; say(`ฝูงปลาว่ายตาม${f.name}`) }
    }
    return () => { events.trigger = () => {}; fly.wing.dispose(); fly.wm.dispose(); fly.body.geometry.dispose(); (fly.body.material as THREE.Material).dispose() }
  }, [fly])

  useFrame(() => {
    if (clock.skip) return
    const s = usePond.getState()
    if (s.started) next.current -= clock.dt
    if (next.current <= 0) {
      next.current = 22 + Math.random() * 34
      const pool: EventId[] = ['jump', 'jump', 'gust', 'bubbles', 'gather']
      if (atmos.night < 0.3 && atmos.rain < 0.1) pool.push('dragonfly', 'dragonfly')
      if (atmos.stars > 0.5) pool.push('star', 'star')
      if (!s.photo) events.trigger(pool[Math.floor(Math.random() * pool.length)])
    }
    if (fly.t >= 0) {
      fly.t += clock.dt
      const t = fly.t, g = fly.g, out = Math.max(0, t - 17), inn = Math.max(0, 1 - t / 3)
      const x = 2.3 + Math.sin(t * 0.55) * 1.3 + Math.sin(t * 1.7) * 0.25 + (out + inn * 2) * 1.6, z = 2.4 + Math.cos(t * 0.43) * 0.9 + inn * 3, y = 0.42 + 0.18 * Math.sin(t * 1.1) + 0.05 * Math.sin(t * 5) + (out + inn) * 0.9
      fly.a.set(x, y, z).sub(g.position)
      if (fly.a.lengthSq() > 1e-7) g.rotation.y = Math.atan2(-fly.a.z, fly.a.x)
      g.position.set(x, y, z); g.visible = t < 21
      fly.wings.forEach((w, i) => { w.rotation.x = Math.sin(clock.t * 70 + i) * 0.55 })
      if (y < 0.27 && Math.random() < clock.dt * 2) water.drop(x, z, 0.1, 0.02)
      if (t > 21) { fly.t = -1; g.visible = false }
    }
  })
  return <primitive object={fly.g} />
}
