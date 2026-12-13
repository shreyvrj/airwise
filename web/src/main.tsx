import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRightLeft,
  BookOpen,
  CalendarDays,
  Check,
  ChartNoAxesCombined,
  CircleAlert,
  Code2,
  ExternalLink,
  Link2,
  MapPin,
  PlaneTakeoff,
  RotateCcw,
} from 'lucide-react'
import {
  airlineCodes,
  empty,
  filterBuckets,
  load,
  MIN_SAMPLE,
  parseView,
  REPO,
  SOURCE,
  summarize,
  viewUrl,
  type Catalog,
  type Filters,
  type View,
} from './data'
import { useRoute } from './hooks'
import { FilterBar } from './Filters'
import { AirlineList, Breakdown, Delays } from './Breakdowns'
import { Metrics, Trend } from './Charts'
import { Compare } from './Compare'
import { Guide, Modal } from './Modal'
import './style.css'

function Header({
  compare,
  navigate,
  guide,
}: {
  compare: boolean
  navigate: (compare: boolean) => void
  guide: () => void
}) {
  const [share, setShare] = useState<'idle' | 'done' | 'fallback'>('idle')
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href)
      setShare('done')
      setTimeout(() => setShare('idle'), 2000)
    } catch {
      setShare('fallback')
    }
  }
  return (
    <header>
      <div className="shell top">
        <a href="./" className="brand">
          <img src="./airwise.svg" width={35} height={35} alt="" />
          Airwise
        </a>
        <nav aria-label="Main">
          <button aria-current={!compare ? 'page' : undefined} onClick={() => navigate(false)}>
            <ChartNoAxesCombined size={17} />
            Overview
          </button>
          <button aria-current={compare ? 'page' : undefined} onClick={() => navigate(true)}>
            <ArrowRightLeft size={16} />
            Compare
          </button>
          <button onClick={guide}>
            <BookOpen size={16} />
            Data guide
          </button>
        </nav>
        <div className="tools">
          <button className="share" onClick={copy} aria-label="Share view" aria-live="polite">
            {share === 'done' ? (
              <>
                <Check size={16} />
                Copied
              </>
            ) : (
              <>
                <Link2 size={17} />
                Share<span> view</span>
              </>
            )}
          </button>
          <a
            className="source"
            href={REPO}
            target="_blank"
            rel="noreferrer"
            aria-label="View source on GitHub"
            title="View source on GitHub"
          >
            <Code2 size={21} />
          </a>
        </div>
        {share === 'fallback' && (
          <Modal title="Share this view" close={() => setShare('idle')}>
            <input
              className="copy-url"
              readOnly
              value={location.href}
              aria-label="Link to this view"
              onFocus={(e) => e.currentTarget.select()}
            />
          </Modal>
        )}
      </div>
    </header>
  )
}

function Results({
  catalog,
  view,
  update,
}: {
  catalog: Catalog
  view: View
  update: (v: View) => void
}) {
  const filters = view.overview
  const change = (overview: Filters) => update({ ...view, overview })
  const { rows, error, retry } = useRoute(filters.dest, catalog.revision)
  if (error)
    return (
      <div className="card empty" role="alert">
        <h2>Couldn’t load this route</h2>
        <p>Check your connection or refresh the page.</p>
        <button className="text-link" onClick={retry}>
          Retry
        </button>
      </div>
    )
  if (!rows)
    return (
      <p className="loading" role="status">
        Loading flight records…
      </p>
    )
  const selection = filterBuckets(rows, filters)
  const s = summarize(selection)
  if (!s.flights)
    return (
      <div className="card empty" role="status">
        <PlaneTakeoff size={30} />
        <h2>No flights for these filters</h2>
        <p>Try another airline, departure time, or travel month.</p>
        <button className="text-link" onClick={() => change({ ...empty, dest: filters.dest })}>
          <RotateCcw size={14} />
          Reset route filters
        </button>
      </div>
    )
  return (
    <>
      <span className="sr-only" aria-live="polite">
        {s.flights} scheduled flights
      </span>
      {s.flights < MIN_SAMPLE && (
        <div className="insight warn">
          <CircleAlert size={18} />
          Small sample. Only {s.flights} {s.flights === 1 ? 'flight matches' : 'flights match'}{' '}
          these filters.
        </div>
      )}
      <Metrics rows={selection} s={s} />
      <section className="performance">
        <Trend
          rows={selection}
          s={s}
          axis={view.axis}
          setAxis={(axis) => update({ ...view, axis })}
        />
        <AirlineList
          rows={filterBuckets(rows, { ...filters, airline: '' })}
          selected={filters.airline}
          onSelect={(code) => change({ ...filters, airline: code === filters.airline ? '' : code })}
        />
      </section>
      <section className="breakdowns">
        <Delays s={s} />
        <Breakdown s={s} rows={selection} dest={filters.dest} />
      </section>
    </>
  )
}

function Dashboard({ catalog }: { catalog: Catalog }) {
  const [view, setView] = useState(() => parseView(catalog, location.search))
  const [guide, setGuide] = useState(false)
  const { overview, compare } = view
  useEffect(() => {
    const pop = () => setView(parseView(catalog, location.search))
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [catalog])
  function update(next: View) {
    const url = viewUrl(next)
    if (url.href !== location.href) history.pushState(null, '', url)
    setView(next)
  }
  function navigate(wantCompare: boolean) {
    if (wantCompare === Boolean(compare)) return
    if (!wantCompare) {
      update({ ...view, compare: undefined, buffer: 15 })
      return
    }
    const early = { ...overview, time: overview.time || 'early' }
    const later = { ...overview, time: early.time === 'evening' ? 'early' : 'evening' }
    update({ ...view, compare: [early, later] })
  }
  const change = (f: Filters) => update({ ...view, overview: f })
  return (
    <>
      <Header compare={!!compare} navigate={navigate} guide={() => setGuide(true)} />
      <main className="shell">
        <div className="hero-group card">
          <section className="hero">
            <div className="hero-copy">
              <div className="eyebrow">
                <PlaneTakeoff size={16} strokeWidth={2.3} /> Orlando International <span>MCO</span>
              </div>
              <h1>{compare ? 'Compare flights' : 'Flight reliability'}</h1>
              <div className="meta">
                <span>
                  <CalendarDays size={15} />
                  Jan – Dec {catalog.year}
                </span>
                <i />
                <span>
                  <MapPin size={15} />
                  {catalog.destinations.length} destinations
                </span>
                <i />
                <span>{airlineCodes(catalog, 'ALL').length} airlines</span>
              </div>
            </div>
          </section>
          {!compare && <FilterBar catalog={catalog} filters={overview} onChange={change} />}
        </div>
        {compare ? (
          <Compare
            catalog={catalog}
            pair={compare}
            buffer={view.buffer}
            setBuffer={(buffer) => update({ ...view, buffer })}
            onChange={(pair) => update({ ...view, compare: pair })}
          />
        ) : (
          <Results catalog={catalog} view={view} update={update} />
        )}
      </main>
      <footer className="shell">
        <a href={SOURCE} target="_blank" rel="noreferrer">
          U.S. Bureau of Transportation Statistics <ExternalLink size={13} />
        </a>
        <span>
          2025 historical data <i /> Departure times in ET
        </span>
      </footer>
      {guide && <Guide close={() => setGuide(false)} />}
    </>
  )
}

function App() {
  const [catalog, setCatalog] = useState<Catalog>()
  const [error, setError] = useState(false)
  useEffect(() => {
    let valid = true
    load<Catalog>('catalog').then(
      (data) => {
        if (valid) setCatalog(data)
      },
      () => {
        if (valid) setError(true)
      },
    )
    return () => {
      valid = false
    }
  }, [])
  if (error)
    return (
      <main className="empty" role="alert">
        <h1>Flight data unavailable</h1>
        <button className="text-link" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    )
  return catalog ? (
    <Dashboard catalog={catalog} />
  ) : (
    <p className="loading" role="status">
      Loading Airwise…
    </p>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
