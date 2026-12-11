// Pre-submission sweep: everything Even Hub review checks that can be checked
// from here, in one run, before a build is uploaded.
//
//   yarn presubmit           full run, including the 2 minute idle check
//   yarn presubmit --quick   skips the idle wait
//
// Static checks first (manifest, versions, typecheck, build, package, URLs),
// then a clean launch of the production build in the latest simulator, then the
// manual checks that need real glasses and a beta build.
// Review checklist: https://hub.evenrealities.com/docs/ship/app-submission

import { execSync, spawn } from 'node:child_process'
import { readFileSync, readdirSync, statSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { inflateSync } from 'node:zlib'

const QUICK = process.argv.includes('--quick')
const TYPECHECK_BASELINE = 19
const SIM_PORT = 9898
const PREVIEW_PORT = 4173

const results = []
const pass = (name, detail = '') => results.push({ ok: true, name, detail })
const fail = (name, detail = '') => results.push({ ok: false, name, detail })
const check = (name, ok, detail = '') => (ok ? pass(name, detail) : fail(name, detail))
const sh = cmd => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const shAll = cmd => {
  try {
    return sh(cmd)
  } catch (e) {
    return `${e.stdout ?? ''}${e.stderr ?? ''}`
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms))
const step = s => console.log(`\n▸ ${s}`)

// ── Manifest and versions ──────────────────────────────────────────────────
step('Manifest and versions')
const app = JSON.parse(readFileSync('app.json', 'utf8'))
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const appVersion = readFileSync('src/version.ts', 'utf8').match(/APP_VERSION = '([^']+)'/)?.[1]

check('app.json package_id format', /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/.test(app.package_id), app.package_id)
check('app.json edition is 202601', app.edition === '202601')
check('app.json name ≤ 20 chars, no "Even"', app.name.length <= 20 && !/even/i.test(app.name), app.name)
check('app.json version is plain semver', /^\d+\.\d+\.\d+$/.test(app.version), app.version)
check('version.ts, package.json and app.json agree', appVersion === app.version && pkg.version === app.version, `${appVersion} / ${pkg.version} / ${app.version}`)
check('min_sdk_version set', !!app.min_sdk_version, app.min_sdk_version)
for (const p of app.permissions ?? []) {
  check(`permission "${p.name}" desc is 1–300 chars`, p.desc?.length >= 1 && p.desc.length <= 300, `${p.desc?.length} chars`)
}

const srcText = readdirSync('src', { recursive: true })
  .filter(f => /\.(ts|vue)$/.test(f))
  .map(f => readFileSync(join('src', f), 'utf8'))
  .join('\n')
const permissionUse = {
  location: /getAppLocation|startAppLocationUpdates/,
  album: /pickImageFromAlbum/,
  camera: /captureImageFromCamera/,
  'g2-microphone': /audioControl/,
  'phone-microphone': /audioControl/,
}
for (const p of app.permissions ?? []) {
  if (permissionUse[p.name]) check(`permission "${p.name}" is used in code`, permissionUse[p.name].test(srcText))
}
check(`changes.md has a v${app.version} section`, readFileSync('changes.md', 'utf8').includes(`## v${app.version}`))

// ── Typecheck, build, package ──────────────────────────────────────────────
step('Typecheck, build and package')
const tsErrors = (shAll('npx vue-tsc -p tsconfig.app.json --noEmit').match(/error TS/g) ?? []).length
check(`typecheck errors ≤ baseline (${TYPECHECK_BASELINE})`, tsErrors <= TYPECHECK_BASELINE, `${tsErrors} errors`)
const backendTs = shAll('cd widget-api && ./node_modules/.bin/tsc -p . && echo TSC_OK')
check('widget backend typechecks', backendTs.includes('TSC_OK'))

const build = shAll('npx vite build')
check('production build (includes the eval() guard)', /built in/.test(build), build.match(/error.*$/im)?.[0] ?? '')

const scratch = mkdtempSync(join(tmpdir(), 'presubmit-'))
const pack = shAll(`npx evenhub pack app.json ./dist -o ${join(scratch, 'check.ehpk')}`)
check('evenhub pack (validates manifest and widget)', /Stamped/.test(pack), pack.split('\n').find(l => /error|invalid/i.test(l)) ?? '')

// Every URL literal in the bundle must be on the network whitelist: review scans
// the built files, vendor code included.
const whitelist = (app.permissions ?? []).flatMap(p => p.whitelist ?? [])
const origins = new Set()
const walk = dir => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) walk(p)
    else for (const m of readFileSync(p, 'latin1').matchAll(/https?:\/\/[^"'`\s)<>\\]+/g)) origins.add(new URL(m[0]).origin)
  }
}
walk('dist')
const stray = [...origins].filter(o => !o.includes('w3.org') && !whitelist.includes(o))
check('every URL in the bundle is whitelisted', stray.length === 0, stray.join(', ') || `${origins.size} origins`)

// ── Clean launch in the latest simulator ───────────────────────────────────
step(`Simulator: clean launch of the production build${QUICK ? '' : ', then 2 minutes idle'}`)
const latestSim = shAll('npm view @evenrealities/evenhub-simulator version').trim()
const installedSim = JSON.parse(readFileSync('node_modules/@evenrealities/evenhub-simulator/package.json', 'utf8')).version
check('simulator is the latest release', installedSim === latestSim, `installed ${installedSim}, latest ${latestSim}`)

const procs = []
const start = (cmd, args) => {
  const p = spawn(cmd, args, { detached: true, stdio: 'ignore' })
  procs.push(p)
  return p
}
const stopAll = () => {
  for (const p of procs) {
    try {
      process.kill(-p.pid)
    } catch {
      /* already gone */
    }
  }
}
process.on('exit', stopAll)
process.on('SIGINT', () => process.exit(130))

const api = (path, init) => fetch(`http://127.0.0.1:${SIM_PORT}${path}`, init)
const consoleEntries = async () => (await (await api('/api/console')).json()).entries
// Lit pixels in the glasses screenshot: an 8-bit RGBA PNG where lit means alpha > 0.
// Decoded by hand (inflate, then undo each row's filter) to avoid a dependency.
const litPixels = async () => {
  const png = Buffer.from(await (await api('/api/screenshot/glasses')).arrayBuffer())
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  const idat = []
  for (let o = 8; o < png.length; ) {
    const len = png.readUInt32BE(o)
    if (png.toString('ascii', o + 4, o + 8) === 'IDAT') idat.push(png.subarray(o + 8, o + 8 + len))
    o += 12 + len
  }
  const raw = inflateSync(Buffer.concat(idat))
  const bpp = 4
  const stride = width * bpp
  let prev = Buffer.alloc(stride)
  let lit = 0
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)))
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0
      const b = prev[i]
      const c = i >= bpp ? prev[i - bpp] : 0
      const p = a + b - c
      const pr = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c
      line[i] = (line[i] + [0, a, b, (a + b) >> 1, pr][filter]) & 0xff
    }
    for (let x = 3; x < stride; x += 4) if (line[x] > 0) lit++
    prev = line
  }
  return lit
}
const input = action =>
  api('/api/input', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })

start('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT), '--strictPort'])
await sleep(3000)
start('npx', ['evenhub-simulator', `http://127.0.0.1:${PREVIEW_PORT}`, '--automation-port', String(SIM_PORT)])
let up = false
for (let i = 0; i < 30 && !up; i++) {
  await sleep(2000)
  up = await api('/api/ping').then(r => r.ok, () => false)
}
check('simulator started', up)

if (up) {
  await sleep(15000)
  const problems = entries =>
    entries.filter(e => e.level === 'error' || /\[(unhandledrejection|uncaught)\]/.test(e.message)).map(e => e.message.slice(0, 160))
  const launchProblems = problems(await consoleEntries())
  check('no errors, uncaught exceptions or unhandled rejections at launch', launchProblems.length === 0, launchProblems.join(' | '))

  const splashLit = await litPixels()
  check('glasses show something at launch (never a black screen)', splashLit > 500, `${splashLit} lit pixels`)

  if (!QUICK) {
    console.log('  idling 2 minutes, as review does…')
    await sleep(120_000)
    const idleProblems = problems(await consoleEntries())
    check('no errors after 2 minutes idle', idleProblems.length === 0, idleProblems.join(' | '))
  }

  const before = (await consoleEntries()).length
  await input('double_click')
  await sleep(3000)
  const after = await consoleEntries()
  const exitLit = await litPixels()
  check('double-tap on the root page reaches the app', after.slice(before).some(e => /"eventType":3/.test(e.message)))
  check('double-tap on the root page opens the exit dialog', exitLit !== splashLit, `${splashLit} → ${exitLit} lit pixels`)
  const exitProblems = problems(after.slice(before))
  check('no errors on double-tap', exitProblems.length === 0, exitProblems.join(' | '))
}
stopAll()

// ── Report ─────────────────────────────────────────────────────────────────
console.log('\n── Automated checks ──')
for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.name}${r.detail ? `  (${r.detail})` : ''}`)
const failed = results.filter(r => !r.ok)

console.log(`
── Manual checks (need glasses and a beta build, not a QR sideload) ──
☐ Install as a beta build, lock the phone with the Even app in the background for 5 minutes, then use the app from the glasses and ring alone
☐ Station list, timetable, double-tap back, and the look-up Live View all respond, with visible feedback for every gesture
☐ Root double-tap shows the system exit dialog; confirming closes the phone-side WebView
☐ After exiting, Conversate or Navigate launches without restarting the glasses
☐ Unlock, use another app, re-lock: the glasses session is unaffected
☐ Dashboard widget: each view in Widget preview, and Reload picks up a settings change
☐ Store listing: privacy policy covers every permission (${(app.permissions ?? []).map(p => p.name).join(', ')}), icon is greyscale and legible, release notes 1–3 lines
`)

console.log(failed.length ? `${failed.length} automated check(s) failed.` : 'All automated checks passed.')
process.exit(failed.length ? 1 : 0)
