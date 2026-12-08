<template>
  <section class="panel">
    <template v-if="station">
      <header class="panel-head">
        <div class="kicker">{{ isPinned ? 'Selected Station' : 'Current Station' }}</div>
        <div class="name-row">
          <span v-if="isPinned" class="sel-pin" v-html="pinMono"></span>
          <h1 class="name">{{ station.name }}</h1>
        </div>
        <div v-if="showDistance" class="dist">{{ distance }} away</div>
      </header>
      <div class="list-scroll">
        <TrainList :trains="trains" :layout="layout" />
      </div>
    </template>

    <div v-else class="empty">
      <span class="empty-icon" v-html="locOff"></span>
      <p class="empty-primary">Waiting for Location lock</p>
      <p class="empty-or">or</p>
      <p class="empty-secondary">Tap a Station on the map<br />to view Boarding Times</p>
    </div>
  </section>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import type { PropType } from 'vue'
import type { Station, Train } from '../wmata'
import TrainList from './TrainList.vue'
import { formatDistance, distanceNegligible } from '../prefs'
// Inline rather than <img>, so currentColor picks up the theme's ink.
import locOff from '../assets/location-state_off.svg?raw'
import pinMono from '../assets/Pindrop_mono.svg?raw'

export default defineComponent({
  name: 'StationPanel',
  components: { TrainList },
  props: {
    station: { type: Object as PropType<Station | null>, default: null },
    isPinned: { type: Boolean, default: false },
    distKm: { type: Number, default: 0 },
    hasGps: { type: Boolean, default: false },
    trains: { type: Array as PropType<Train[]>, default: () => [] },
    layout: { type: String as PropType<'list' | 'cards'>, default: 'list' },
  },
  data() {
    return { locOff, pinMono }
  },
  computed: {
    // "0.3 mi" or "0.5 km", following the units setting.
    distance(): string {
      return formatDistance(this.distKm).replace(/(mi|km)$/, ' $1')
    },
    // Only meaningful with a GPS fix and when the user isn't standing at it.
    showDistance(): boolean {
      return this.hasGps && !distanceNegligible(this.distKm)
    },
  },
})
</script>

<style scoped>
.panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--c-sheet);
  position: relative;
  z-index: 1;
}
.panel-head {
  --pin-size: calc(22px * var(--scale));
  flex-shrink: 0;
  text-align: center;
  padding: var(--sp-3) var(--sp-4) var(--sp-2);
}
.list-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}
.kicker {
  font-size: var(--fs-sm);
  color: var(--c-text-fainter);
  margin-bottom: calc(4px * var(--scale));
}
.name-row {
  position: relative;
  &:has(.sel-pin) {
    padding: 0 calc(var(--pin-size) + calc(20px * var(--scale)));
  }
}
.sel-pin {
  display: flex;
  color: var(--c-text);
  position: absolute;
  left: calc(4px * var(--scale));
  top: 50%;
  transform: translateY(-50%);
  width: var(--pin-size);
  height: auto;

  & :deep(svg) {
    width: 100%;
    height: auto;
    display: block;
  }
}
.name {
  font-size: var(--fs-3xl);
  font-weight: var(--fw-semibold);
  letter-spacing: -0.01em;
  color: var(--c-text);
  text-wrap: balance;
  line-height: 1.1;
}
.dist {
  font-size: var(--fs-md);
  color: var(--c-text-fainter);
  margin-top: var(--sp-1);
}
.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: calc(24px * var(--scale));
  gap: calc(8px * var(--scale));
}
.empty-icon {
  display: block;
  color: var(--c-text);
  width: calc(34px * var(--scale));
  height: calc(34px * var(--scale));
  opacity: 0.85;
  margin-bottom: calc(8px * var(--scale));

  & :deep(svg) {
    width: 100%;
    height: 100%;
    display: block;
  }
}
.empty-primary {
  font-size: var(--fs-2xl);
  font-weight: var(--fw-semibold);
  color: var(--c-text-muted);
}
.empty-or {
  font-size: var(--fs-md);
  color: var(--c-text-fainter);
}
.empty-secondary {
  font-size: var(--fs-xl);
  font-weight: var(--fw-medium);
  color: var(--c-text-muted);
  line-height: 1.35;
}
</style>
