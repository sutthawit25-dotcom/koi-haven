import { useEffect, useState } from 'react'
import { Aperture, Download, X } from 'lucide-react'
import { refs } from '../../engine/shared'
import { usePond } from '../../store/pondStore'
import { savePng } from '../../utils/support'
import { rig } from '../pond/CameraRig'
import { VIEW_LIST } from './ControlPanel'
import { TIMES, WEATHERS } from './labels'

/** Viewfinder: choose angle, focal length, time and weather, then save what the canvas shows. */
export function PhotoBar() {
  const { timeMode, weather, set, say } = usePond()
  const [fov, setFov] = useState(42), [shot, setShot] = useState<{ url: string; blob: Blob } | null>(null), [busy, setBusy] = useState(false)
  useEffect(() => { const c = refs.camera; if (c) { c.fov = fov; c.updateProjectionMatrix() } }, [fov])
  useEffect(() => () => { const c = refs.camera; if (c) { c.fov = 42; c.updateProjectionMatrix() } }, [])
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url) }, [shot])
  const snap = () => { setBusy(true); refs.capture = (b) => { setBusy(false); if (b) setShot({ blob: b, url: URL.createObjectURL(b) }); else say('ถ่ายภาพไม่สำเร็จ ลองอีกครั้ง') } }
  const save = async () => {
    if (!shot) return
    try { if (!(await savePng(shot.blob, `koi-haven-${timeMode}-${weather}-${Date.now()}.png`))) say('หน้านี้ดาวน์โหลดไม่ได้ กดค้างหรือคลิกขวาที่ภาพเพื่อบันทึก'); else say('บันทึกภาพแล้ว') } catch { say('ยังไม่ได้บันทึกภาพ') }
  }
  return (
    <>
      <div className="frame" aria-hidden />
      {shot && <figure className="print glass"><img src={shot.url} alt="ภาพบ่อปลาที่เพิ่งถ่าย" /><figcaption><button type="button" className="wide" onClick={save}><Download />บันทึก PNG</button><button type="button" className="icon" aria-label="ปิดภาพ" onClick={() => setShot(null)}><X /></button></figcaption></figure>}
      <div className="photobar glass">
        <div className="row">{VIEW_LIST.map((v) => <button type="button" key={v.id} className="chip" onClick={() => rig.view(v.id)}>{v.icon}{v.name}</button>)}</div>
        <div className="row controls">
          <label>เวลา<select id="ph-time" value={timeMode} onChange={(e) => set({ timeMode: e.target.value as typeof timeMode, autoTime: false })}>{TIMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <label>อากาศ<select id="ph-weather" value={weather} onChange={(e) => set({ weather: e.target.value as typeof weather })}>{WEATHERS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <label className="grow">ซูมเลนส์<input id="ph-zoom" type="range" min={14} max={64} value={78 - fov} style={{ '--p': `${((78 - fov - 14) / 50) * 100}%` } as React.CSSProperties} onChange={(e) => setFov(78 - +e.target.value)} /></label>
          <button type="button" className="shutter" disabled={busy} onClick={snap}><Aperture />ถ่ายภาพ</button>
          <button type="button" className="icon" aria-label="ออกจากโหมดถ่ายภาพ" onClick={() => set({ photo: false })}><X /></button>
        </div>
      </div>
    </>
  )
}
