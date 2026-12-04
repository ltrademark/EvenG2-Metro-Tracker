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
    'Add MetroTracker to your glasses Dashboard to see the next trains at a glance',
    'The widget follows your nearest station, or the one you pin, and its icon shows which',
    'Expand the widget to see car counts too',
  ],
}
