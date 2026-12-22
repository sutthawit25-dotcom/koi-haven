import type { ReactNode } from 'react'
import { ArrowDownToLine, Aperture, BarChart3, Camera, Clapperboard, Cog, Eye, EyeOff, Flower2, Fish, Home, Layers, Mountain, Orbit, Sun, CloudSun, Volume2, VolumeX, Waves, Wheat, ZoomIn, ZoomOut, Snail } from 'lucide-react'
import { usePond, type PanelId } from '../../store/pondStore'
import { feedAnywhere } from '../pond/Interaction'
import { rig, type ViewId } from '../pond/CameraRig'
import { Slider, Toggle } from './controls'
import { CHANNELS, WEATHERS } from './labels'
import { DayWheel } from './DayWheel'

export const VIEW_LIST: { id: ViewId; name: string; icon: ReactNode }[] = [
  { id: 'home', name: 'มุมเริ่มต้น', icon: <Home /> }, { id: 'top', name: 'จากด้านบน', icon: <ArrowDownToLine /> }, { id: 'eye', name: 'ระดับสายตา', icon: <Eye /> }, { id: 'bridge', name: 'บนสะพาน', icon: <Layers /> }, { id: 'fall', name: 'หน้าน้ำตก', icon: <Mountain /> },
]

const Tile = ({ on, icon, name, note, onClick }: { on?: boolean; icon: ReactNode; name: string; note?: string; onClick: () => void }) => (
  <button type="button" className="tile" aria-pressed={on} onClick={onClick}>{icon}<span>{name}{note && <small>{note}</small>}</span></button>
)

function CameraPanel() {
  const { cam, set } = usePond()
  const mode = (m: typeof cam) => set({ cam: cam === m ? 'orbit' : m })
  return (
    <>
      <div className="tiles">{VIEW_LIST.map((v) => <Tile key={v.id} icon={v.icon} name={v.name} onClick={() => rig.view(v.id)} />)}
        <Tile on={cam === 'underwater'} icon={<Fish />} name="ใต้ผิวน้ำ" onClick={() => mode('underwater')} />
        <Tile on={cam === 'auto'} icon={<Orbit />} name="หมุนชมเอง" onClick={() => mode('auto')} />
        <Tile on={cam === 'cinematic'} icon={<Clapperboard />} name="แบบภาพยนตร์" onClick={() => mode('cinematic')} /></div>
      <div className="zoom"><button type="button" className="icon" aria-label="ซูมออก" onClick={() => rig.zoom(1.3)}><ZoomOut /></button><span>ลากเพื่อหมุน เลื่อนล้อหรือหุบนิ้วเพื่อซูม คลิกขวาหรือสองนิ้วเพื่อเลื่อน</span><button type="button" className="icon" aria-label="ซูมเข้า" onClick={() => rig.zoom(0.75)}><ZoomIn /></button></div>
    </>
  )
}
function SoundPanel() {
  const { sound, volume, channels, set } = usePond()
  return (
    <div className="stack">
      <Toggle id="snd" label="เสียงธรรมชาติ" on={sound} onChange={(v) => set({ sound: v })} />
      <Slider id="snd-vol" label="ระดับเสียง" value={volume} min={0} max={1} step={0.01} onChange={(v) => set({ volume: v })} format={(v) => `${Math.round(v * 100)}%`} />
      <div className={sound ? '' : 'dim'}>{CHANNELS.map((c) => <Toggle key={c.id} id={'ch-' + c.id} label={c.name} on={channels[c.id]} onChange={(v) => set({ channels: { ...channels, [c.id]: v } })} />)}</div>
    </div>
  )
}
export const startZen = (min: number) => usePond.getState().set({ zenEnd: min ? Date.now() + min * 60000 : Infinity, sound: true, cam: 'auto', panel: null, ambient: false, photo: false, selected: null })
function ModesPanel() {
  const { slow, stats, set } = usePond()
  return (
    <>
      <div className="zen-pick"><Flower2 /><div><strong>เซนโหมด</strong><p>ซ่อนปุ่ม เปิดเสียงธรรมชาติ กล้องลอยรอบบ่อช้า ๆ</p><div className="segments">{[15, 30, 60].map((m) => <button type="button" key={m} onClick={() => startZen(m)}>{m} นาที</button>)}<button type="button" onClick={() => startZen(0)}>ไม่จับเวลา</button></div></div></div>
      <div className="tiles">
        <Tile icon={<EyeOff />} name="ชมบ่ออย่างเดียว" onClick={() => set({ ambient: true, panel: null })} />
        <Tile icon={<Aperture />} name="ถ่ายภาพ" onClick={() => set({ photo: true, panel: null, selected: null })} />
        <Tile on={slow} icon={<Snail />} name="ภาพช้า" onClick={() => set({ slow: !slow })} />
        <Tile on={stats} icon={<BarChart3 />} name="สถิติบ่อ" onClick={() => set({ stats: !stats })} />
      </div>
    </>
  )
}
function WeatherPanel() {
  const { weather, set } = usePond()
  return <div className="tiles">{WEATHERS.map(({ id, name, icon: I }) => <Tile key={id} on={weather === id} icon={<I />} name={name} onClick={() => set({ weather: id })} />)}</div>
}
function TimePanel() {
  const { autoTime, set } = usePond()
  return <><DayWheel /><Toggle id="auto-time" label="ให้เวลาเดินเอง" on={autoTime} onChange={(v) => set({ autoTime: v })} /></>
}
const PANELS: Record<string, { title: string; body: () => ReactNode }> = {
  camera: { title: 'มุมกล้อง', body: () => <CameraPanel /> }, weather: { title: 'สภาพอากาศ', body: () => <WeatherPanel /> }, time: { title: 'ช่วงเวลา', body: () => <TimePanel /> }, sound: { title: 'เสียง', body: () => <SoundPanel /> }, modes: { title: 'โหมด', body: () => <ModesPanel /> },
}

/** Bottom dock and the small sheet that opens above it. */
export function ControlPanel() {
  const { panel, set, sound, say, tab } = usePond()
  const toggle = (p: PanelId) => set({ panel: panel === p ? null : p })
  const sheet = panel && PANELS[panel]
  const Item = ({ p, icon, name }: { p: PanelId; icon: ReactNode; name: string }) => <button type="button" aria-expanded={panel === p} onClick={() => toggle(p)}>{icon}<span>{name}</span></button>
  return (
    <div className="bottom">
      {sheet && <section className="sheet glass" key={panel} aria-label={sheet.title}><h2>{sheet.title}</h2>{sheet.body()}</section>}
      <nav className="dock glass" aria-label="ควบคุมบ่อ">
        <button type="button" className="feed" onClick={() => { feedAnywhere(); say('โปรยอาหารลงบ่อแล้ว') }}><Wheat /><span>ให้อาหาร</span></button>
        {Item({ p: 'camera', icon: <Camera />, name: 'กล้อง' })}
        {Item({ p: 'weather', icon: <CloudSun />, name: 'อากาศ' })}
        {Item({ p: 'time', icon: <Sun />, name: 'เวลา' })}
        {Item({ p: 'sound', icon: sound ? <Volume2 /> : <VolumeX />, name: 'เสียง' })}
        {Item({ p: 'modes', icon: <Waves />, name: 'โหมด' })}
        <button type="button" aria-expanded={panel === 'settings' && tab === 'pond'} onClick={() => set(panel === 'settings' && tab === 'pond' ? { panel: null } : { panel: 'settings', tab: 'pond' })}><Cog /><span>ปรับบ่อ</span></button>
      </nav>
    </div>
  )
}
