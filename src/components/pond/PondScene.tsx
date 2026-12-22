import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { atmos, clock, refs, U } from '../../engine/shared'
import { Pipeline } from '../../engine/pipeline'
import { bakeAll, tex } from '../../engine/bakeTextures'
import { disposeMaterials } from '../../engine/materials'
import { QUALITY, usePond, type Quality } from '../../store/pondStore'
import { audio } from '../../engine/audio'
import { bankDistance } from '../../utils/pondShape'
import { PondBase } from './PondBase'
import { WaterSurface } from './WaterSurface'
import { ai } from './FishAI'
import { KoiFish } from './KoiFish'
import { Food } from './Food'
import { Waterfall } from './Waterfall'
import { Rocks } from './Rocks'
import { Garden } from './Garden'
import { Trees } from './Trees'
import { Plants } from './Plants'
import { Environment } from './Environment'
import { Lighting } from './Lighting'
import { Particles } from './Particles'
import { CameraRig, rig } from './CameraRig'
import { Interaction } from './Interaction'
import { events, RandomEvents } from './RandomEvents'

/** Runs first each frame: delta time, slow motion, frame cap, automatic quality. */
function Ticker() {
  const s = useRef({ last: 0, acc: 0, frames: 0, bad: 0, since: 0 })
  useFrame(() => {
    const now = refs.now(), st = usePond.getState(), r = s.current
    if (!r.last) { r.last = now; r.since = now }
    const el = now - r.last
    clock.skip = st.fpsCap > 0 && el < 1 / st.fpsCap - 0.004
    if (clock.skip) return
    r.last = now
    clock.raw = Math.min(el, 0.1)
    clock.dt = clock.raw * st.speed * (st.slow ? 0.25 : 1)
    clock.t += clock.dt; clock.frame++
    U.uTime.value = clock.t
    r.frames++
    if (now - r.since > 3) {
      clock.fps = r.frames / (now - r.since); r.frames = 0; r.since = now
      const floor = st.fpsCap === 30 ? 20 : 27
      r.bad = st.started && st.autoQuality && document.visibilityState === 'visible' && clock.fps < floor ? r.bad + 1 : 0
      if (r.bad >= 2) {
        r.bad = 0
        const order: Quality[] = ['low', 'medium', 'high', 'ultra'], i = order.indexOf(st.quality)
        if (i > 0) { st.set({ quality: order[i - 1] }); st.say('ลดคุณภาพกราฟิกลงหนึ่งระดับ เพื่อให้ภาพลื่นขึ้น') }
      }
    }
  }, -10)
  return null
}

function Renderer({ go }: { go: boolean }) {
  const { gl, scene, camera } = useThree()
  const quality = usePond((s) => s.quality)
  const pipe = useRef<Pipeline | null>(null), n = useRef(0)
  useEffect(() => { const q = QUALITY[quality]; const p = new Pipeline(gl, q.msaa, q.reflect, q.shafts); pipe.current = p; return () => { pipe.current = null; p.dispose() } }, [gl, quality])
  useFrame(() => {
    if (!go || clock.skip || !refs.draw || !pipe.current) return
    const s = usePond.getState()
    pipe.current.render(scene, camera as THREE.PerspectiveCamera, { reflect: s.reflections, shadowEvery: QUALITY[s.quality].shadowEvery })
    if (++n.current === 3) s.set({ ready: true, progress: 1 })
  }, 1)
  return null
}

const STAGES = 8
/** Mounts the world piece by piece so the loading bar reports real work. */
function World() {
  const gl = useThree((s) => s.gl)
  const [stage, setStage] = useState(0)
  useEffect(() => {
    if (stage === 0) bakeAll(gl, QUALITY[usePond.getState().quality].bake)
    usePond.getState().set({ progress: Math.min(0.95, (stage + 1) / (STAGES + 1)) })
    if (stage < STAGES) { const t = setTimeout(() => setStage(stage + 1), 40); return () => clearTimeout(t) }
  }, [stage, gl])
  useEffect(() => () => { disposeMaterials(); Object.values(tex).forEach((t) => t.dispose()) }, [])
  const advance = useThree((s) => s.advance)
  useEffect(() => {
    if (!refs.manual) return
    let t = 0
    refs.now = () => t
    ;(window as unknown as Record<string, unknown>).__koi = { usePond, atmos, clock, ai, events, rig, gl, refs, audio, bank: bankDistance, step: (n = 1, dt = 1 / 30, draw = true) => { refs.draw = draw; for (let i = 0; i < n; i++) { t += dt; advance(t) } } }
  }, [advance, gl])
  return (
    <>
      <Ticker />
      <CameraRig />
      {stage > 0 && <><Lighting /><Environment /><PondBase /></>}
      {stage > 1 && <WaterSurface />}
      {stage > 2 && <Rocks />}
      {stage > 3 && <><Garden /><Waterfall /></>}
      {stage > 4 && <Trees />}
      {stage > 5 && <Plants />}
      {stage > 6 && <><KoiFish /><Food /></>}
      {stage > 7 && <><Particles /><Interaction /><RandomEvents /></>}
      <Renderer go={stage >= STAGES} />
    </>
  )
}

export function PondScene({ onLost }: { onLost: () => void }) {
  const quality = usePond((s) => s.quality)
  const dpr = useMemo(() => Math.min(window.devicePixelRatio || 1, 2) * (quality === 'low' ? 0.8 : 1), [quality])
  return (
    <Canvas
      className="scene" frameloop={refs.manual ? 'never' : 'always'} flat linear shadows="percentage" dpr={Math.min(dpr, QUALITY[quality].dpr)}
      camera={{ fov: 42, near: 0.08, far: 140, position: [-6, 8, 13] }}
      gl={{ antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onLost() }) }}
    >
      <World />
    </Canvas>
  )
}
