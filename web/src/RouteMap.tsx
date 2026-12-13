import { useState, type MouseEvent } from 'react'
import coordinates from './airports.json'
import { num, type Catalog } from './data'

type Position = { x: number; y: number }
type Props = {
  catalog: Catalog
  destinations: string[]
  select?: (airport: string) => void
}

// The base map uses the same equirectangular projection, compressed vertically
// for the wide header. The curves represent scheduled connections.
const points = new Map<string, Position>(
  Object.entries(coordinates).map(([code, [longitude, latitude]]) => [
    code,
    { x: (longitude + 145) * 9.1, y: (53 - latitude) * 6.25 },
  ]),
)
const origin = points.get('MCO')!
const originLabel = { x: origin.x + 32, y: origin.y + 12 }

function arc(end: Position) {
  const dx = end.x - origin.x
  const dy = end.y - origin.y
  const bend = Math.min(114, Math.hypot(dx, dy) * 0.29)
  const cx = origin.x + dx / 2 + (dx < 0 ? -dy : dy) * 0.18
  const cy = Math.max(-12, origin.y + dy / 2 - bend)
  return `M${origin.x},${origin.y} Q${cx},${cy} ${end.x},${end.y}`
}

// Keep labels clear of the busiest corridors. All airports remain in the picker.
const labels: Record<string, [number, number]> = {
  SEA: [-29, -2],
  LAX: [-28, 9],
  DEN: [-6, -21],
  DFW: [-46, 11],
  ORD: [-11, -37],
  ATL: [-26, 43],
  JFK: [43, 14],
  SJU: [-36, -9],
}

function labelOffset(code: string, p: Position) {
  if (labels[code]) return labels[code]
  if (p.x > 700) return [-36, -9]
  if (p.y > origin.y) return [-53, 20]
  if (p.x > origin.x - 22 || (p.x > origin.x - 45 && p.y < 110)) return [32, -11]
  return [-26, p.y < 78 ? -16 : 13]
}

// Place selected airports first. In dense areas, move the second label or
// drop a nearby shortcut so the two options can still be read side by side.
function placeLabel(code: string, selected: boolean, occupied: Position[]) {
  const point = points.get(code)!
  const [dx, dy] = labelOffset(code, point)
  const preferred = { x: point.x + dx, y: Math.max(24, Math.min(205, point.y + dy)) }
  const candidates = [preferred]
  if (selected) {
    for (const offset of [-48, 48, -96, 96]) {
      const y = preferred.y + offset
      if (y >= 24 && y <= 205) candidates.push({ x: preferred.x, y })
    }
  }
  return candidates.find((p) =>
    occupied.every((l) => Math.abs(l.x - p.x) >= 70 || Math.abs(l.y - p.y) >= 46),
  )
}

function locationStyle({ x, y }: Position) {
  return { left: x / 8 + '%', top: y / 2.34 + '%' }
}

function layoutLabels(priority: string[]) {
  const placed = new Map<string, Position>()
  const occupied = [originLabel]
  for (const code of new Set([...priority, ...Object.keys(labels)])) {
    const p = placeLabel(code, priority.includes(code), occupied)
    if (p) {
      occupied.push(p)
      placed.set(code, p)
    }
  }
  // Keep tab order fixed as the focused route changes.
  return [...placed].sort((a, b) => points.get(a[0])!.x - points.get(b[0])!.x)
}

export function RouteMap({ catalog, destinations, select }: Props) {
  const [hovered, setHovered] = useState('')
  const chosen = [...new Set(destinations.filter((d) => points.has(d)))]
  const active = hovered && select ? [hovered] : chosen
  const hasSelection = active.length > 0
  const routes = catalog.destinations.filter((d) => points.has(d.code))
  const description = chosen.length
    ? `Flights from Orlando (MCO) to ${chosen.join(' and ')} in ${catalog.year}`
    : `Flights from Orlando (MCO) to ${routes.length} destinations in ${catalog.year}`
  const labelList = layoutLabels([...chosen, ...active])
  const maxFlights = Math.max(...routes.map((r) => r.flights), 1)
  const routeColor = (code: string) =>
    destinations[1] === code && destinations[0] !== code ? 'var(--secondary)' : 'var(--accent)'

  // Nearby airports such as JFK and LGA share a hit area. Resolve it by
  // distance in screen pixels so draw order never decides which one wins.
  function nearest(event: MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    let distance = 10
    let closest = ''
    for (const { code } of routes) {
      const p = points.get(code)!
      const d = Math.hypot(x - (p.x * rect.width) / 800, y - (p.y * rect.height) / 234)
      if (d < distance) {
        closest = code
        distance = d
      }
    }
    return closest
  }
  function toggle(code: string) {
    if (!code) return
    setHovered('')
    select?.(chosen.includes(code) ? 'ALL' : code)
  }

  return (
    <div className="route-map" role="group" aria-label="Orlando route map">
      <svg
        className="routes"
        role="img"
        aria-label={description}
        viewBox="0 0 800 234"
        preserveAspectRatio="none"
        style={{ cursor: hovered && select ? 'pointer' : undefined }}
        onPointerMove={(e) => {
          if (select && e.pointerType === 'mouse') setHovered(nearest(e))
        }}
        onPointerLeave={() => setHovered('')}
        onClick={select ? (e) => toggle(nearest(e)) : undefined}
      >
        <g className={hasSelection ? 'context-routes faint' : 'context-routes'}>
          {routes.map(({ code, flights }) => {
            const end = points.get(code)!
            const prominent = code in labels
            return (
              <g key={code}>
                <path
                  d={arc(end)}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={prominent ? 1.25 : 0.8}
                  opacity={prominent ? 0.86 : 0.08 + 0.24 * Math.sqrt(flights / maxFlights)}
                />
                <circle
                  data-code={code}
                  cx={end.x}
                  cy={end.y}
                  r={prominent ? 3.2 : 1.65}
                  fill={prominent ? 'var(--accent)' : '#e5af66'}
                  opacity={prominent ? 1 : 0.67}
                />
              </g>
            )
          })}
        </g>
        {labelList.map(([code, p]) => {
          const end = points.get(code)!
          if (Math.hypot(end.x - p.x, end.y - p.y) < 36) return null
          return (
            <path
              key={code}
              className="label-leader"
              d={`M${end.x},${end.y} L${p.x},${p.y}`}
              pathLength="100"
              strokeDasharray="0 14 48 38"
            />
          )
        })}
        {active.map((code) => {
          const end = points.get(code)!
          return (
            <g className="route-focus" key={code} style={{ color: routeColor(code) }}>
              <path d={arc(end)} fill="none" stroke="currentColor" strokeWidth="2" pathLength="1" />
              <circle
                cx={end.x}
                cy={end.y}
                r="5"
                fill="currentColor"
                stroke="var(--sea)"
                strokeWidth="1.8"
              />
            </g>
          )
        })}
        <circle
          cx={origin.x}
          cy={origin.y}
          r="10"
          fill="var(--sea)"
          stroke="var(--accent)"
          strokeWidth="1.2"
        />
        <circle cx={origin.x} cy={origin.y} r="5.5" fill="var(--accent)" />
      </svg>
      <span className="origin" style={locationStyle(originLabel)}>
        MCO
      </span>
      {labelList.map(([code, p]) => {
        const dest = routes.find((r) => r.code === code)
        if (!dest) return null
        const highlighted = active.includes(code)
        const style = {
          ...locationStyle(p),
          color: highlighted ? routeColor(code) : undefined,
        }
        const title = `${dest.city} (${code}) · ${num(dest.flights)} flights in ${catalog.year}`
        const shortcut = code in labels || chosen.includes(code)
        return select && shortcut ? (
          <button
            key={code}
            style={style}
            className="map-label"
            data-airport={code}
            data-highlight={highlighted}
            title={title}
            aria-label={`${code} flights to ${dest.city}`}
            aria-pressed={chosen.includes(code)}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setHovered(code)
            }}
            onPointerLeave={() => setHovered('')}
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) setHovered(code)
            }}
            onBlur={() => setHovered('')}
            onClick={() => toggle(code)}
          >
            {code}
          </button>
        ) : (
          <span
            key={code}
            style={style}
            className="map-label"
            data-airport={code}
            data-highlight={highlighted}
          >
            {code}
          </span>
        )
      })}
    </div>
  )
}
