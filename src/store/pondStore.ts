import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Quality = 'low' | 'medium' | 'high' | 'ultra'
export type TimeMode = 'sunrise' | 'morning' | 'noon' | 'sunset' | 'night' | 'moon'
export type Weather = 'clear' | 'cloudy' | 'drizzle' | 'rain' | 'mist'
export type CamMode = 'orbit' | 'auto' | 'cinematic' | 'underwater' | 'follow'
export type PanelId = 'camera' | 'weather' | 'time' | 'sound' | 'modes' | 'settings' | null
export type Channel = 'fall' | 'stream' | 'birds' | 'wind' | 'rain'

export interface QualitySpec {
  dpr: number; msaa: number; sim: number; caustic: number; grid: number; reflect: number; shadow: number
  shadowEvery: number; foliage: number; skin: number; bake: number; rain: number; shafts: number
}
export const QUALITY: Record<Quality, QualitySpec> = {
  low: { dpr: 0.8, msaa: 0, sim: 192, caustic: 256, grid: 128, reflect: 0.25, shadow: 1024, shadowEvery: 4, foliage: 0.4, skin: 512, bake: 512, rain: 0.35, shafts: 0 },
  medium: { dpr: 1, msaa: 2, sim: 256, caustic: 512, grid: 200, reflect: 0.4, shadow: 1536, shadowEvery: 2, foliage: 0.65, skin: 1024, bake: 1024, rain: 0.6, shafts: 12 },
  high: { dpr: 1.5, msaa: 4, sim: 384, caustic: 768, grid: 300, reflect: 0.5, shadow: 2048, shadowEvery: 1, foliage: 1, skin: 1024, bake: 1024, rain: 1, shafts: 20 },
  ultra: { dpr: 2, msaa: 4, sim: 512, caustic: 1024, grid: 400, reflect: 0.75, shadow: 4096, shadowEvery: 1, foliage: 1, skin: 1024, bake: 1024, rain: 1, shafts: 32 },
}

export interface Settings {
  quality: Quality; autoQuality: boolean; fpsCap: 0 | 30 | 60
  fishCount: number; speed: number; wind: number; brightness: number; waves: number; volume: number
  waterFx: boolean; shadows: boolean; reflections: boolean; particles: boolean
  channels: Record<Channel, boolean>
  timeMode: TimeMode; autoTime: boolean; weather: Weather; tap: 'feed' | 'touch'
}
interface State extends Settings {
  ready: boolean; started: boolean; progress: number; sound: boolean; panel: PanelId; tab: 'pond' | 'graphics'
  cam: CamMode; ambient: boolean; photo: boolean; stats: boolean; slow: boolean
  zenEnd: number | null; selected: number | null; toast: { id: number; text: string } | null
  set: (p: Partial<State>) => void
  reset: () => void
  say: (text: string) => void
}

const guess = (): Quality => {
  if (typeof navigator === 'undefined') return 'high'
  const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 760
  const cores = navigator.hardwareConcurrency || 4
  if (mobile) return cores >= 8 ? 'medium' : 'low'
  return cores >= 8 ? 'high' : 'medium'
}
export const DEFAULTS: Settings = {
  quality: guess(), autoQuality: true, fpsCap: 60,
  fishCount: 16, speed: 1, wind: 0.4, brightness: 1, waves: 0.5, volume: 0.6,
  waterFx: true, shadows: true, reflections: true, particles: true,
  channels: { fall: true, stream: true, birds: true, wind: true, rain: true },
  timeMode: 'morning', autoTime: false, weather: 'clear', tap: 'feed',
}
let toastId = 0

export const usePond = create<State>()(persist((set) => ({
  ...DEFAULTS,
  ready: false, started: false, progress: 0, sound: false, panel: null, tab: 'pond',
  cam: 'orbit', ambient: false, photo: false, stats: false, slow: false,
  zenEnd: null, selected: null, toast: null,
  set: (p) => set(p),
  reset: () => set(DEFAULTS),
  say: (text) => set({ toast: { id: ++toastId, text } }),
}), {
  name: 'koi-haven',
  version: 1,
  // only preferences are remembered, never the current mode
  partialize: (s) => Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, s[k as keyof Settings]])) as unknown as State,
}))

export const pond = () => usePond.getState()
