import { createElement, useEffect, useState } from 'react'
import { Maximize, Minimize, Settings2 } from 'lucide-react'
import { atmos } from '../../engine/shared'
import { usePond } from '../../store/pondStore'
import { toggleFullscreen } from '../../utils/support'
import { clockText, TIMES, WEATHERS } from './labels'

export const Mark = () => (
  <svg className="mark" viewBox="0 0 48 48" aria-hidden>
    <path d="M40.6 17.2A18.5 18.5 0 1 0 42 27" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path className="koi" d="M33.5 9.5c3.2 5-.4 11.3-5.6 15.2-3.5 2.700-5.900 5-6.500 8.300 2 .2 4 1.500 5.200 3.600-3-.6-5.400-.4-7.700 1.300.4-2.700.2-5-1.600-7.500 2 .3 2.900.5 3.300.3-.4-6 1.200-9.400 4.200-13.200C27.500 13.700 30 11 33.500 9.500Z" />
  </svg>
)

export function Header() {
  const { set, panel, tab, say, weather, timeMode } = usePond()
  const [now, setNow] = useState('09:00'), [full, setFull] = useState(false)
  useEffect(() => { const t = setInterval(() => setNow(clockText(atmos.hour)), 250); const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => { clearInterval(t); document.removeEventListener('fullscreenchange', f) } }, [])
  const open = panel === 'settings' && tab === 'graphics'
  return (
    <header>
      <div className="brand"><Mark /><div><h1>KOI HAVEN</h1><p>สวนโมริโนะอิเคะ <span lang="ja">森の池</span></p></div></div>
      <div className="now"><time>{now}</time><span>{TIMES.find((t) => t.id === timeMode)!.name} {WEATHERS.find((w) => w.id === weather)!.name}</span></div>
      <div className="tools">
        {createElement('claude-share')}
        <button type="button" className="icon" aria-label="ตั้งค่ากราฟิก" title="ตั้งค่ากราฟิก" aria-pressed={open} onClick={() => set(open ? { panel: null } : { panel: 'settings', tab: 'graphics' })}><Settings2 /></button>
        <button type="button" className="icon" aria-label={full ? 'ออกจากเต็มจอ' : 'เต็มจอ'} title={full ? 'ออกจากเต็มจอ' : 'เต็มจอ'} onClick={() => toggleFullscreen().catch(() => say('หน้าต่างนี้ไม่อนุญาตให้เปิดเต็มจอ'))}>{full ? <Minimize /> : <Maximize />}</button>
      </div>
    </header>
  )
}
