import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { atmos, clock, refs, U } from '../../engine/shared'
import { lampState } from '../../engine/daylight'
import { updatePaper } from '../../engine/materials'
import { useDayNight } from '../../hooks/useDayNight'
import { useWeather } from '../../hooks/useWeather'
import { QUALITY, usePond } from '../../store/pondStore'
import { groundHeight } from '../../utils/pondShape'
import { LANTERNS, PAVILION } from './Garden'

/** Sun / moon with a fitted shadow frustum, sky fill, and lantern light. */
export function Lighting() {
  useDayNight()
  useWeather()
  const scene = useThree((s) => s.scene)
  const quality = usePond((s) => s.quality), shadows = usePond((s) => s.shadows)
  const o = useMemo(() => {
    const sun = new THREE.DirectionalLight(0xffffff, 3), c = sun.shadow.camera
    c.left = -13; c.right = 13; c.top = 11; c.bottom = -11; c.near = 18.5 /* skips the outer woodland, so low sun still reaches the pond */; c.far = 62
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3
    const sky = new THREE.HemisphereLight(0xffffff, 0x223311, 1)
    const lamps = [...LANTERNS.map(([x, z, s]) => { const l = new THREE.PointLight('#ff9b4a', 1, 9, 1.7); l.position.set(x, groundHeight(x, z) + 1.12 * s, z); return l }),
      (() => { const l = new THREE.PointLight('#ffa257', 1, 9, 1.7); l.position.set(PAVILION.x, groundHeight(PAVILION.x, PAVILION.z) + 2.1, PAVILION.z); return l })()]
    return { sun, sky, lamps }
  }, [])
  useEffect(() => {
    const all = [o.sun, o.sun.target, o.sky, ...o.lamps]
    scene.add(...all)
    return () => { scene.remove(...all); o.sun.dispose() }
  }, [scene, o])
  useEffect(() => {
    o.sun.castShadow = shadows
    const n = QUALITY[quality].shadow
    o.sun.shadow.mapSize.set(n, n); o.sun.shadow.map?.dispose(); o.sun.shadow.map = null; refs.shadowDirty = true
  }, [o, shadows, quality])
  useFrame(() => {
    if (clock.skip) return
    o.sun.position.copy(U.uSunDir.value).multiplyScalar(32); o.sun.target.position.set(0, 0, 0)
    const i = Math.max(atmos.sunIntensity, 0.0001)
    o.sun.color.copy(U.uSunCol.value).multiplyScalar(1 / i); o.sun.intensity = i
    o.sky.color.copy(U.uAmbCol.value); o.sky.groundColor.copy(U.uAmbCol.value).multiply(_g); o.sky.intensity = 1.15
    o.lamps.forEach((l, k) => { l.intensity = atmos.lantern * (k === 2 ? 5 : 8.5) * lampState.flicker })
    updatePaper()
  }, -7)
  return null
}
const _g = new THREE.Color(0.34, 0.36, 0.22)
