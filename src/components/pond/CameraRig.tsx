import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CameraControls } from '@react-three/drei'
import * as THREE from 'three'
import { clock, refs } from '../../engine/shared'
import { bankDistance, clampToPond, groundHeight } from '../../utils/pondShape'
import { damp, lerp, smoothstep } from '../../utils/math'
import { usePond, type CamMode } from '../../store/pondStore'
import { ai } from './FishAI'

export type ViewId = 'home' | 'top' | 'eye' | 'bridge' | 'fall'
/** Narrow screens step back so the whole pond stays in frame. */
const fit = () => { const c = refs.canvas; const a = c ? c.clientWidth / Math.max(1, c.clientHeight) : 1.6; return a < 1.25 ? lerp(1.62, 1, smoothstep(0.45, 1.25, a)) : 1 }
const VIEWS: Record<ViewId, () => number[]> = {
  // portrait screens look down more steeply, so the pond fills the tall frame
  home: () => { const p = (fit() - 1) / 0.62; return [lerp(-1.2, -0.7, p), lerp(4.3, 11.8, p), lerp(9.6, 10.6, p), -0.1, lerp(-0.35, 0, p), lerp(0.1, 0.5, p)] },
  top: () => [0.01, 13.2 * fit(), 0.6, 0, 0, 0],
  eye: () => { const k = fit(); return [-3.6, 1.25, 7.0 * Math.min(k, 1.2), 0.4, 0.15, -0.6] },
  bridge: () => [4.7, 2.75, 0.55, -1.7, -0.3, -0.7],
  fall: () => [0.6, 1.25, 0.9, -1.6, 0.45, -5.0],
}
export const rig = { controls: null as CameraControls | null, view(_: ViewId, _smooth = true) {}, zoom(_: number) {} }

interface Shot { a: number[]; b: number[]; s: number }
// camera xyz, target xyz at start and end of each slow move
const SHOTS: Shot[] = [
  { a: [-7.4, 2.4, 6.8, -0.5, -0.1, -0.5], b: [-1.5, 3.0, 8.6, 0.3, -0.2, -0.6], s: 17 },
  { a: [2.7, 0.62, 2.7, -1.4, 0.15, -3.2], b: [0.8, 0.85, 0.4, -1.7, 0.55, -5.2], s: 14 },
  { a: [-2.4, 3.6, 1.8, -0.3, -0.6, -0.2], b: [1.9, 3.3, 1.4, 0.7, -0.6, -0.3], s: 15 },
  { a: [-1.6, -0.75, 2.0, 1.6, -0.55, -0.9], b: [0.2, -0.62, 1.2, 3.2, -0.42, -0.3], s: 15 },
  { a: [8.3, 2.2, 3.9, 2.5, 0.4, -0.6], b: [6.6, 2.9, 5.6, 0.4, 0.0, -0.8], s: 14 },
  { a: [0.4, 9.5, 2.2, 0, 0, 0.2], b: [-0.7, 6.6, 3.0, -0.4, 0, 0], s: 15 },
]
const cine = { i: 0, t: 0 }
const T = new THREE.Vector3(), Q = new THREE.Vector3()

export function CameraRig() {
  const ref = useRef<CameraControls>(null)
  const { camera, gl } = useThree()
  const mode = usePond((s) => s.cam)
  const prev = useRef<CamMode>('orbit')

  useEffect(() => {
    const c = ref.current!
    rig.controls = c; refs.camera = camera as THREE.PerspectiveCamera; refs.canvas = gl.domElement
    c.smoothTime = 0.9; c.draggingSmoothTime = 0.16
    rig.view = (id, smooth = true) => { const v = VIEWS[id](); if (usePond.getState().cam !== 'orbit') usePond.getState().set({ cam: 'orbit' }); requestAnimationFrame(() => void c.setLookAt(v[0], v[1], v[2], v[3], v[4], v[5], smooth)) }
    rig.zoom = (k) => { if (usePond.getState().cam === 'cinematic') return; void c.dollyTo(THREE.MathUtils.clamp(c.distance * k, c.minDistance, c.maxDistance), true) }
    const v = VIEWS.home()
    void c.setLookAt(v[0] + 4.2, v[1] + 3.2, v[2] + 1.2, v[3], v[4], v[5], false)
    return () => { rig.controls = null }
  }, [camera, gl])

  // opening move once the visitor enters
  const started = usePond((s) => s.started)
  useEffect(() => { if (!started || !ref.current) return; ref.current.smoothTime = 1.9; rig.view('home'); const t = setTimeout(() => { if (ref.current) ref.current.smoothTime = 0.9 }, 6500); return () => clearTimeout(t) }, [started])

  useEffect(() => {
    const c = ref.current!, was = prev.current
    prev.current = mode
    const under = mode === 'underwater'
    c.minDistance = under ? 0.6 : mode === 'follow' ? 1.6 : 2.2; c.maxDistance = under ? 3.2 : 17
    c.minPolarAngle = under ? 0.9 : 0.02; c.maxPolarAngle = under ? 2.1 : 1.53
    c.enabled = mode !== 'cinematic'
    if (under) void c.setLookAt(-1.5, -0.78, 2.35, 0.1, -0.62, 0.2, false)
    else if (mode === 'cinematic') { cine.i = Math.floor(Math.random() * SHOTS.length); cine.t = 0 }
    else if (mode === 'follow') void c.dollyTo(3.1, true)
    else if (was === 'underwater' || was === 'cinematic') { const v = VIEWS.home(); void c.setLookAt(v[0], v[1], v[2], v[3], v[4], v[5], false); refs.fade = 1 }
    if (under) refs.fade = 1
  }, [mode])

  useFrame(() => {
    if (clock.skip) return
    const c = ref.current, dt = clock.raw
    if (!c) return
    if (mode === 'cinematic') {
      const s = SHOTS[cine.i]
      cine.t += dt
      const k = cine.t / s.s, e = smoothstep(-0.25, 1.25, k), l = (i: number) => lerp(s.a[i], s.b[i], e)
      camera.position.set(l(0), l(1) + Math.sin(clock.t * 0.4) * 0.02, l(2)); T.set(l(3), l(4), l(5)); camera.lookAt(T)
      refs.fade = Math.max(1 - cine.t / 1.1, (cine.t - s.s + 1.1) / 1.1, 0)
      if (cine.t >= s.s) { cine.i = (cine.i + 1 + Math.floor(Math.random() * (SHOTS.length - 1))) % SHOTS.length; cine.t = 0 }
      return
    }
    refs.fade = Math.max(0, refs.fade - dt * 1.3)
    if (mode === 'auto') c.azimuthAngle += dt * 0.045
    if (mode === 'follow') {
      const f = ai.fish.find((x) => x.id === usePond.getState().selected)
      if (!f || f.id > ai.count) usePond.getState().set({ cam: 'orbit' })
      else { c.getTarget(Q); const k = damp(3.2, dt); void c.moveTo(lerp(Q.x, f.x, k), lerp(Q.y, Math.min(f.y, 0), k), lerp(Q.z, f.z, k), false) }
    }
    // keep the camera in water, or out of the ground
    const p = camera.position
    if (mode === 'underwater') {
      ;[p.x, p.z] = clampToPond(p.x, p.z, 0.75)
      p.y = THREE.MathUtils.clamp(p.y, groundHeight(p.x, p.z) + 0.28, -0.14)
    } else {
      const g = bankDistance(p.x, p.z) < 0 ? 0 : groundHeight(p.x, p.z)
      if (p.y < g + 0.35) p.y = g + 0.35
      // the pivot may wander over the pond but not leave it
      c.getTarget(Q)
      if (bankDistance(Q.x, Q.z) > 2.2) { const [x, z] = clampToPond(Q.x, Q.z, -2.1); void c.moveTo(x, Q.y, z, false) }
      if (Q.y < -1 || Q.y > 2.2) void c.moveTo(Q.x, THREE.MathUtils.clamp(Q.y, -1, 2.2), Q.z, false)
    }
  }, 0)
  return <CameraControls ref={ref} makeDefault />
}
