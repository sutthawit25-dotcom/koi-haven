import * as THREE from 'three'

/** Render layers. */
export const L_MAIN = 0        // opaque world
export const L_BLEND = 1       // water + transparent things, drawn over the opaque pass
export const L_UNDER = 2       // things that live under water, skipped by the mirror pass

/** Frame clock, filled once per frame by <Ticker/>. `dt` includes slow motion; `raw` does not. */
export const clock = { t: 0, dt: 0, raw: 0, skip: false, fps: 60, frame: 0 }

/** Uniform objects shared by every material. Mutate `.value`, never replace the object. */
export const U = {
  uTime: { value: 0 },
  uWind: { value: 0.4 },
  uWaveAmp: { value: 0.5 },
  uSim: { value: null as THREE.Texture | null },
  uSimTexel: { value: 1 / 256 },
  uWave: { value: null as THREE.Texture | null },
  uCaustics: { value: null as THREE.Texture | null },
  uCausticAmt: { value: 1 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
  uSunCol: { value: new THREE.Color(1, 1, 1) },   // colour * intensity
  uAmbCol: { value: new THREE.Color(0.5, 0.6, 0.7) },
  uScatter: { value: new THREE.Color(0.02, 0.09, 0.08) },
  uWet: { value: 0 },
  uRain: { value: 0 },
}

/** Atmosphere values for this frame (time of day x weather), written by the lighting system. */
export const atmos = {
  hour: 9, night: 0, lantern: 0, cloud: 0.2, rain: 0, mist: 0.1, wind: 0.4, gust: 0, exposure: 1,
  zenith: new THREE.Color(), horizon: new THREE.Color(), fog: new THREE.Color(), fogDensity: 0.02,
  sunIntensity: 3, stars: 0, moon: 0, shoot: 0,
}

/** Handles used across systems. */
export const refs = {
  camera: null as THREE.PerspectiveCamera | null,
  canvas: null as HTMLCanvasElement | null,
  underwater: false,
  fade: 0,                     // 0..1 black fade used by cinematic cuts
  capture: null as null | ((b: Blob | null) => void),
  /** Test hook (#debug): frames are stepped by hand on a virtual clock. */
  manual: typeof location !== 'undefined' && location.hash === '#debug',
  draw: true,
  /** set when the shadow map was dropped and must be redrawn on the very next frame */
  shadowDirty: false,
  now: () => performance.now() / 1000,
}
