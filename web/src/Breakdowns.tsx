import { useState } from 'react'
import { ArrowRight, ChevronRight, Download } from 'lucide-react'
import { Modal } from './Modal'
import {
  MIN_SAMPLE,
  causes,
  downloadCSV,
  names,
  num,
  pct,
  ranking,
  type Bucket,
  type Stats,
} from './data'

const colors: Record<string, string> = {
  UA: '#145db8',
  AA: '#10647f',
  AS: '#0e4977',
  DL: '#c62b47',
  WN: '#2157b4',
  B6: '#173871',
  YX: '#294e8b',
  G4: '#974b02',
  MQ: '#226985',
  NK: '#815a04',
  F9: '#096d4d',
}

export function AirlineList({
  rows,
  onSelect,
  selected,
}: {
  rows: Bucket[]
  selected: string
  onSelect: (c: string) => void
}) {
  const [all, setAll] = useState(false)
  const [byVolume, setByVolume] = useState(false)
  const sorted = ranking(rows)
  function list(full: boolean) {
    const displayed = full && byVolume ? [...sorted].sort((a, b) => b.flights - a.flights) : sorted
    return (
      <ol className={'ranking' + (full ? ' full' : '')}>
        {displayed.slice(0, full ? displayed.length : 5).map((r) => {
          const color = colors[r.id]
          return (
            <li key={r.id}>
              <button
                aria-pressed={selected === r.id}
                onClick={() => {
                  setAll(false)
                  onSelect(r.id)
                }}
                title={'Filter to ' + names[r.id] + ' · ' + num(r.flights) + ' flights'}
              >
                <span className="iata" style={{ color, background: color + '12' }}>
                  {r.id}
                </span>
                <span className="airline-name">
                  {names[r.id]}
                  {r.flights < MIN_SAMPLE ? ' *' : ''}
                  <small>
                    {num(r.flights)} {r.flights === 1 ? 'flight' : 'flights'}
                  </small>
                </span>
                <span className="track">
                  <span style={{ width: r.rate + '%' }} />
                </span>
                <b>{pct(r.rate)}</b>
                {full && <ChevronRight size={14} />}
              </button>
            </li>
          )
        })}
      </ol>
    )
  }
  const footnote = sorted.some((d) => d.flights < MIN_SAMPLE) ? (
    <p className="note">* Fewer than {MIN_SAMPLE} scheduled flights.</p>
  ) : null
  return (
    <article className="card airlines panel">
      <div className="panel-head">
        <h2>Airline rankings</h2>
        {sorted.length > 5 && (
          <button className="text-link" onClick={() => setAll(true)}>
            View all {sorted.length} <ArrowRight size={14} />
          </button>
        )}
      </div>
      <p className="panel-sub">
        {selected ? 'All airlines for this route and time' : 'On-time rate by operating airline'}
      </p>
      {list(false)}
      {sorted.slice(0, 5).some((d) => d.flights < MIN_SAMPLE) && footnote}
      {sorted.length === 1 && (
        <p className="note">
          One airline matches this selection. Broaden the filters to see more airlines.
        </p>
      )}
      {all && (
        <Modal title="Airline rankings" close={() => setAll(false)}>
          <div className="rank-tools">
            <span>Sort by</span>
            <div className="segments">
              {['On-time rate', 'Flights'].map((l, i) => (
                <button
                  key={l}
                  aria-pressed={byVolume === Boolean(i)}
                  onClick={() => setByVolume(Boolean(i))}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          {list(true)}
          {footnote}
        </Modal>
      )}
    </article>
  )
}

export function Delays({ s }: { s: Stats }) {
  let offset = 0
  const items = causes.map(([key, label, color]) => {
    const percent = (100 * s[key]) / (s.delay || 1)
    offset += percent
    return { key, label, color, percent, end: offset }
  })
  const fill = items.map((d) => d.color + ' ' + (d.end - d.percent) + '% ' + d.end + '%')
  return (
    <article className="card panel causes">
      <div className="panel-head">
        <h2>What caused delays?</h2>
      </div>
      <p className="panel-sub">Share of reported delay minutes</p>
      {s.delay === 0 ? (
        <p className="note">No late flights in this selection.</p>
      ) : (
        <div className="cause-layout">
          <div className="donut" style={{ background: 'conic-gradient(' + fill.join(',') + ')' }}>
            <div>
              <b>{num(s.delay < 60 ? s.delay : Math.round(s.delay / 60))}</b>
              <span>{s.delay < 60 ? 'Minutes lost' : 'Hours lost'}</span>
            </div>
          </div>
          <ul>
            {[...items]
              .sort((a, b) => b.percent - a.percent)
              .map(({ color, key, label, percent }) => (
                <li key={key} title={num(s[key]) + ' minutes'}>
                  <span style={{ background: color }} />
                  {label}
                  <b>{percent > 0 && percent < 0.1 ? '<0.1%' : pct(percent)}</b>
                </li>
              ))}
          </ul>
        </div>
      )}
    </article>
  )
}

export function Breakdown({ s, rows, dest }: { s: Stats; rows: Bucket[]; dest: string }) {
  const groups = [
    ['On time', s.on_time, '#239f86'],
    ['Delayed', s.late, '#f5a33f'],
    ['Canceled', s.cancelled, '#e76173'],
    ['Diverted', s.diverted, '#8494ad'],
  ] as const
  return (
    <article className="card panel outcomes">
      <div className="panel-head">
        <h2>Flight outcomes</h2>
        <button className="text-link" onClick={() => downloadCSV(rows, dest)}>
          <Download size={15} />
          Export CSV
        </button>
      </div>
      <p className="panel-sub">All {num(s.flights)} scheduled flights</p>
      <div className="stack">
        {groups.map(([label, n, color]) => (
          <span
            key={label}
            style={{ width: pct((100 * n) / s.flights), background: color }}
            title={label + ' · ' + num(n)}
          />
        ))}
      </div>
      <ul>
        {groups.map(([label, n, color]) => (
          <li key={label}>
            <span style={{ background: color }} />
            {label}
            <b>{num(n)}</b>
            <small>{pct((100 * n) / s.flights)}</small>
          </li>
        ))}
      </ul>
    </article>
  )
}
