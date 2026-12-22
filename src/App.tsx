import { Component, useEffect, useState, type ReactNode } from 'react'
import { PondScene } from './components/pond/PondScene'
import { feedAnywhere } from './components/pond/Interaction'
import { ControlPanel } from './components/ui/ControlPanel'
import { FishInfo } from './components/ui/FishInfo'
import { Header } from './components/ui/Header'
import { LoadingScreen, Unsupported } from './components/ui/LoadingScreen'
import { QuietExit, Stats, Toast } from './components/ui/Overlays'
import { PhotoBar } from './components/ui/PhotoBar'
import { SettingsPanel } from './components/ui/SettingsPanel'
import { useSound } from './hooks/useSound'
import { usePond } from './store/pondStore'
import { hasWebGL2 } from './utils/support'

class Boundary extends Component<{ children: ReactNode; onError: () => void }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  componentDidCatch(e: unknown) { console.error('[Koi Haven]', e); this.props.onError() }
  render() { return this.state.bad ? null : this.props.children }
}

function Interface() {
  const { started, ambient, zenEnd, photo, panel, selected, stats, set } = usePond()
  useSound()
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!usePond.getState().started || (e.target as HTMLElement).matches('input,select')) return
      const s = usePond.getState()
      if (e.key === 'Escape') s.set(s.panel ? { panel: null } : { ambient: false, photo: false, zenEnd: null, selected: null, cam: s.cam === 'underwater' ? s.cam : 'orbit' })
      if (e.code === 'KeyF') feedAnywhere()
      if (e.code === 'KeyH') s.set({ ambient: !s.ambient, panel: null })
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [set])
  if (!started) return null
  const quiet = ambient || zenEnd !== null
  return (
    <div className="ui">
      {!quiet && !photo && <div className="chrome"><Header /><ControlPanel />{panel === 'settings' && <SettingsPanel />}{selected && panel !== 'settings' && <FishInfo />}{stats && <Stats />}</div>}
      {photo && !quiet && <PhotoBar />}
      {quiet && <QuietExit />}
      <Toast />
    </div>
  )
}

export function App() {
  const [state, setState] = useState<'ok' | 'none' | 'lost'>(() => (hasWebGL2() ? 'ok' : 'none'))
  if (state !== 'ok') return <Unsupported lost={state === 'lost'} />
  return <Boundary onError={() => setState('lost')}><PondScene onLost={() => setState('lost')} /><Interface /><LoadingScreen /></Boundary>
}
