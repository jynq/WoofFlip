import type { InputHTMLAttributes, ReactNode } from 'react'

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  label: string
  hint?: string
  onChange: (value: string) => void
}

export function Field({ label, hint, onChange, id, ...input }: FieldProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={id}
        autoComplete="off"
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
        {...input}
      />
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  )
}

type CheckProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  note?: string
  required?: boolean
  children: ReactNode
}

export function Check({ checked, onChange, note, required, children }: CheckProps) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} required={required} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {children}
        {note && <em>{note}</em>}
      </span>
    </label>
  )
}

type RangeProps = {
  id: string
  label: string
  min: number
  max: number
  step: number
  value: number
  /** The value as people read it, for example "120%". */
  text: string
  onChange: (value: number) => void
}

export function Range({ id, label, text, onChange, ...input }: RangeProps) {
  return (
    <div className="range">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} {...input} />
      <span aria-hidden="true">{text}</span>
    </div>
  )
}

type SegmentsProps<T extends string> = {
  label: string
  options: readonly T[]
  names: Record<T, string>
  value: T
  onChange: (value: T) => void
}

export function Segments<T extends string>({ label, options, names, value, onChange }: SegmentsProps<T>) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={option === value} onClick={() => onChange(option)}>
          {names[option]}
        </button>
      ))}
    </div>
  )
}
