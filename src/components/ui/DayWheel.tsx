import { useEffect, useState } from 'react'
import { atmos } from '../../engine/shared'
import { HOURS } from '../../engine/daylight'
import { usePond } from '../../store/pondStore'
import { clockText, TIMES } from './labels'

/** The sky as a wheel: above the waterline is day, below it night. The bead is the real sun or moon position in time. */
const pos = (h: number, r: number) => { const a = ((h - 12) / 24) * Math.PI * 2; return [120 + Math.sin(a) * r, 104 - Math.cos(a) * r] }
export function DayWheel() {
  const { timeMode, autoTime, set } = usePond()
  const [h, setH] = useState(atmos.hour)
  useEffect(() => { const t = setInterval(() => setH(atmos.hour), 60); return () => clearInterval(t) }, [])
  const [bx, by] = pos(h, 78), cur = TIMES.find((t) => t.id === timeMode)!
  return (
    <div className="wheel">
      <div className="dial"><svg viewBox="0 0 240 208" aria-hidden>
        <defs><clipPath id="below"><rect x="0" y="104" width="240" height="104" /></clipPath></defs>
        <circle cx="120" cy="104" r="78" className="ring" /><circle cx="120" cy="104" r="78" className="ring night" clipPath="url(#below)" />
        <path d="M14 104 q13 -5 26.5 0 t26.5 0 t26.5 0 t26.5 0 t26.5 0 t26.5 0 t26.5 0 t26.5 0" className="waterline" />
        <circle cx={bx} cy={by} r="9" className={by < 104 ? 'bead' : 'bead moon'} />
        <text x="120" y="92" className="hour">{clockText(h)}</text>
      </svg>
      {TIMES.map((t) => { const [x, y] = pos(HOURS[t.id], 78); return <button key={t.id} type="button" className="stop" style={{ left: `${(x / 240) * 100}%`, top: `${(y / 208) * 100}%` }} aria-pressed={t.id === timeMode} aria-label={t.name} title={t.name} onClick={() => set({ timeMode: t.id, autoTime: false })}><i /></button> })}</div>
      <p><strong>{cur.name}</strong>{autoTime ? 'เวลาเดินเอง หนึ่งวันยาว 8 นาที' : cur.note}</p>
    </div>
  )
}
