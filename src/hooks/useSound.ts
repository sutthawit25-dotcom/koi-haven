import { useEffect } from 'react'
import { audio } from '../engine/audio'
import { usePond } from '../store/pondStore'

/** Mirrors the sound settings into the audio engine. Never starts anything by itself. */
export function useSound() {
  const { sound, volume, channels } = usePond()
  useEffect(() => { void audio.setOn(sound).catch(() => { usePond.getState().set({ sound: false }); usePond.getState().say('เบราว์เซอร์นี้เปิดเสียงไม่ได้') }) }, [sound])
  useEffect(() => audio.setVolume(volume), [volume])
  useEffect(() => audio.setChannels(channels), [channels])
  useEffect(() => () => { void audio.setOn(false) }, [])
}
