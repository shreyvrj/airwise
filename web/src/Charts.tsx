import { useLayoutEffect, useId, useRef, useState } from 'react'
import {
  AlarmClock,
  Ban,
  CircleCheck,
  PlaneTakeoff,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import {
  MIN_SAMPLE,
  clock,
  groupBy,
  hourRange,
  months,
  num,
  pct,
  type Bucket,
  type Stats,
} from './data'

type Point = { x: number; y: number }

// Limit each tangent at a change in direction. A smooth segment must never
// imply a better (or worse) observation than either of its endpoints.
function line(points: Point[]) {
  const slopes = points.slice(1).map((p, i) => p.y - points[i].y)
  const slope = (i: number) => {
    const a = slopes[i - 1] ?? slopes[i],
      b = slopes[i] ?? slopes[i - 1]
    return a * b > 0 ? (2 * a * b) / (a + b) : 0
  }
  return points
    .map(({ x, y }, i) => {
      if (i === 0) return `M${x},${y}`
      const prev = points[i - 1]
      const w = (x - prev.x) / 3
      const p1 = `${prev.x + w},${prev.y + slope(i - 1) / 3}`
      const p2 = `${x - w},${y - slope(i) / 3}`
      return `C${p1} ${p2} ${x},${y}`
    })
    .join(' ')
}

function Spark({ values }: { values: number[] }) {
  const id = useId()
  if (values.length < 2) return null
  const lo = Math.min(...values),
    hi = Math.max(...values)
  const points = values.map((v, i) => ({
    x: (i * 98) / (values.length - 1) + 2,
    y: hi === lo ? 18 : 31 - (26 * (v - lo)) / (hi - lo),
  }))
  const d = line(points)
  return (
    <svg className="spark" viewBox="0 0 104 42" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".22" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={d + ' L100,42 L2,42 Z'} fill={'url(#' + id + ')'} />
      <path d={d} stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx={100} cy={points.at(-1)!.y} r="3" fill="currentColor" stroke="white" />
    </svg>
  )
}

type Metric = {
  title: string
  value: string
  unit?: string
  sub: string
  icon: LucideIcon
  color: string
  trend: (s: Stats) => number | null
}
export function Metrics({ rows, s }: { rows: Bucket[]; s: Stats }) {
  const monthly = groupBy(rows, 'month')
  const trend = (monthly.length > 1 ? monthly : groupBy(rows, 'hour')).sort((a, b) => a.id - b.id)
  const metrics: Metric[] = [
    {
      title: 'Total flights',
      value: num(s.flights),
      sub: 'Scheduled departures',
      icon: PlaneTakeoff,
      color: 'blue',
      trend: (x) => x.flights,
    },
    {
      title: 'On-time rate',
      value: s.rate.toFixed(1),
      unit: '%',
      sub: num(s.on_time) + ' on-time arrivals',
      icon: CircleCheck,
      color: 'green',
      trend: (x) => x.rate,
    },
    {
      title: 'Avg. delay',
      value: s.avgDelay?.toFixed(1) ?? '—',
      unit: s.late ? 'min' : '',
      sub: num(s.late) + ' delayed flights',
      icon: AlarmClock,
      color: 'orange',
      trend: (x) => x.avgDelay,
    },
    {
      title: 'Cancellation rate',
      value: s.cancelRate.toFixed(2),
      unit: '%',
      sub: num(s.cancelled) + ' canceled flights',
      icon: Ban,
      color: 'red',
      trend: (x) => x.cancelRate,
    },
  ]
  return (
    <section className="metrics" aria-label="Flight statistics">
      {metrics.map(({ title, value, unit, sub, icon: Icon, color, trend: metric }) => (
        <article className={'card metric ' + color} key={title}>
          <h2>
            <span className="stat-icon">
              <Icon size={17} strokeWidth={2.1} />
            </span>
            {title}
          </h2>
          <div className="reading">
            <strong>
              {value}
              <span className={unit === 'min' ? 'minutes' : ''}>{unit}</span>
            </strong>
            <span title={monthly.length > 1 ? 'Monthly trend' : 'Hourly trend'}>
              <Spark values={trend.map(metric).filter((v) => v !== null)} />
            </span>
          </div>
          <p>{sub}</p>
        </article>
      ))}
    </section>
  )
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(200)
  useLayoutEffect(() => {
    setWidth(Math.max(200, ref.current!.getBoundingClientRect().width))
    const obs = new ResizeObserver((entries) =>
      setWidth(Math.max(200, entries[0].contentRect.width)),
    )
    obs.observe(ref.current!)
    return () => obs.disconnect()
  }, [])
  return { ref, width }
}

export function Trend({
  rows,
  s,
  axis,
  setAxis,
}: {
  rows: Bucket[]
  s: Stats
  axis: 'hour' | 'month'
  setAxis: (axis: 'hour' | 'month') => void
}) {
  const { ref, width } = useWidth()
  const [active, setActive] = useState<number | null>(null)
  const grad = useId()
  const data = groupBy(rows, axis).sort((a, b) => a.id - b.id)
  const label = (id: number) => (axis === 'hour' ? clock(id) : months[id - 1].slice(0, 3))
  const fullLabel = (id: number) => (axis === 'hour' ? hourRange(id) : months[id - 1])
  const best = data.filter((d) => d.flights >= MIN_SAMPLE).sort((a, b) => b.rate - a.rate)[0]
  const left = 43,
    right = 20,
    top = 14,
    bottom = 187
  const min = Math.min(...data.map((d) => d.rate))
  const lo = min >= 50 ? 40 : min >= 30 ? 20 : 0
  const grid = Array.from({ length: (100 - lo) / 20 + 1 }, (_, i) => 100 - i * 20)
  const y = (rate: number) => bottom - ((rate - lo) * (bottom - top)) / (100 - lo)
  const first = data[0].id,
    last = data.at(-1)!.id
  const x = (id: number) =>
    first === last
      ? (width + left - right) / 2
      : left + ((id - first) / (last - first)) * (width - left - right)
  const tickStep = Math.max(1, Math.ceil(((last - first) * 55) / (width - left - right)))
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => first + i).filter(
    (n, i) => n === last || (i % tickStep === 0 && last - n >= tickStep * 0.65),
  )
  const groups: Point[][] = []
  data.forEach(({ rate, id }, i) => {
    if (i === 0 || id !== data[i - 1].id + 1) groups.push([])
    groups.at(-1)!.push({ x: x(id), y: y(rate) })
  })
  const selected = data.find((d) => d.id === active)
  const detail = selected
    ? fullLabel(selected.id) +
      ' · ' +
      pct(selected.rate) +
      ' on time · ' +
      num(selected.flights) +
      ' flights' +
      (selected.flights < MIN_SAMPLE ? ' · Small sample' : '')
    : ''
  return (
    <article className="card trend panel">
      <div className="panel-head">
        <h2>On-time performance</h2>
        <div className="segments" aria-label="Group on-time performance">
          {(['hour', 'month'] as const).map((a) => (
            <button
              key={a}
              aria-pressed={a === axis}
              onClick={() => {
                setAxis(a)
                setActive(null)
              }}
            >
              {a === 'hour' ? 'By hour' : 'By month'}
            </button>
          ))}
        </div>
      </div>
      <div className="legend">
        <span className="chart-key">On-time rate</span>
        <span className="chart-key avg">Average · {pct(s.rate)}</span>
      </div>
      <div className="chart" ref={ref} onPointerLeave={() => setActive(null)}>
        <svg
          width={width}
          height={222}
          role="img"
          aria-label={'On-time arrivals by departure ' + axis}
        >
          <defs>
            <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#397afb" stopOpacity=".23" />
              <stop offset="100%" stopColor="#397afb" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {grid.map((v) => (
            <g key={v}>
              <text x={left - 10} y={y(v) + 4} textAnchor="end">
                {v}%
              </text>
              <line
                x1={left}
                x2={width - right}
                y1={y(v)}
                y2={y(v)}
                stroke="#e1e7f0"
                strokeDasharray={lo === v ? '' : '4 4'}
              />
            </g>
          ))}
          {ticks.map((t) => (
            <text key={t} x={x(t)} y={bottom + 24} textAnchor="middle">
              {label(t)}
            </text>
          ))}
          {groups.map((p, i) => (
            <path
              key={i}
              fill={'url(#' + grad + ')'}
              d={`${line(p)} L${p.at(-1)!.x},${bottom} L${p[0].x},${bottom} Z`}
            />
          ))}
          <line
            x1={left}
            x2={width - right}
            y1={y(s.rate)}
            y2={y(s.rate)}
            stroke="#8e9db6"
            strokeWidth="1.4"
            strokeDasharray="5 5"
          />
          {groups.map((p, i) => (
            <path
              key={i}
              d={line(p)}
              stroke="#2968e9"
              strokeWidth="2.8"
              fill="none"
              strokeLinecap="round"
            />
          ))}
          {selected && (
            <line
              x1={x(selected.id)}
              x2={x(selected.id)}
              y1={top}
              y2={bottom}
              stroke="#7399d7"
              strokeDasharray="3 3"
            />
          )}
          {data.map((d) => (
            <circle
              key={d.id}
              cx={x(d.id)}
              cy={y(d.rate)}
              r={active === d.id ? 5 : 3.2}
              fill={d.id === active ? '#2968e9' : '#fff'}
              stroke="#2968e9"
              strokeWidth="2"
            />
          ))}
        </svg>
        {data.map((d) => (
          <button
            key={d.id}
            className="point"
            aria-label={
              fullLabel(d.id) +
              ', ' +
              pct(d.rate) +
              ' on time, ' +
              num(d.flights) +
              (d.flights === 1 ? ' flight' : ' flights') +
              (d.flights < MIN_SAMPLE ? ', small sample' : '')
            }
            style={{
              left: x(d.id),
              width: Math.min(65, (width - left - right) / (last - first || 1)),
            }}
            onFocus={() => setActive(d.id)}
            onBlur={() => setActive(null)}
            onPointerEnter={() => setActive(d.id)}
            onClick={() => setActive(d.id)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setActive(null)
            }}
          />
        ))}
        {selected && (
          <div
            className="tooltip"
            role="tooltip"
            style={{
              left: Math.max(85, Math.min(width - 85, x(selected.id))),
              top: y(selected.rate) > 93 ? y(selected.rate) - 86 : y(selected.rate) + 13,
            }}
          >
            <b>{fullLabel(selected.id)}</b>
            <span>{pct(selected.rate)} on time</span>
            <span>
              {num(selected.flights)} {selected.flights === 1 ? 'flight' : 'flights'}{' '}
              {selected.flights < MIN_SAMPLE ? ' · Low sample' : ''}
            </span>
          </div>
        )}
        <span className="sr-only" aria-live="polite">
          {detail}
        </span>
      </div>
      <div className="insight">
        <TrendingUp size={18} />
        {best && data.length > 1 ? (
          <span>
            <strong>{fullLabel(best.id)}</strong> had the highest on-time rate at{' '}
            <strong>{pct(best.rate)}</strong> across {num(best.flights)} flights
            {data.some((d) => d.flights < MIN_SAMPLE) ? ' (30-flight minimum)' : ''}.
          </span>
        ) : (
          <span>
            {data.length === 1
              ? 'One ' + axis + ' in this selection.'
              : 'No ' + axis + ' had at least ' + MIN_SAMPLE + ' flights.'}{' '}
            Try a broader filter to compare.
          </span>
        )}
      </div>
    </article>
  )
}
