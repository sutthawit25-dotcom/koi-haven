import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { audio } from '../../engine/audio'
import { clock } from '../../engine/shared'
import { water } from '../../engine/waterSim'
import { bankDistance, pointOnBank } from '../../utils/pondShape'
import { usePond } from '../../store/pondStore'
import { ai, pickFish } from './FishAI'
import { hover } from './KoiFish'
import { rig } from './CameraRig'

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

/** Throw a handful of food. Used by water clicks and by the Feed button. */
export function feedAt(x: number, z: number, n = 9) {
  ai.addFood(x, z, n)
  water.drop(x, z, 0.35, -0.05)
  audio.plop(0.35)
}
export function feedAnywhere() {
  const [x, z] = pointOnBank(Math.random() * 1.7 + 0.7, -2.1 - Math.random() * 1.3)
  feedAt(x, z, 14)
}

/**
 * tap water  -> food (or a touch that curious fish come to inspect)
 * hold still -> disturb the surface; drag while holding to stroke it
 * tap a fish -> open its card
 */
export function Interaction() {
  const { gl, camera } = useThree()
  useEffect(() => {
    const el = gl.domElement
    const s = { down: false, x: 0, y: 0, t: 0, moved: false, holding: false, id: -1, touches: 0, last: 0, inside: false }
    let holdTimer = 0
    state = s
    const aim = (x: number, y: number) => {
      const r = el.getBoundingClientRect()
      ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera)
    }
    const surface = () => (camera.position.y > 0 && ray.ray.intersectPlane(plane, hit) && bankDistance(hit.x, hit.z) < -0.05 ? hit : null)
    poke = () => {
      aim(s.x, s.y)
      const w = surface()
      if (!w) return
      water.drop(w.x, w.z, 0.30, 0.05 * Math.sin(clock.t * 9)); water.drop(w.x + (Math.random() - 0.5) * 0.3, w.z + (Math.random() - 0.5) * 0.3, 0.14, -0.03)
      if (clock.t - s.last > 0.45) { s.last = clock.t; ai.disturb(w.x, w.z, 1, false); audio.plop(0.22) }
    }
    look = () => {
      if (s.down || !s.inside || usePond.getState().cam === 'cinematic') { hover.id = null; return }
      aim(s.x, s.y)
      const f = pickFish(ray.ray); hover.id = f ? f.id : null
      el.style.cursor = f ? 'pointer' : surface() ? 'crosshair' : 'grab'
    }
    const release = () => { clearTimeout(holdTimer); if (s.holding && rig.controls) rig.controls.enabled = usePond.getState().cam !== 'cinematic'; s.down = s.holding = false }
    const down = (e: PointerEvent) => {
      s.touches++
      const st = usePond.getState()
      if (st.panel) st.set({ panel: null })
      if (st.cam === 'cinematic' || s.touches > 1 || e.button !== 0) { release(); s.moved = true; return }
      Object.assign(s, { down: true, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false, holding: false, id: e.pointerId, last: -1 }); ox = e.clientX; oy = e.clientY
      aim(s.x, s.y)
      if (surface()) holdTimer = window.setTimeout(() => { if (s.down && !s.moved) { s.holding = true; if (rig.controls) rig.controls.enabled = false } }, 320)
    }
    let ox = 0, oy = 0
    const move = (e: PointerEvent) => {
      s.inside = e.target === el
      if (s.down && e.pointerId !== s.id) return
      s.x = e.clientX; s.y = e.clientY
      if (s.down && !s.holding && Math.hypot(e.clientX - ox, e.clientY - oy) > 7) { s.moved = true; clearTimeout(holdTimer) }
    }
    const up = (e: PointerEvent) => {
      s.touches = Math.max(0, s.touches - 1)
      if (e.pointerId !== s.id) return
      const tap = s.down && !s.moved && !s.holding
      release(); s.id = -1
      if (!tap || e.type === 'pointercancel') return
      aim(e.clientX, e.clientY)
      const st = usePond.getState(), f = pickFish(ray.ray)
      if (f) { st.set({ selected: f.id }); return }
      const w = surface()
      if (!w) { if (st.selected) st.set({ selected: null, cam: st.cam === 'follow' ? 'orbit' : st.cam }); return }
      if (st.tap === 'feed') feedAt(w.x, w.z)
      else { water.drop(w.x, w.z, 0.34, -0.09); audio.plop(0.5); ai.disturb(w.x, w.z, 0, true) }
    }
    const leave = () => { s.inside = false }
    el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); el.addEventListener('pointerleave', leave)
    return () => { clearTimeout(holdTimer); el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); el.removeEventListener('pointerleave', leave) }
  }, [gl, camera])
  useFrame(() => { if (clock.skip) return; look(); if (state?.holding) poke() }, -3)
  return null
}
let state: { holding: boolean } | null = null
let poke = () => {}, look = () => {}
