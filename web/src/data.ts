export const SOURCE =
  'https://transtats.bts.gov/TableInfo.asp?QO_fu146_anzr=b0-gvzr&V0s1_b0yB=D&gnoyr_VQ=FGJ'
export const REPO = 'https://github.com/shreyvrj/airwise'
export const MIN_SAMPLE = 30
export const names: Record<string, string> = {
  AA: 'American',
  AS: 'Alaska',
  B6: 'JetBlue',
  DL: 'Delta',
  F9: 'Frontier',
  G4: 'Allegiant',
  MQ: 'Envoy Air',
  NK: 'Spirit',
  UA: 'United',
  WN: 'Southwest',
  YX: 'Republic',
}
export const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
export const periods = [
  { id: 'early', label: 'Early morning', start: 0, end: 8, range: 'Before 8 AM' },
  { id: 'morning', label: 'Morning', start: 8, end: 12, range: '8 AM – noon' },
  { id: 'afternoon', label: 'Afternoon', start: 12, end: 17, range: 'Noon – 5 PM' },
  { id: 'evening', label: 'Evening', start: 17, end: 21, range: '5 PM – 9 PM' },
  { id: 'night', label: 'Night', start: 21, end: 24, range: '9 PM – midnight' },
]
export const causes = [
  ['late_aircraft_min', 'Late aircraft', 'var(--accent)'],
  ['carrier_min', 'Airline operations', 'var(--secondary)'],
  ['nas_min', 'Airspace & traffic', 'var(--good)'],
  ['weather_min', 'Extreme weather', 'var(--bad)'],
  ['security_min', 'Security', 'var(--quiet)'],
] as const
const counts = [
  'flights',
  'on_time',
  'late',
  'cancelled',
  'diverted',
  'under_30',
  'under_60',
  'under_120',
  ...causes.map((c) => c[0]),
] as const
type Counts = Record<(typeof counts)[number], number>
export type Bucket = Counts & { carrier: string; month: number; hour: number }
export type Destination = { code: string; city: string; flights: number; carriers: string[] }
export type Catalog = {
  revision: string
  year: number
  origin: string
  destinations: Destination[]
  flights: number
}
export type Report = { revision: string; route: string; buckets: Bucket[] }
export type Filters = { dest: string; airline: string; month: string; time: string }
export type View = {
  overview: Filters
  compare?: [Filters, Filters]
  axis: 'hour' | 'month'
  buffer: number
}
export const empty: Filters = { dest: 'ALL', airline: '', month: '', time: '' }
export const num = (n: number) => n.toLocaleString('en-US')
export const pct = (n: number) => n.toFixed(1) + '%'
export const clock = (hour: number) => (hour % 12 || 12) + (hour % 24 < 12 ? ' AM' : ' PM')
export const hourRange = (hour: number) => clock(hour) + ' – ' + clock(hour + 1)

export function airlineCodes(catalog: Catalog, dest: string) {
  const list = catalog.destinations.find((d) => d.code === dest)?.carriers ?? [
    ...new Set(catalog.destinations.flatMap((d) => d.carriers)),
  ]
  return [...list].sort((a, b) => names[a].localeCompare(names[b]))
}

export function parseView(catalog: Catalog, query: string): View {
  const params = new URLSearchParams(query)
  function read(prefix: string): Filters {
    const get = (key: string) => params.get(prefix + key) || ''
    const dest = catalog.destinations.find((d) => d.code === get('dest'))?.code || 'ALL'
    return {
      dest,
      airline: airlineCodes(catalog, dest).includes(get('airline')) ? get('airline') : '',
      month: /^([1-9]|1[012])$/.test(get('month')) ? get('month') : '',
      time: periods.find((p) => p.id === get('time'))?.id || '',
    }
  }
  const buffer = Number(params.get('buffer'))
  return {
    overview: read(''),
    axis: params.get('chart') === 'month' ? 'month' : 'hour',
    buffer: [30, 60, 120].includes(buffer) ? buffer : 15,
    compare: params.get('view') === 'compare' ? [read('a_'), read('b_')] : undefined,
  }
}

export function viewUrl(view: View) {
  const url = new URL(window.location.pathname, window.location.origin)
  function append(f: Filters, prefix: string) {
    for (const key of Object.keys(empty) as (keyof Filters)[])
      if (f[key] !== empty[key]) url.searchParams.set(prefix + key, f[key])
  }
  append(view.overview, '')
  if (view.axis === 'month') url.searchParams.set('chart', 'month')
  if (view.compare) {
    if (view.buffer !== 15) url.searchParams.set('buffer', String(view.buffer))
    url.searchParams.set('view', 'compare')
    append(view.compare[0], 'a_')
    append(view.compare[1], 'b_')
  }
  return url
}

export function filterBuckets(buckets: Bucket[], f: Filters) {
  const time = periods.find((p) => p.id === f.time)
  return buckets.filter(
    (row) =>
      (!f.airline || f.airline === row.carrier) &&
      (!f.month || Number(f.month) === row.month) &&
      (!time || (row.hour >= time.start && row.hour < time.end)),
  )
}

export function summarize(buckets: Bucket[]) {
  const s = Object.fromEntries(counts.map((key) => [key, 0])) as Counts
  for (const row of buckets) for (const key of counts) s[key] += row[key]
  const delay = causes.reduce((n, [key]) => n + s[key], 0)
  return {
    ...s,
    delay,
    rate: (100 * s.on_time) / (s.flights || 1),
    cancelRate: (100 * s.cancelled) / (s.flights || 1),
    avgDelay: s.late ? delay / s.late : null,
  }
}
export type Stats = ReturnType<typeof summarize>

export function groupBy<T extends 'hour' | 'month' | 'carrier'>(buckets: Bucket[], key: T) {
  const groups = new Map<Bucket[T], Bucket[]>()
  for (const row of buckets) {
    const k = row[key]
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(row)
  }
  return Array.from(groups, ([id, rows]) => ({ id, ...summarize(rows) }))
}

export function ranking(buckets: Bucket[]) {
  return groupBy(buckets, 'carrier').sort(
    (a, b) =>
      Number(b.flights >= MIN_SAMPLE) - Number(a.flights >= MIN_SAMPLE) ||
      b.rate - a.rate ||
      b.flights - a.flights,
  )
}

export function downloadCSV(rows: Bucket[], dest: string) {
  const csv = [
    ['origin', 'destination', 'carrier', 'month', 'departure_hour_et', ...counts],
    ...rows.map((row) => [
      'MCO',
      dest,
      row.carrier,
      row.month,
      row.hour,
      ...counts.map((k) => row[k]),
    ]),
  ]
    .map((line) => line.join(','))
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = 'airwise-mco-' + dest.toLowerCase() + '-2025.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export async function load<T>(path: string): Promise<T> {
  const res = await fetch('./api/' + path + '.json')
  if (!res.ok) throw new Error('Unable to load flight data')
  return res.json()
}
