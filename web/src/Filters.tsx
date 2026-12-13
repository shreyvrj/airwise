import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  MapPin,
  Plane,
  RotateCcw,
  Search,
  type LucideIcon,
} from 'lucide-react'
import { airlineCodes, empty, months, names, periods, type Catalog, type Filters } from './data'

type Item = { value: string; label: string; hint?: string }
type PickerProps = {
  label: string
  icon: LucideIcon
  value: string
  options: Item[]
  onChange: (v: string) => void
  search?: boolean
}

function Picker({ label, icon: Icon, value, options, onChange, search }: PickerProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  const shown = options.filter((o) =>
    [o.label, o.value, o.hint].join(' ').toLowerCase().includes(query.toLowerCase().trim()),
  )
  const selected = options.find((o) => o.value === value) || options[0]

  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    const active = input.current || list.current
    active?.focus({ preventScroll: true })
    const popup = list.current?.parentElement
    if (popup) {
      const rect = popup.getBoundingClientRect()
      if (rect.right > window.innerWidth - 12)
        popup.style.left = window.innerWidth - 12 - rect.right + 'px'
      if (rect.bottom > window.innerHeight && rect.top > window.innerHeight / 2)
        popup.classList.add('above')
    }
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  useEffect(() => {
    if (open) list.current?.children[cursor]?.scrollIntoView({ block: 'nearest' })
  }, [open, cursor])

  function toggle() {
    setQuery('')
    setCursor(Math.max(0, options.indexOf(selected)))
    setOpen(!open)
  }
  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  function choose(option: Item) {
    onChange(option.value)
    close()
  }
  function keys(e: KeyboardEvent) {
    if (!open) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        toggle()
      }
      return
    }
    if (e.key === 'Escape') close()
    else if (e.key === 'ArrowDown') setCursor((i) => Math.min(i + 1, Math.max(0, shown.length - 1)))
    else if (e.key === 'ArrowUp') setCursor((i) => Math.max(i - 1, 0))
    else if (e.key === 'Enter' && shown[cursor]) choose(shown[cursor])
    else if (e.key === 'Tab') {
      setOpen(false)
      return
    } else return
    e.preventDefault()
  }
  return (
    <div className="picker" ref={box} onKeyDown={keys}>
      <button
        className={'picker-trigger' + (value && value !== 'ALL' ? ' filtered' : '')}
        ref={trigger}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? id : undefined}
        onClick={toggle}
      >
        <Icon size={19} aria-hidden="true" />
        <span>
          <span className="field-name">{label}</span>
          <strong title={selected.hint ? selected.label + ' · ' + selected.hint : selected.label}>
            {search && value !== 'ALL' ? value + ' · ' : ''}
            {selected.label}
          </strong>
        </span>
        <ChevronDown className="caret" size={16} />
      </button>
      {open && (
        <div className="picker-popup">
          {search && (
            <div className="search">
              <Search size={16} />
              <input
                ref={input}
                aria-label="Search destinations"
                role="combobox"
                aria-expanded="true"
                aria-controls={id}
                aria-activedescendant={shown.length ? id + cursor : undefined}
                placeholder="Search city or airport"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setCursor(0)
                }}
              />
            </div>
          )}
          <div
            className="options"
            role="listbox"
            id={id}
            ref={list}
            aria-label={label}
            tabIndex={-1}
            aria-activedescendant={shown.length ? id + cursor : undefined}
          >
            {shown.map((o, i) => (
              <div
                key={o.value}
                id={id + i}
                role="option"
                aria-selected={o.value === value}
                className={cursor === i ? 'cursor' : ''}
                onPointerMove={() => setCursor(i)}
                onClick={() => choose(o)}
              >
                <span>{o.label}</span>
                {o.hint && <small>{o.hint}</small>}
                {o.value === value && <Check size={15} />}
              </div>
            ))}
            {!shown.length && <p className="nothing">No matching airports</p>}
          </div>
        </div>
      )}
    </div>
  )
}

export function FilterBar({
  catalog,
  filters,
  onChange,
  compact = false,
}: {
  catalog: Catalog
  filters: Filters
  onChange: (f: Filters) => void
  compact?: boolean
}) {
  const { dest, airline, month, time } = filters
  const update = (field: keyof Filters) => (value: string) => {
    const next = { ...filters, [field]: value }
    if (field === 'dest' && !airlineCodes(catalog, value).includes(airline)) next.airline = ''
    onChange(next)
  }
  const reset = Object.keys(empty).some(
    (k) => filters[k as keyof Filters] !== empty[k as keyof Filters],
  )
  return (
    <section className={'filters' + (compact ? ' compact' : '')} aria-label="Flight filters">
      <Picker
        search
        label="Destination"
        icon={MapPin}
        value={dest}
        onChange={update('dest')}
        options={[
          { label: 'All destinations', value: 'ALL' },
          ...catalog.destinations.map((d) => ({
            label: d.city.split(',')[0],
            hint: d.code,
            value: d.code,
          })),
        ]}
      />
      <Picker
        label="Airline"
        icon={Plane}
        value={airline}
        onChange={update('airline')}
        options={[
          { label: 'All airlines', value: '' },
          ...airlineCodes(catalog, dest).map((c) => ({ label: names[c], value: c, hint: c })),
        ]}
      />
      <Picker
        label="Travel month"
        icon={CalendarDays}
        value={month}
        onChange={update('month')}
        options={[
          { label: 'All months', value: '' },
          ...months.map((label, i) => ({ label, value: String(i + 1) })),
        ]}
      />
      <Picker
        label="Departure time"
        icon={Clock3}
        value={time}
        onChange={update('time')}
        options={[
          { label: 'Any time', value: '' },
          ...periods.map((p) => ({ label: p.label, value: p.id, hint: p.range })),
        ]}
      />
      {!compact && (
        <button className="reset" disabled={!reset} onClick={() => onChange(empty)}>
          <RotateCcw size={15} />
          Reset
        </button>
      )}
    </section>
  )
}
