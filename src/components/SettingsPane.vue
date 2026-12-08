<template>
  <div class="settings">
    <header class="head">
      <button class="back" aria-label="Back" @click="subpage ? (subpage = null) : $emit('close')">
        <span class="back-ic" v-html="backRaw"></span>
      </button>
      <h1 class="title">{{ subpage ? subpages[subpage].title : 'Settings' }}</h1>
    </header>

    <!-- A choice with several values opens its own page, as the Even app does. -->
    <div v-if="subpage" class="body">
      <p v-if="subpages[subpage].desc" class="group-desc">{{ subpages[subpage].desc }}</p>
      <div class="group">
        <button
          v-for="o in subpages[subpage].options"
          :key="String(o.value)"
          class="row"
          role="radio"
          :aria-checked="prefs[subpage] === o.value"
          @click="set(subpage, o.value)"
        >
          <span class="row-text"><span class="row-name">{{ o.label }}</span></span>
          <span v-if="prefs[subpage] === o.value" class="check" v-html="checkRaw"></span>
        </button>
      </div>
    </div>

    <div v-else class="body">
      <h2 class="section-title">General</h2>

      <p class="group-label">Station view</p>
      <div class="group" role="radiogroup" aria-label="Station view">
        <button
          v-for="o in viewOptions"
          :key="o.view"
          class="row"
          role="radio"
          :aria-checked="stationView === o.view"
          @click="$emit('station-view', o.view)"
        >
          <span class="row-text">
            <span class="row-name">{{ o.name }}</span>
            <span class="row-desc">{{ o.desc }}</span>
          </span>
          <span v-if="stationView === o.view" class="check" v-html="checkRaw"></span>
        </button>
      </div>

      <h2 class="section-title">Glass UI</h2>

      <p class="group-label">Tilt for Live View</p>
      <div class="group">
        <div class="row">
          <span class="row-text">
            <span class="row-name">Look up to show Live View</span>
            <span class="row-desc">While a timetable is open, tilt your head up to see trains on the line</span>
          </span>
          <button class="switch" role="switch" :aria-checked="prefs.tiltEnabled" @click="set('tiltEnabled', !prefs.tiltEnabled)">
            <span class="knob"></span>
          </button>
        </div>
        <template v-if="prefs.tiltEnabled">
          <button class="row" @click="subpage = 'tiltSensitivity'">
            <span class="row-text"><span class="row-name">Sensitivity</span></span>
            <span class="row-value">{{ labelOf('tiltSensitivity') }}</span>
            <span class="chevron" v-html="forwardRaw"></span>
          </button>
          <button class="row" @click="subpage = 'tiltTimeout'">
            <span class="row-text"><span class="row-name">Turn off after</span></span>
            <span class="row-value">{{ labelOf('tiltTimeout') }}</span>
            <span class="chevron" v-html="forwardRaw"></span>
          </button>
        </template>
      </div>

      <p class="group-label">Journey</p>
      <div class="group">
        <div class="row">
          <span class="row-text">
            <span class="row-name">Follow my journey</span>
            <span class="row-desc">While riding, list the next stops on your line instead of the nearest stations</span>
          </span>
          <button class="switch" role="switch" :aria-checked="prefs.followJourney" @click="set('followJourney', !prefs.followJourney)">
            <span class="knob"></span>
          </button>
        </div>
      </div>

      <p class="group-label">Status line</p>
      <div class="group">
        <div class="row">
          <span class="row-text">
            <span class="row-name">Show distance</span>
            <span class="row-desc">How far you are from the station, beside the clock</span>
          </span>
          <button class="switch" role="switch" :aria-checked="prefs.showDistance" @click="set('showDistance', !prefs.showDistance)">
            <span class="knob"></span>
          </button>
        </div>
        <div class="row">
          <span class="row-text"><span class="row-name">24-hour clock</span></span>
          <button class="switch" role="switch" :aria-checked="prefs.clock === '24'" @click="set('clock', prefs.clock === '24' ? '12' : '24')">
            <span class="knob"></span>
          </button>
        </div>
      </div>

      <p class="group-label">Measure units</p>
      <div class="group" role="radiogroup" aria-label="Measure units">
        <button
          v-for="o in unitOptions"
          :key="o.value"
          class="row"
          role="radio"
          :aria-checked="prefs.units === o.value"
          @click="set('units', o.value)"
        >
          <span class="row-text"><span class="row-name">{{ o.label }}</span></span>
          <span v-if="prefs.units === o.value" class="check" v-html="checkRaw"></span>
        </button>
      </div>

      <h2 class="section-title">Widget</h2>

      <p class="group-label">Dashboard view</p>
      <p class="group-desc">Choose what MetroTracker shows on your glasses Dashboard.</p>
      <div class="group" role="radiogroup" aria-label="Dashboard view">
        <template v-for="o in options" :key="o.view">
          <button class="row" role="radio" :aria-checked="view === o.view" @click="pick(o.view)">
            <span class="row-text">
              <span class="row-name">{{ o.name }}</span>
              <span class="row-desc">{{ o.desc }}</span>
            </span>
            <span v-if="view === o.view" class="check" v-html="checkRaw"></span>
          </button>

          <!-- The station picker belongs to its option, so it opens right under it. -->
          <div v-if="o.view === 'favourite' && view === 'favourite'" class="picker">
            <div v-if="favouriteStation" class="chosen">
              <span class="chosen-name">{{ favouriteStation.name }}</span>
              <span class="result-lines">
                <LineIcon v-for="ln in favouriteStation.lines" :key="ln" :line="ln" />
              </span>
              <button class="clear" aria-label="Clear station" @click="clearFavourite">
                <span class="clear-ic" v-html="clearRaw"></span>
              </button>
            </div>
            <template v-else>
              <div class="field">
                <span class="field-ic" v-html="searchRaw"></span>
                <input
                  ref="search"
                  v-model="query"
                  class="field-input"
                  type="text"
                  placeholder="Search Stations..."
                  @focus="open = true"
                  @blur="onBlur"
                />
              </div>
              <ul v-if="open && results.length" class="results">
                <li v-for="s in results" :key="s.code" class="result" @mousedown.prevent="choose(s)">
                  <span class="result-name">{{ s.name }}</span>
                  <span class="result-lines">
                    <LineIcon v-for="ln in s.lines" :key="ln" :line="ln" />
                  </span>
                </li>
              </ul>
            </template>
          </div>
        </template>
      </div>

      <p v-if="error" class="error">{{ error }}</p>

      <details class="debug">
        <summary class="section-title debug-toggle">Debug settings</summary>

        <p class="group-label">Export</p>
        <p class="group-desc">
          A report of what the app has been doing, to paste into a bug report. It names nearby stations but never
          includes your exact location.
        </p>
        <div class="group">
          <button class="row" @click="generateReport">
            <span class="row-text"><span class="row-name">{{ report ? 'Refresh report' : 'Create report' }}</span></span>
          </button>
          <template v-if="report">
            <div class="report-wrap">
              <textarea ref="reportBox" class="report" readonly :value="report" @focus="selectReport"></textarea>
            </div>
            <button class="row" @click="copyReport">
              <span class="row-text"><span class="row-name">Copy report</span></span>
              <span class="row-value">{{ copyStatus }}</span>
            </button>
          </template>
        </div>
      </details>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import type { PropType } from 'vue'
import type { Station } from '../wmata'
import type { BridgeControls, WidgetView } from '../bridge'
import LineIcon from './LineIcon.vue'
import { buildReport } from '../diagnostics'
import { prefs } from '../prefs'
import type { Prefs } from '../prefs'
import backRaw from '../assets/Back Arrow.svg?raw'
import forwardRaw from '../assets/Forward Arrow.svg?raw'
import searchRaw from '../assets/web_app_icon-search.svg?raw'
import checkRaw from '../assets/check.svg?raw'
import clearRaw from '../assets/close.svg?raw'

type Subpage = 'tiltSensitivity' | 'tiltTimeout'
type Option<K extends keyof Prefs> = { value: Prefs[K]; label: string }

export default defineComponent({
  name: 'SettingsPane',
  components: { LineIcon },
  props: {
    stations: { type: Array as PropType<Station[]>, default: () => [] },
    controls: { type: Object as PropType<BridgeControls | null>, default: null },
    stationView: { type: String as PropType<'list' | 'cards'>, default: 'list' },
  },
  emits: ['close', 'station-view'],
  data() {
    return {
      backRaw,
      forwardRaw,
      searchRaw,
      clearRaw,
      checkRaw,
      prefs,
      view: 'location' as WidgetView,
      favourite: null as string | null,
      query: '',
      open: false,
      error: '',
      report: '',
      copyStatus: '',
      subpage: null as Subpage | null,
      subpages: {
        tiltSensitivity: {
          title: 'Sensitivity',
          desc: 'How far you look up before Live View shows.',
          options: [
            { value: 'gentle', label: 'Gentle' },
            { value: 'normal', label: 'Normal' },
            { value: 'firm', label: 'Firm' },
          ] as Option<'tiltSensitivity'>[],
        },
        tiltTimeout: {
          title: 'Turn off after',
          desc: 'With no presses for this long, tilt sleeps to save battery. A press wakes it.',
          // Nothing shorter than 3 minutes: Even Hub's review idles 2 minutes
          // before trying the gesture.
          options: [
            { value: 180, label: '3 minutes' },
            { value: 600, label: '10 minutes' },
            { value: 0, label: 'Never' },
          ] as Option<'tiltTimeout'>[],
        },
      },
      unitOptions: [
        { value: 'mi', label: 'Imperial' },
        { value: 'km', label: 'Metric' },
      ] as Option<'units'>[],
      viewOptions: [
        { view: 'list', name: 'List', desc: 'Arrivals stacked under the station' },
        { view: 'cards', name: 'Cards', desc: 'Arrivals side by side, with more room for the map' },
      ] as { view: 'list' | 'cards'; name: string; desc: string }[],
      options: [
        { view: 'location', name: 'Location', desc: 'The station you were last nearest to' },
        { view: 'favourite', name: 'Favourite station', desc: 'Always the same station' },
        { view: 'alerts', name: 'Alerts', desc: 'Metro service alerts across the system' },
      ] as { view: WidgetView; name: string; desc: string }[],
    }
  },
  computed: {
    // Transfer stations are two entries with one name, so their lines are merged.
    favouriteStation(): Station | null {
      const station = this.stations.find(s => s.code === this.favourite)
      if (!station) return null
      const lines = [...new Set(this.stations.filter(s => s.name === station.name).flatMap(s => s.lines))]
      return { ...station, lines }
    },
    results(): Station[] {
      const q = this.query.trim().toLowerCase()
      const matched = q ? this.stations.filter(s => s.name.toLowerCase().includes(q)) : this.stations
      // Transfer stations appear once per platform; either code gives the same board.
      const byName = new Map<string, Station>()
      for (const s of matched) {
        const ex = byName.get(s.name)
        if (ex) {
          for (const ln of s.lines) if (!ex.lines.includes(ln)) ex.lines.push(ln)
        } else {
          byName.set(s.name, { ...s, lines: [...s.lines] })
        }
      }
      return [...byName.values()]
        .sort((a, b) => {
          const ap = a.name.toLowerCase().startsWith(q) ? 0 : 1
          const bp = b.name.toLowerCase().startsWith(q) ? 0 : 1
          return ap - bp || a.name.localeCompare(b.name)
        })
        .slice(0, 40)
    },
  },
  async mounted() {
    if (!this.controls) return
    const s = await this.controls.getWidgetSettings()
    this.view = s.view
    this.favourite = s.favourite
  },
  methods: {
    labelOf(key: Subpage): string {
      return (this.subpages[key].options as { value: unknown; label: string }[]).find(o => o.value === prefs[key])?.label ?? ''
    },
    async set<K extends keyof Prefs>(key: K, value: Prefs[K]) {
      if (!this.controls) return
      if (!(await this.controls.setPref(key, value))) this.error = 'Could not save this setting. Try again.'
      else this.error = ''
    },
    async pick(view: WidgetView) {
      this.view = view
      if (view === 'favourite' && !this.favouriteStation) this.focusSearch()
      if (!(await this.controls?.setWidgetView(view))) this.error = 'Could not save this setting. Try again.'
      else this.error = ''
    },
    async choose(station: Station) {
      this.favourite = station.code
      this.query = ''
      this.open = false
      if (!(await this.controls?.setWidgetFavourite(station.code))) this.error = 'Could not save this station. Try again.'
      else this.error = ''
    },
    async clearFavourite() {
      this.favourite = null
      this.focusSearch()
      if (!(await this.controls?.setWidgetFavourite(''))) this.error = 'Could not clear this station. Try again.'
      else this.error = ''
    },
    focusSearch() {
      this.$nextTick(() => {
        // A ref inside v-for comes back as an array.
        const ref = this.$refs.search as HTMLInputElement | HTMLInputElement[] | undefined
        ;(Array.isArray(ref) ? ref[0] : ref)?.focus()
      })
    },
    onBlur() {
      // Delay so a result tap registers before the list closes.
      setTimeout(() => { this.open = false }, 120)
    },
    async generateReport() {
      const sections = (await this.controls?.diagnostics()) ?? { app: { bridge: 'not connected' } }
      this.report = buildReport(sections)
      this.copyStatus = ''
    },
    selectReport() {
      ;(this.$refs.reportBox as HTMLTextAreaElement | undefined)?.select()
    },
    async copyReport() {
      // The Clipboard API may be missing or refused inside the WebView, so fall
      // back to the older select-and-copy, and finally to copying by hand.
      try {
        await navigator.clipboard.writeText(this.report)
        this.copyStatus = 'Copied'
        return
      } catch {
        /* fall through */
      }
      this.selectReport()
      this.copyStatus = document.execCommand('copy') ? 'Copied' : 'Selected, copy from the menu'
    },
  },
})
</script>

<style scoped>
/* Laid out like the Even app's own settings: grey labels above rounded groups,
   undivided rows, checkmarks for choices, switches for on/off, and a value with
   a chevron where a choice opens its own page. */
.settings {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  background: var(--c-bg);
}
.head {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  height: calc(52px * var(--scale));
}
.back {
  position: absolute;
  left: var(--sp-2);
  display: flex;
  align-items: center;
  justify-content: center;
  width: calc(40px * var(--scale));
  height: calc(40px * var(--scale));
  border: none;
  background: transparent;
  color: var(--c-text);
  cursor: pointer;
}
.back-ic {
  display: flex;

  & :deep(svg) {
    width: calc(24px * var(--scale));
    height: calc(24px * var(--scale));
    display: block;
  }
}
.title {
  font-size: var(--fs-xl);
  font-weight: var(--fw-medium);
  color: var(--c-text);
}
.body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 var(--sp-3) var(--sp-8);
}

/* General, Glass UI, Widget: the top level, so the largest text on the page. */
.section-title {
  margin: var(--sp-6) var(--sp-2) 0;
  font-size: var(--fs-2xl);
  font-weight: var(--fw-semibold);
  color: var(--c-text);
}
.body > .section-title:first-child {
  margin-top: var(--sp-3);
}
.group-label {
  margin: var(--sp-5) var(--sp-3) var(--sp-2);
  font-size: var(--fs-md);
  color: var(--c-text-dim);
}
.section-title + .group-label {
  margin-top: var(--sp-3);
}
.group-desc {
  margin: calc(-1 * var(--sp-1)) var(--sp-3) var(--sp-2);
  font-size: var(--fs-sm);
  color: var(--c-text-faint);
}
.group {
  border-radius: var(--r-sm);
  background: var(--c-group);
  overflow: hidden;
}
.row {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  width: 100%;
  min-height: calc(50px * var(--scale));
  padding: var(--sp-2) var(--sp-4);
  border: none;
  background: transparent;
  text-align: left;
  font: inherit;
  color: inherit;
}
button.row {
  cursor: pointer;

  &:active {
    background: var(--c-surface-hover);
  }
}
.row-text {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.row-name {
  font-size: var(--fs-lg);
  color: var(--c-text);
}
.row-desc {
  font-size: var(--fs-sm);
  color: var(--c-text-dim);
}
.row-value {
  flex-shrink: 0;
  font-size: var(--fs-lg);
  color: var(--c-text-dim);
}
.check {
  display: flex;
  flex-shrink: 0;
  color: var(--c-text);

  /* The glyph fills about two thirds of its 70px box, so this draws it at
     roughly the native checkmark's size. */
  & :deep(svg) {
    width: calc(23px * var(--scale));
    height: calc(23px * var(--scale));
    display: block;
  }
}
.chevron {
  display: flex;
  flex-shrink: 0;
  color: var(--c-text);

  & :deep(svg) {
    width: calc(18px * var(--scale));
    height: calc(18px * var(--scale));
    display: block;
  }
}

/* Squared-off switch, as in the Even app: a dark track with the knob on the left
   when off, a light track with it on the right when on. */
.switch {
  position: relative;
  flex-shrink: 0;
  width: calc(36px * var(--scale));
  height: calc(20px * var(--scale));
  padding: 0;
  border: none;
  border-radius: calc(4px * var(--scale));
  background: var(--c-switch-off);
  cursor: pointer;

  &[aria-checked='true'] {
    background: var(--c-switch-on);
  }
}
.knob {
  position: absolute;
  top: calc(2px * var(--scale));
  left: calc(2px * var(--scale));
  width: calc(16px * var(--scale));
  height: calc(16px * var(--scale));
  border-radius: calc(3px * var(--scale));
  background: var(--c-switch-knob);
  transition: transform 0.15s;
}
.switch[aria-checked='true'] .knob {
  transform: translateX(calc(16px * var(--scale)));
}

/* Favourite station picker, inside the Dashboard view group under its option. */
.picker {
  padding: 0 var(--sp-4) var(--sp-3);
}
.chosen {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  height: calc(43px * var(--scale));
  padding: 0 var(--sp-1) 0 var(--sp-3);
  border-radius: var(--r-control);
  background: var(--c-field);
}
.chosen-name {
  flex: 1;
  min-width: 0;
  font-size: var(--fs-lg);
  color: var(--c-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.clear {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: calc(36px * var(--scale));
  height: calc(36px * var(--scale));
  border: none;
  background: transparent;
  color: var(--c-field-ink);
  cursor: pointer;
}
.clear-ic {
  display: flex;

  & :deep(svg) {
    width: calc(22px * var(--scale));
    height: calc(22px * var(--scale));
    display: block;
  }
}
.field {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  height: calc(43px * var(--scale));
  padding: 0 var(--sp-3);
  border-radius: var(--r-control);
  background: var(--c-field);
  color: var(--c-field-ink);
}
.field-ic {
  display: flex;
  flex-shrink: 0;

  & :deep(svg) {
    width: calc(22px * var(--scale));
    height: calc(22px * var(--scale));
    display: block;
  }
}
.field-input {
  flex: 1;
  min-width: 0;
  background: transparent;
  border: none;
  outline: none;
  color: var(--c-text);
  font-size: calc(20px * var(--scale));

  &::placeholder {
    color: var(--c-field-ink);
  }
}
.results {
  list-style: none;
  margin-top: var(--sp-2);
  max-height: 40vh;
  overflow-y: auto;
  border-radius: var(--r-xs);
  background: var(--c-field);
}
.result {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
  cursor: pointer;

  &:active {
    background: var(--c-surface-hover);
  }
}
.result-name {
  flex: 1;
  font-size: var(--fs-lg);
  color: var(--c-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.result-lines {
  display: flex;
  gap: calc(6px * var(--scale));
  flex-shrink: 0;
}

.error {
  margin: var(--sp-3) var(--sp-3) 0;
  font-size: var(--fs-sm);
  color: var(--c-live);
}

/* Debug settings: collapsed, with a drawn disclosure arrow instead of the
   browser's own marker. */
.debug-toggle {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  list-style: none;
  cursor: pointer;

  &::-webkit-details-marker {
    display: none;
  }
  &::before {
    content: '';
    width: 0;
    height: 0;
    border-style: solid;
    border-width: calc(5px * var(--scale)) 0 calc(5px * var(--scale)) calc(7px * var(--scale));
    border-color: transparent transparent transparent currentColor;
    transition: transform 0.15s;
  }
}
.debug[open] .debug-toggle::before {
  transform: rotate(90deg);
}
.report-wrap {
  padding: 0 var(--sp-4);
}
.report {
  display: block;
  width: 100%;
  height: 40vh;
  padding: var(--sp-2);
  border: none;
  border-radius: var(--r-control);
  background: var(--c-field);
  color: var(--c-text);
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: var(--fs-xs);
  line-height: 1.4;
  white-space: pre;
  resize: none;
}
</style>
