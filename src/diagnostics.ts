// Debug export: a plain-text report the rider can copy out of Settings and paste
// into a bug report. The WebView can't download files, so the report is text.
//
// Two halves: a rolling record of recent console output (installed before the app
// mounts, so start-up failures are caught), and a snapshot of app state that the
// caller supplies when the report is built.

import { APP_VERSION } from './version'

interface Entry {
  t: number
  level: 'log' | 'warn' | 'error'
  text: string
}

const MAX_ENTRIES = 200
const MAX_TEXT = 500
const entries: Entry[] = []
const startedAt = Date.now()

function stringify(arg: unknown): string {
  if (arg instanceof Error) return `${arg.name}: ${arg.message}`
  if (typeof arg === 'string') return arg
  try {
    return JSON.stringify(arg)
  } catch {
    return String(arg)
  }
}

function record(level: Entry['level'], args: unknown[]) {
  const text = args.map(stringify).join(' ')
  entries.push({ t: Date.now(), level, text: text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text })
  if (entries.length > MAX_ENTRIES) entries.shift()
}

/** Mirrors console output into the record, without changing what the console shows. */
export function installLogCapture() {
  for (const level of ['log', 'warn', 'error'] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      record(level, args)
      original(...args)
    }
  }
  window.addEventListener('error', e => record('error', [`Uncaught: ${e.message} (${e.filename}:${e.lineno})`]))
  window.addEventListener('unhandledrejection', e => record('error', ['Unhandled rejection:', e.reason]))
}

const clock = (t: number) => new Date(t).toISOString().slice(11, 23)

/** The full report: environment, the caller's state sections, then recent logs. */
export function buildReport(sections: Record<string, Record<string, unknown>>): string {
  const lines = [
    `MetroTracker debug report`,
    `generated ${new Date().toISOString()}, app running ${Math.round((Date.now() - startedAt) / 1000)}s`,
    '',
    '[environment]',
    `version: ${APP_VERSION}`,
    `userAgent: ${navigator.userAgent}`,
    `theme: ${matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'}`,
    `viewport: ${innerWidth}x${innerHeight} @${devicePixelRatio}x`,
    `online: ${navigator.onLine}`,
  ]
  for (const [name, values] of Object.entries(sections)) {
    lines.push('', `[${name}]`)
    for (const [k, v] of Object.entries(values)) lines.push(`${k}: ${stringify(v)}`)
  }
  const errors = entries.filter(e => e.level !== 'log').length
  lines.push('', `[log] last ${entries.length} entries, ${errors} warnings/errors`)
  for (const e of entries) lines.push(`${clock(e.t)} ${e.level.toUpperCase().padEnd(5)} ${e.text}`)
  return lines.join('\n')
}
