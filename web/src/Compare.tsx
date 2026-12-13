import { ArrowRightLeft, CircleAlert, TrendingUp } from 'lucide-react'
import { FilterBar } from './Filters'
import {
  filterBuckets,
  MIN_SAMPLE,
  num,
  pct,
  summarize,
  type Catalog,
  type Filters,
  type Stats,
} from './data'
import { useRoute } from './hooks'

type Pair = [Filters, Filters]
type Tolerance = { buffer: number; setBuffer: (n: number) => void }
type Props = Tolerance & { catalog: Catalog; pair: Pair; onChange: (pair: Pair) => void }

const thresholds = { 15: 'on_time', 30: 'under_30', 60: 'under_60', 120: 'under_120' } as const

function Summary({ a, b, buffer, setBuffer }: Tolerance & { a: Stats; b: Stats }) {
  if (!a.flights || !b.flights)
    return (
      <div className="empty card" role="status">
        <h2>
          No flights for option {!a.flights && !b.flights ? 'A or B' : !a.flights ? 'A' : 'B'}
        </h2>
        <p>Try another departure time, travel month, or airline.</p>
      </div>
    )
  const key = thresholds[buffer as keyof typeof thresholds]
  const rate = (s: Stats) => (100 * s[key]) / s.flights
  const diff = rate(a) - rate(b)
  const small = Math.min(a.flights, b.flights) < MIN_SAMPLE
  const rows: [string, (s: Stats) => string][] = [
    ['Scheduled flights', (s) => num(s.flights)],
    ['On time (<15 min)', (s) => num(s.on_time)],
    ['Delayed arrivals', (s) => num(s.late)],
    ['Avg. delay', (s) => (s.avgDelay === null ? '—' : s.avgDelay.toFixed(1) + ' min')],
    ['Cancellation rate', (s) => s.cancelRate.toFixed(2) + '%'],
    ['Diversions', (s) => num(s.diverted)],
  ]
  return (
    <section className="card panel comparison" aria-live="polite">
      <div className="buffer">
        <div>
          <h2>Arrival buffer</h2>
          <p className="panel-sub">
            Share arriving less than {buffer} minutes late, including early arrivals.
          </p>
        </div>
        <div className="segments">
          {[15, 30, 60, 120].map((n) => (
            <button key={n} aria-pressed={buffer === n} onClick={() => setBuffer(n)}>
              {n} min
            </button>
          ))}
        </div>
      </div>
      <div className={'insight' + (small ? ' warn' : '')}>
        {small ? <CircleAlert size={20} /> : <TrendingUp size={20} />}
        <span>
          {small ? (
            'Small sample. At least one option has fewer than 30 flights.'
          ) : Math.abs(diff) < 0.05 ? (
            'The two rates are within 0.05 percentage points of each other.'
          ) : (
            <>
              Option <b>{diff > 0 ? 'A' : 'B'}</b> met the cutoff more often. The difference was{' '}
              <b>{Math.abs(diff).toFixed(1)} percentage points</b>.
            </>
          )}
        </span>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">2025 results</th>
            <th scope="col">Option A</th>
            <th scope="col">Option B</th>
          </tr>
        </thead>
        <tbody>
          <tr className="rate-row">
            <th scope="row">{buffer === 15 ? 'On-time rate' : 'Under ' + buffer + ' min late'}</th>
            {[a, b].map((s, i) => (
              <td key={i}>
                {pct(rate(s))}
                <span className="track">
                  <span style={{ width: pct(rate(s)) }} />
                </span>
              </td>
            ))}
          </tr>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{value(a)}</td>
              <td>{value(b)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">
        Compare the same route and month to reduce the influence of seasonality and route mix.
      </p>
    </section>
  )
}

export function Compare({ catalog, pair, onChange, buffer, setBuffer }: Props) {
  const a = useRoute(pair[0].dest, catalog.revision),
    b = useRoute(pair[1].dest, catalog.revision)
  return (
    <div className="compare-view">
      <section className="pair">
        {pair.map((f, i) => (
          <div key={i} className="card option">
            <h2>
              <i>{i ? 'B' : 'A'}</i>Option {i ? 'B' : 'A'}
            </h2>
            <FilterBar
              compact
              catalog={catalog}
              filters={f}
              onChange={(v) => onChange(i ? [pair[0], v] : [v, pair[1]])}
            />
          </div>
        ))}
        <button
          className="swap"
          aria-label="Swap options"
          title="Swap options"
          onClick={() => onChange([pair[1], pair[0]])}
        >
          <ArrowRightLeft size={17} />
        </button>
      </section>
      {a.error || b.error ? (
        <div className="empty card" role="alert">
          <h2>Couldn’t load the comparison</h2>
          <button
            className="text-link"
            onClick={() => {
              a.retry()
              b.retry()
            }}
          >
            Retry
          </button>
        </div>
      ) : a.rows && b.rows ? (
        <Summary
          buffer={buffer}
          setBuffer={setBuffer}
          a={summarize(filterBuckets(a.rows, pair[0]))}
          b={summarize(filterBuckets(b.rows, pair[1]))}
        />
      ) : (
        <p role="status">Loading comparison…</p>
      )}
    </div>
  )
}
