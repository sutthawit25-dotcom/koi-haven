import { useFrame } from '@react-three/fiber'
import { isTravelling, nearestMode, syncMode, updateClock } from '../engine/daylight'
import { atmos, clock } from '../engine/shared'
import { usePond } from '../store/pondStore'

/** Moves the scene clock; with auto time on, the highlighted mode follows the sky. */
export function useDayNight() {
  useFrame(() => {
    if (clock.skip) return
    const s = usePond.getState()
    updateClock(clock.raw, clock.dt, s.timeMode, s.autoTime)
    if (s.autoTime && !isTravelling()) {
      const m = nearestMode(atmos.hour)
      if (m !== s.timeMode) { syncMode(m); s.set({ timeMode: m }) }
    }
  }, -9)
}
