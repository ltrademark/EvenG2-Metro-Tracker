// Glass UI preferences from the Settings pane. The glasses code reads `prefs`
// directly, and it's reactive so the phone UI updates when one changes. Values are
// kept in the Even app's storage as strings, one key each.

import { reactive } from 'vue'
import type { EvenAppBridge } from '@evenrealities/even_hub_sdk'

export type TiltSensitivity = 'gentle' | 'normal' | 'firm'

export interface Prefs {
  tiltEnabled: boolean
  tiltSensitivity: TiltSensitivity
  /** Seconds without input before the tilt sensor turns off; 0 is never. */
  tiltTimeout: number
  followJourney: boolean
  units: 'mi' | 'km'
  clock: '12' | '24'
  showDistance: boolean
}

export const DEFAULT_PREFS: Prefs = {
  tiltEnabled: true,
  tiltSensitivity: 'normal',
  tiltTimeout: 180,
  followJourney: true,
  units: 'mi',
  clock: '12',
  showDistance: true,
}

export const prefs = reactive<Prefs>({ ...DEFAULT_PREFS })

// Degrees of look-up to reveal and to dismiss. Normal is the calibrated pair; the
// measured full look-up is about 27 degrees, so firm still leaves headroom.
export const TILT_THRESHOLDS: Record<TiltSensitivity, { enter: number; exit: number }> = {
  gentle: { enter: 12, exit: 6 },
  normal: { enter: 16, exit: 8 },
  firm: { enter: 20, exit: 10 },
}

const parse: { [K in keyof Prefs]: (raw: string) => Prefs[K] | undefined } = {
  tiltEnabled: r => (r === '1' ? true : r === '0' ? false : undefined),
  tiltSensitivity: r => (r === 'gentle' || r === 'normal' || r === 'firm' ? r : undefined),
  tiltTimeout: r => (/^\d+$/.test(r) ? Number(r) : undefined),
  followJourney: r => (r === '1' ? true : r === '0' ? false : undefined),
  units: r => (r === 'mi' || r === 'km' ? r : undefined),
  clock: r => (r === '12' || r === '24' ? r : undefined),
  showDistance: r => (r === '1' ? true : r === '0' ? false : undefined),
}

const keyOf = (k: keyof Prefs) => `pref.${k}`

export function serialize<K extends keyof Prefs>(value: Prefs[K]): string {
  return typeof value === 'boolean' ? (value ? '1' : '0') : String(value)
}

/** Fills `prefs` from storage; anything unset or unreadable keeps its default. */
export async function loadPrefs(bridge: EvenAppBridge): Promise<void> {
  await Promise.all(
    (Object.keys(parse) as (keyof Prefs)[]).map(async k => {
      const raw = await bridge.getLocalStorage(keyOf(k)).catch(() => '')
      const value = raw ? parse[k](raw) : undefined
      if (value !== undefined) (prefs as Record<string, unknown>)[k] = value
    }),
  )
}

export function savePref<K extends keyof Prefs>(bridge: EvenAppBridge, key: K, value: Prefs[K]): Promise<boolean> {
  prefs[key] = value
  return bridge.setLocalStorage(keyOf(key), serialize(value))
}

/** Distance as the status line and panel show it: "0.3mi" or "0.5km". */
export function formatDistance(km: number): string {
  return prefs.units === 'km' ? `${km.toFixed(1)}km` : `${(km * 0.621371).toFixed(1)}mi`
}

/** True when the distance is too small to be worth showing (it would read 0.0). */
export function distanceNegligible(km: number): boolean {
  return (prefs.units === 'km' ? km : km * 0.621371) < 0.05
}

export function formatClock(d = new Date()): string {
  return prefs.clock === '24'
    ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
    : d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}
