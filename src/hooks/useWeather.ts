import { useFrame } from '@react-three/fiber'
import { updateAtmosphere } from '../engine/daylight'
import { clock } from '../engine/shared'
import { usePond } from '../store/pondStore'

/** Blends sky, light, fog, rain and wind toward the chosen weather. */
export function useWeather() {
  useFrame(() => {
    if (clock.skip) return
    const s = usePond.getState()
    updateAtmosphere(clock.raw, s.weather, s.wind, s.brightness, clock.t)
  }, -8)
}
