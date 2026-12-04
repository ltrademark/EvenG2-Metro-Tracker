import { pxTruncate } from '@evenrealities/pretext'
import { ICON_GPS, ICON_PINNED, LOGO } from './icons.js'

// Backend for the MetroTracker Dashboard Widget. The Even app polls this with the
// station the phone app saved, and gets back finished display strings: widget
// bindings can't filter, sort or format, so all of that happens here.

interface TrainRaw {
  Line: string
  DestinationName: string
  Min: string
  Car: string
  Group: string
  LocationCode: string
  LocationName: string
}

// Transfer stations have one code per platform level.
const TOGETHER: Record<string, string> = {
  A01: 'C01', C01: 'A01',
  B01: 'F01', F01: 'B01',
  B06: 'E06', E06: 'B06',
  D03: 'F03', F03: 'D03',
}

// Each column is its own text container in layout.json, in the glasses timetable
// order, so the columns line up without padding. The destination widths here
// match those containers, less a margin so a long name never wraps.
const CARD_DEST_W = 214 - 12
const EXPANDED_DEST_W = 374 - 12
const TITLE_W = 267
const MAX_ROWS = 7

function minToNum(min: string): number {
  if (min === 'ARR') return 0
  if (min === 'BRD') return 0.5
  const n = parseInt(min, 10)
  return isNaN(n) ? 999 : n
}

function column(header: string, cells: string[]): string {
  return [header, ...cells].join('\n')
}

// Station names change about never, so one lookup per warm instance is plenty.
let names: Promise<Map<string, string>> | null = null
function stationNames(): Promise<Map<string, string>> {
  names ??= fetch('https://api.wmata.com/Rail.svc/json/jStations', {
    headers: { api_key: process.env.WMATA_API_KEY ?? '' },
    signal: AbortSignal.timeout(8_000),
  })
    .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((d: { Stations: { Code: string; Name: string }[] }) => new Map(d.Stations.map(s => [s.Code, s.Name])))
    .catch(() => {
      names = null
      return new Map()
    })
  return names
}

function json(body: unknown, status: number, cacheSeconds: number): Response {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': cacheSeconds
        ? `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds}`
        : 'no-store',
    },
  })
}

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  const station = params.get('station') ?? ''
  const mode = params.get('mode') === 'pinned' ? 'pinned' : 'gps'
  if (!/^[A-N]\d{2}$/.test(station)) return json({ error: 'station must be a WMATA station code' }, 400, 0)

  console.log(`station=${station} mode=${mode}`)
  const codes = [station, TOGETHER[station]].filter(Boolean).join(',')
  let trains: TrainRaw[]
  try {
    const res = await fetch(`https://api.wmata.com/StationPrediction.svc/json/GetPrediction/${codes}`, {
      headers: { api_key: process.env.WMATA_API_KEY ?? '' },
      signal: AbortSignal.timeout(8_000),
    })
    if (!res.ok) return json({ error: `WMATA responded ${res.status}` }, 502, 0)
    trains = ((await res.json()) as { Trains: TrainRaw[] }).Trains ?? []
  } catch {
    return json({ error: 'WMATA unreachable' }, 502, 0)
  }

  const seen = new Set<string>()
  const upcoming = trains
    .filter(t => t.Line && t.Line !== '--' && t.DestinationName && t.Min)
    .filter(t => {
      const key = `${t.Line}|${t.DestinationName}|${t.Min}|${t.Group}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => minToNum(a.Min) - minToNum(b.Min))
    .slice(0, MAX_ROWS)

  const name = (await stationNames()).get(station) ?? trains.find(t => t.LocationCode === station)?.LocationName ?? station
  const dest = (w: number) =>
    upcoming.length ? upcoming.map(t => pxTruncate(t.DestinationName.toUpperCase(), w)) : ['No trains predicted']

  // 30s at the CDN: every widget watching the same station shares one WMATA call,
  // so the daily WMATA quota scales with stations watched, not with users.
  return json(
    {
      title: pxTruncate(name, TITLE_W),
      icon: mode === 'pinned' ? ICON_PINNED : ICON_GPS,
      logo: LOGO,
      lane: column('LANE', upcoming.map(t => t.Line)),
      car: column('CAR', upcoming.map(t => t.Car || '-')),
      cardDest: column('DESTINATION', dest(CARD_DEST_W)),
      expandedDest: column('DESTINATION', dest(EXPANDED_DEST_W)),
      min: column('MIN', upcoming.map(t => t.Min)),
    },
    200,
    30,
  )
}
