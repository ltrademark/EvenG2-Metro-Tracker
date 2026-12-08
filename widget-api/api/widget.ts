import { getTextWidth, pxTruncate } from '@evenrealities/pretext'
import { ICON_ALERTS, ICON_FAVOURITE, ICON_GPS, ICON_PINNED, LOGO } from './icons.js'

// Backend for the MetroTracker Dashboard Widget. The Even app polls this with the
// settings the phone app saved, and gets back finished display strings: widget
// bindings can't filter, sort or format, so all of that happens here.
//
// One layout serves every view, so every response fills every field. The table
// columns and the full-width message area overlap, and whichever isn't in use
// is sent empty.

interface TrainRaw {
  Line: string
  DestinationName: string
  Min: string
  Car: string
  Group: string
  LocationCode: string
  LocationName: string
}

interface IncidentRaw {
  Description: string
}

type View = 'location' | 'favourite' | 'alerts'

// Transfer stations have one code per platform level.
const TOGETHER: Record<string, string> = {
  A01: 'C01', C01: 'A01',
  B01: 'F01', F01: 'B01',
  B06: 'E06', E06: 'B06',
  D03: 'F03', F03: 'D03',
}

// Each column is its own text container in layout.json, in the glasses timetable
// order, so the columns line up without padding. The widths here match those
// containers, less a margin so a long line never wraps on the glasses.
const MARGIN = 12
const CARD_DEST_W = 214 - MARGIN
const EXPANDED_DEST_W = 374 - MARGIN
const CARD_TITLE_W = 267
const EXPANDED_TITLE_W = 483
// The glasses wrap long lines a few percent earlier than the font measurement
// predicts (a 515px line wrapped in a 528px box), so full-width text keeps a
// proportional margin rather than a fixed one.
const fit = (w: number) => Math.floor(w * 0.95) - 4
const CARD_BODY_W = fit(320)
const EXPANDED_BODY_W = fit(528)
// The table and message area stop one line short of the bottom, which holds the
// last-updated stamp.
const BODY_LINES = 7
const MAX_ROWS = 6
const CARD_FOOTER_W = 332
const EXPANDED_FOOTER_W = 544
// Refreshed text containers take 512 bytes at most.
const MAX_BYTES = 500

const LOCATION_PREFIX = 'Last Station: '
const STATION_CODE = /^[A-N]\d{2}$/

const wmata = (path: string) =>
  fetch(`https://api.wmata.com/${path}`, {
    headers: { api_key: process.env.WMATA_API_KEY ?? '' },
    signal: AbortSignal.timeout(8_000),
  })

function minToNum(min: string): number {
  if (min === 'ARR') return 0
  if (min === 'BRD') return 0.5
  const n = parseInt(min, 10)
  return isNaN(n) ? 999 : n
}

function column(header: string, cells: string[]): string {
  return [header, ...cells].join('\n')
}

const bytes = (s: string) => Buffer.byteLength(s, 'utf8')

// Greedy word wrap with the glasses font, so line breaks are ours and the
// firmware never has to wrap anything itself.
function wrap(text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (getTextWidth(next) <= width) {
      line = next
      continue
    }
    if (line) lines.push(line)
    line = getTextWidth(word) <= width ? word : pxTruncate(word, width)
  }
  if (line) lines.push(line)
  return lines
}

// Text only aligns top-left on the widget, so right alignment is leading spaces.
function rightAligned(text: string, width: number): string {
  const space = getTextWidth(' ')
  return ' '.repeat(Math.max(0, Math.floor((fit(width) - getTextWidth(text)) / space))) + text
}

// "Last updated @ 12/07/26 3:45 PM", in Metro's own time zone.
function stamp(): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      month: '2-digit',
      day: '2-digit',
      year: '2-digit',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
      .formatToParts(new Date())
      .map(p => [p.type, p.value]),
  )
  return `Last updated @ ${parts.month}/${parts.day}/${parts.year} ${parts.hour}:${parts.minute} ${parts.dayPeriod}`
}

// Text only aligns top-left on the widget, so centring is done with blank lines
// and leading spaces.
function centred(text: string, width: number): string {
  const lines = wrap(text, width)
  const space = getTextWidth(' ')
  const top = Math.max(0, Math.floor((BODY_LINES - lines.length) / 2))
  const padded = lines.map(l => ' '.repeat(Math.max(0, Math.round((width - getTextWidth(l)) / 2 / space))) + l)
  return '\n'.repeat(top) + padded.join('\n')
}

// One alert as a list item: a bullet on its first line, and the lines it wraps
// onto indented to sit under the text rather than under the bullet.
const BULLET = '• '
function listItem(text: string, width: number): string[] {
  const indentPx = getTextWidth(BULLET)
  const indent = ' '.repeat(Math.round(indentPx / getTextWidth(' ')))
  return wrap(text, width - indentPx).map((line, i) => (i ? indent : BULLET) + line)
}

// Fits the alerts into the body area: as many whole lines as the height and the
// byte limit allow, with an ellipsis where it had to stop.
function alertsBody(alerts: string[], width: number): string {
  const all = alerts.flatMap(a => listItem(a, width))
  const kept: string[] = []
  for (const line of all) {
    if (kept.length === BODY_LINES || bytes([...kept, line].join('\n')) > MAX_BYTES) break
    kept.push(line)
  }
  if (kept.length < all.length && kept.length) {
    kept[kept.length - 1] = pxTruncate(`${kept[kept.length - 1]} …`, width)
  }
  return kept.join('\n')
}


// Station names change about never, so one lookup per warm instance is plenty.
let names: Promise<Map<string, string>> | null = null
function stationNames(): Promise<Map<string, string>> {
  names ??= wmata('Rail.svc/json/jStations')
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

// Every field, empty, so each view only has to set what it shows.
function blank(title: string, icon: string) {
  const updated = stamp()
  return {
    title: pxTruncate(title, CARD_TITLE_W),
    expandedTitle: pxTruncate(title, EXPANDED_TITLE_W),
    icon,
    logo: LOGO,
    lane: '',
    car: '',
    cardDest: '',
    expandedDest: '',
    min: '',
    cardBody: '',
    expandedBody: '',
    cardUpdated: rightAligned(updated, CARD_FOOTER_W),
    expandedUpdated: rightAligned(updated, EXPANDED_FOOTER_W),
  }
}

function message(title: string, icon: string, text: string) {
  return { ...blank(title, icon), cardBody: centred(text, CARD_BODY_W), expandedBody: centred(text, EXPANDED_BODY_W) }
}

async function board(station: string, titlePrefix: string, icon: string): Promise<Response> {
  const codes = [station, TOGETHER[station]].filter(Boolean).join(',')
  let trains: TrainRaw[]
  try {
    const res = await wmata(`StationPrediction.svc/json/GetPrediction/${codes}`)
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
      ...blank(titlePrefix + name, icon),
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

async function alerts(): Promise<Response> {
  let incidents: IncidentRaw[]
  try {
    const res = await wmata('Incidents.svc/json/Incidents')
    if (!res.ok) return json({ error: `WMATA responded ${res.status}` }, 502, 0)
    incidents = ((await res.json()) as { Incidents: IncidentRaw[] }).Incidents ?? []
  } catch {
    return json({ error: 'WMATA unreachable' }, 502, 0)
  }

  // WMATA's descriptions already lead with the line ("Red Line: ..."), so they're
  // shown as written.
  const texts = incidents.map(i => i.Description?.trim()).filter((t): t is string => !!t)
  if (!texts.length) return json(message('Alerts', ICON_ALERTS, 'No alerts to show at this time'), 200, 60)
  return json(
    {
      // The count says how many there are when only the first one or two fit.
      ...blank(`Alerts (${texts.length})`, ICON_ALERTS),
      cardBody: alertsBody(texts, CARD_BODY_W),
      expandedBody: alertsBody(texts, EXPANDED_BODY_W),
    },
    200,
    60,
  )
}

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  // Widgets installed with 0.7.4 send the station and how it was chosen.
  if (params.has('station')) {
    const station = params.get('station') ?? ''
    if (!STATION_CODE.test(station)) return json({ error: 'station must be a WMATA station code' }, 400, 0)
    console.log(`legacy station=${station}`)
    return board(station, '', params.get('mode') === 'pinned' ? ICON_PINNED : ICON_GPS)
  }

  const view: View = params.get('view') === 'favourite' || params.get('view') === 'alerts'
    ? (params.get('view') as View)
    : 'location'
  const station = (view === 'favourite' ? params.get('favourite') : params.get('lastSeen')) ?? ''
  console.log(`view=${view} station=${station}`)

  if (view === 'alerts') return alerts()
  if (view === 'favourite') {
    if (!STATION_CODE.test(station)) {
      return json(message('Favourite station', ICON_FAVOURITE, 'Pick a favourite station in MetroTracker settings'), 200, 0)
    }
    return board(station, '', ICON_FAVOURITE)
  }
  if (!STATION_CODE.test(station)) {
    return json(message('Nearest station', ICON_GPS, 'Open MetroTracker to find your nearest station'), 200, 0)
  }
  return board(station, LOCATION_PREFIX, ICON_GPS)
}
