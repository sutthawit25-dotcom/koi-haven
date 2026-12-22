import type { ReactNode } from 'react'

export function Slider({ id, label, value, min, max, step, onChange, format }: { id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label><output htmlFor={id}>{format(value)}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => onChange(+e.target.value)} />
    </div>
  )
}
export function Toggle({ id, label, on, onChange }: { id: string; label: string; on: boolean; onChange: (v: boolean) => void }) {
  return <label className="toggle" htmlFor={id}><span>{label}</span><input id={id} type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden /></label>
}
export function Segments<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; name: ReactNode }[]; onChange: (v: T) => void }) {
  return <div className="segments" role="group" aria-label={label}>{options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.name}</button>)}</div>
}
