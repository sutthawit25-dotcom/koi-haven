import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { audio } from '../../engine/audio'
import { clock } from '../../engine/shared'
import { usePond } from '../../store/pondStore'
import { useCensus } from '../../hooks/useFishAI'

/** Ambient and zen modes: nothing on screen until the visitor moves. */
export function QuietExit() {
  const { zenEnd, set, say } = usePond(), [seen, setSeen] = useState(true), [left, setLeft] = useState('')
  useEffect(() => {
    let t = window.setTimeout(() => setSeen(false), 3200)
    const wake = () => { setSeen(true); clearTimeout(t); t = window.setTimeout(() => setSeen(false), 2600) }
    window.addEventListener('pointermove', wake); window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake)
    return () => { clearTimeout(t); window.removeEventListener('pointermove', wake); window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake) }
  }, [])
  useEffect(() => {
    if (!zenEnd || zenEnd === Infinity) { setLeft(''); return }
    const run = () => {
      const s = Math.max(0, Math.round((zenEnd - Date.now()) / 1000)); setLeft(`เหลือ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)
      if (s <= 0) { audio.bell(); set({ zenEnd: null, cam: 'orbit' }); say('ครบเวลาแล้ว ขอให้เป็นวันที่สงบ') }
    }
    run(); const t = setInterval(run, 500)
    return () => clearInterval(t)
  }, [zenEnd, set, say])
  return <div className={seen ? 'quiet seen' : 'quiet'}>{left && <span>{left}</span>}<button type="button" className="glass" tabIndex={0} onClick={() => set({ ambient: false, zenEnd: null, ...(zenEnd ? { cam: 'orbit' as const } : {}) })}><X />{zenEnd ? 'ออกจากเซนโหมด' : 'แสดงปุ่ม'}</button></div>
}

export function Stats() {
  const c = useCensus(true), set = usePond((s) => s.set)
  return (
    <aside className="stats glass" aria-label="สถิติบ่อ">
      <button type="button" className="icon" aria-label="ปิดสถิติ" onClick={() => set({ stats: false })}><X /></button>
      <p className="big">{c.total} <small>ตัวในบ่อ</small></p>
      <ul>{c.moods.map((m) => <li key={m.mood}><span>{m.label}</span><b style={{ width: `${(m.n / c.total) * 100}%` }} /><em>{m.n}</em></li>)}</ul>
      <p>ความเร็วเฉลี่ย {(c.avgSpeed * 100).toFixed(0)} ซม./วินาที<br />กินอาหารไปแล้ว {c.eaten} เม็ด<br />แสดงผล {Math.round(clock.fps)} เฟรม/วินาที</p>
    </aside>
  )
}

export function Toast() {
  const toast = usePond((s) => s.toast), [show, setShow] = useState(false)
  useEffect(() => { if (!toast) return; setShow(true); const t = setTimeout(() => setShow(false), 3600); return () => clearTimeout(t) }, [toast])
  return <div className={show ? 'toast show' : 'toast'} role="status">{toast?.text}</div>
}
