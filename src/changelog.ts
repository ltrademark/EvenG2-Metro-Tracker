// Shown in the info modal (latest entry only). Update the copy on each version
// bump; the version itself is taken from APP_VERSION so the two can never drift,
// which they had, leaving the modal saying 0.6.0 beside a 0.6.1 badge on the map.
//
// User-facing copy only. See changes.md for the full log.
import { APP_VERSION } from './version'
export interface ChangelogEntry {
  version: string
  changes: string[]
}

export const CHANGELOG: ChangelogEntry = {
  version: APP_VERSION,
  changes: [
    'New Settings: choose a list or cards for arrivals, tune the look-up gesture, and pick units and clock format',
    'The Dashboard widget can show your last station, a favourite station, or Metro service alerts',
    'Dark mode that follows your device, and a refreshed look that matches the Even Realities app',
    'Fixed tapping a station on the glasses sometimes opening the one above it',
    'Double-tap on the start screen now opens the exit dialog',
  ],
}
