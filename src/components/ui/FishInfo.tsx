import { LocateFixed, LocateOff, X } from 'lucide-react'
import { usePond } from '../../store/pondStore'
import { useFish } from '../../hooks/useFishAI'
import { MOOD_TH } from '../pond/FishAI'
import { VARIETIES } from '../../engine/koiPatterns'

export function FishInfo() {
  const { selected, cam, set } = usePond(), f = useFish(selected)
  if (!f) return null
  const v = VARIETIES[f.variety], following = cam === 'follow'
  const close = () => set({ selected: null, cam: following ? 'orbit' : cam })
  return (
    <aside className="fish glass" key={f.id} aria-label={`ข้อมูลปลา ${f.name}`}>
      <button type="button" className="icon" aria-label="ปิดข้อมูลปลา" onClick={close}><X /></button>
      <h2>{f.name}</h2>
      <p className="variety">{v.name} <span lang="ja">{v.jp}</span></p>
      <p>{v.desc}</p>
      <dl>
        <div><dt>รหัสปลา</dt><dd>KH-{String(f.id).padStart(3, '0')}</dd></div>
        <div><dt>ตอนนี้</dt><dd>{MOOD_TH[f.mood]}</dd></div>
        <div><dt>ความเร็ว</dt><dd>{(f.speed * 100).toFixed(0)} ซม./วินาที</dd></div>
        <div><dt>ความลึก</dt><dd>{Math.max(0, -f.y * 100).toFixed(0)} ซม.</dd></div>
        <div><dt>ความยาว</dt><dd>{(f.size * 72).toFixed(0)} ซม.</dd></div>
        <div><dt>อาหารที่กิน</dt><dd>{f.eaten} เม็ด</dd></div>
      </dl>
      <button type="button" className="wide" aria-pressed={following} onClick={() => set({ cam: following ? 'orbit' : 'follow' })}>{following ? <LocateOff /> : <LocateFixed />}{following ? 'หยุดตาม' : 'ให้กล้องตามปลาตัวนี้'}</button>
    </aside>
  )
}
