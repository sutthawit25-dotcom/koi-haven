import { useEffect, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { usePond } from '../../store/pondStore'
import { Mark } from './Header'

const STEP = ['ปูกรวดก้นบ่อ', 'เติมน้ำ', 'วางหิน', 'สร้างสะพานและศาลา', 'ปลูกต้นเมเปิลและไผ่', 'ปลูกหญ้าและบัว', 'ปล่อยปลาลงบ่อ', 'รอผิวน้ำนิ่ง']

/** Real progress while the garden is built, then a choice about sound (nothing plays before it). */
export function LoadingScreen() {
  const { ready, started, progress, set } = usePond(), [gone, setGone] = useState(false)
  useEffect(() => { if (!started) return; const t = setTimeout(() => setGone(true), 1600); return () => clearTimeout(t) }, [started])
  if (gone) return null
  return (
    <div className={`intro ${ready ? 'ready' : ''} ${started ? 'leave' : ''}`}>
      <div>
        <Mark /><p className="title">KOI HAVEN</p><p className="sub">บ่อปลาคาร์ฟที่มีชีวิต ในสวนญี่ปุ่นอันเงียบสงบ</p>
        {!ready ? <div className="load" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="กำลังสร้างสวน"><i style={{ transform: `scaleX(${progress})` }} /><span>{STEP[Math.min(STEP.length - 1, Math.floor(progress * STEP.length))]}</span></div>
          : <div className="enter"><button type="button" className="primary" onClick={() => set({ started: true, sound: true })}><Volume2 />เข้าสวนพร้อมเสียง</button><button type="button" onClick={() => set({ started: true })}><VolumeX />เข้าสวนแบบเงียบ</button></div>}
      </div>
    </div>
  )
}
export function Unsupported({ lost }: { lost: boolean }) {
  return (
    <div className="intro fallback"><div><Mark /><p className="title">KOI HAVEN</p>
      <p className="sub">{lost ? 'การ์ดจอหยุดแสดงผลชั่วคราว โหลดหน้านี้ใหม่เพื่อกลับเข้าสวน หากเป็นซ้ำ ให้เลือกคุณภาพกราฟิกต่ำลง' : 'เบราว์เซอร์นี้เปิดฉาก 3 มิติไม่ได้ ต้องใช้ WebGL 2 ลองอัปเดตเบราว์เซอร์ หรือเปิดการเร่งฮาร์ดแวร์ในหน้าตั้งค่า'}</p>
      <div className="enter"><button type="button" className="primary" onClick={() => location.reload()}>โหลดใหม่</button></div></div></div>
  )
}
