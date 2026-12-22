import { useEffect, useState } from 'react'
import { ai, MOOD_TH, type Koi, type Mood } from '../components/pond/FishAI'

export interface PondCensus { total: number; moods: { mood: Mood; label: string; n: number }[]; avgSpeed: number; eaten: number }

/** Low-frequency view of one fish for the UI (the simulation itself runs outside React). */
export function useFish(id: number | null) {
  const [, tick] = useState(0)
  useEffect(() => { if (id === null) return; const t = setInterval(() => tick((n) => n + 1), 200); return () => clearInterval(t) }, [id])
  return id === null ? null : (ai.fish.find((f) => f.id === id) as Koi)
}
export function useCensus(active: boolean): PondCensus {
  const [, tick] = useState(0)
  useEffect(() => { if (!active) return; const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t) }, [active])
  const live = ai.fish.slice(0, ai.count), m = new Map<Mood, number>()
  live.forEach((f) => m.set(f.mood, (m.get(f.mood) ?? 0) + 1))
  return {
    total: live.length, avgSpeed: live.reduce((a, f) => a + f.speed, 0) / Math.max(1, live.length), eaten: live.reduce((a, f) => a + f.eaten, 0),
    moods: [...m].sort((a, b) => b[1] - a[1]).map(([mood, n]) => ({ mood, label: MOOD_TH[mood], n })),
  }
}
