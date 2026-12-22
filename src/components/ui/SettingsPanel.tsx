import { RotateCcw, X } from 'lucide-react'
import { usePond } from '../../store/pondStore'
import { Segments, Slider, Toggle } from './controls'
import { QUALITIES } from './labels'
import { MAX_FISH } from '../pond/FishAI'

const pct = (v: number) => `${Math.round(v * 100)}%`

/** Drawer with two tabs: the pond itself, and how it is drawn. */
export function SettingsPanel() {
  const s = usePond(), { set } = s
  return (
    <aside className="drawer glass" aria-label="ตั้งค่า">
      <div className="drawer-head">
        <Segments label="หมวดการตั้งค่า" value={s.tab} options={[{ id: 'pond', name: 'ปรับบ่อ' }, { id: 'graphics', name: 'กราฟิก' }]} onChange={(tab) => set({ tab })} />
        <button type="button" className="icon" aria-label="ปิดการตั้งค่า" onClick={() => set({ panel: null })}><X /></button>
      </div>
      {s.tab === 'pond' ? (
        <div className="stack" key="pond">
          <Slider id="fish" label="จำนวนปลา" value={s.fishCount} min={4} max={MAX_FISH} step={1} onChange={(fishCount) => set({ fishCount })} format={(v) => `${v} ตัว`} />
          <Slider id="speed" label="ความเร็วภาพเคลื่อนไหว" value={s.speed} min={0.25} max={2} step={0.05} onChange={(speed) => set({ speed })} format={(v) => `${v.toFixed(2)}×`} />
          <Slider id="wind" label="ความแรงลม" value={s.wind} min={0} max={1} step={0.01} onChange={(wind) => set({ wind })} format={pct} />
          <Slider id="waves" label="ความเข้มของคลื่น" value={s.waves} min={0.05} max={1} step={0.01} onChange={(waves) => set({ waves })} format={pct} />
          <Slider id="bright" label="ความสว่างของฉาก" value={s.brightness} min={0.5} max={1.6} step={0.01} onChange={(brightness) => set({ brightness })} format={pct} />
          <Slider id="vol" label="ระดับเสียง" value={s.volume} min={0} max={1} step={0.01} onChange={(volume) => set({ volume })} format={pct} />
          <div className="field solo"><span>แตะน้ำแล้ว</span><Segments label="การแตะผิวน้ำ" value={s.tap} options={[{ id: 'feed', name: 'โปรยอาหาร' }, { id: 'touch', name: 'เรียกปลา' }]} onChange={(tap) => set({ tap })} /></div>
          <p className="hint">กดค้างบนผิวน้ำแล้วลากเพื่อกวนน้ำ ปลาที่ขี้ตกใจจะว่ายหนี</p>
        </div>
      ) : (
        <div className="stack" key="graphics">
          <div className="field solo"><span>คุณภาพกราฟิก</span><Segments label="คุณภาพกราฟิก" value={s.quality} options={QUALITIES} onChange={(quality) => set({ quality, autoQuality: false })} /></div>
          <Toggle id="autoq" label="ลดคุณภาพเองเมื่อภาพกระตุก" on={s.autoQuality} onChange={(autoQuality) => set({ autoQuality })} />
          <div className="field solo"><span>จำกัดเฟรมต่อวินาที</span><Segments<0 | 30 | 60> label="จำกัดเฟรม" value={s.fpsCap} options={[{ id: 30, name: '30' }, { id: 60, name: '60' }, { id: 0, name: 'ไม่จำกัด' }]} onChange={(fpsCap) => set({ fpsCap })} /></div>
          <Toggle id="amb" label="เสียงบรรยากาศ" on={s.sound} onChange={(sound) => set({ sound })} />
          <Toggle id="wfx" label="แสงหักเหและลายแสงใต้น้ำ" on={s.waterFx} onChange={(waterFx) => set({ waterFx })} />
          <Toggle id="shd" label="เงา" on={s.shadows} onChange={(shadows) => set({ shadows })} />
          <Toggle id="rfl" label="ภาพสะท้อนบนน้ำ" on={s.reflections} onChange={(reflections) => set({ reflections })} />
          <Toggle id="ptc" label="ละอองและอนุภาค" on={s.particles} onChange={(particles) => set({ particles })} />
          <Toggle id="ui" label="แสดงปุ่มควบคุม" on={!s.ambient} onChange={(v) => set({ ambient: !v, panel: null })} />
          <button type="button" className="text" onClick={() => { s.reset(); s.say('คืนค่าเริ่มต้นแล้ว') }}><RotateCcw /> คืนค่าเริ่มต้น</button>
        </div>
      )}
    </aside>
  )
}
