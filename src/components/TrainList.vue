<template>
  <div class="train-list" :class="layout">
    <div v-if="trains.length === 0" class="empty">No arrivals found</div>
    <div v-for="(train, i) in trains" :key="i" class="train-row">
      <LineIcon :line="train.line" />
      <span class="dest">{{ train.destination }}</span>
      <span class="eta" :class="{ soon: isSoon(train.min) }">{{ formatEta(train.min) }}</span>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import type { PropType } from 'vue'
import type { Train } from '../wmata'
import LineIcon from './LineIcon.vue'

export default defineComponent({
  name: 'TrainList',
  components: { LineIcon },
  props: {
    trains: { type: Array as PropType<Train[]>, required: true },
    // 'list' stacks arrivals; 'cards' lays them side by side in a scrolling row.
    layout: { type: String as PropType<'list' | 'cards'>, default: 'list' },
  },
  methods: {
    formatEta(min: string): string {
      if (min === 'ARR') return 'ARR'
      if (min === 'BRD') return 'BRD'
      // Min is not reliably a number. Near closing WMATA returns it empty, and it
      // can also be "---" or "DLY", all of which rendered as a bare "min".
      const n = parseInt(min, 10)
      return isNaN(n) ? (min.trim() || '--') : `${n} min`
    },
    isSoon(min: string): boolean {
      if (min === 'ARR' || min === 'BRD') return true
      const n = parseInt(min, 10)
      return !isNaN(n) && n <= 2
    },
  },
})
</script>

<style scoped>
.train-list {
  display: flex;
  flex-direction: column;
  gap: calc(6px * var(--scale));
  padding: 0 var(--sp-2) var(--sp-4);
}
.empty {
  padding: var(--sp-7);
  text-align: center;
  color: var(--c-text-ghost);
  font-size: var(--fs-md);
}
/* Each arrival is its own card rather than a row in a divided list, which is what
   gives the panel its rhythm against the grey page behind it. */
.train-row {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: 0 var(--sp-4);
  height: calc(45px * var(--scale));
  background: var(--c-surface);
  border-radius: var(--r-xs);
}
.dest {
  flex: 1;
  font-size: var(--fs-xl);
  font-weight: var(--fw-medium);
  color: var(--c-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.eta {
  font-size: var(--fs-lg);
  font-weight: var(--fw-medium);
  color: var(--c-text-faint);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;

  &.soon {
    color: var(--c-soon);
  }
}

/* Cards: the same arrivals side by side, about three to a screen with the next
   one peeking in, so the row reads as scrollable. */
.train-list.cards {
  flex-direction: row;
  gap: var(--sp-2);
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scroll-padding: 0 var(--sp-2);
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
  & .empty {
    flex: 1;
  }
  & .train-row {
    flex: 0 0 calc((100% - 2 * var(--sp-2)) / 3.25);
    flex-direction: column;
    justify-content: space-between;
    gap: var(--sp-2);
    height: auto;
    min-height: calc(120px * var(--scale));
    padding: var(--sp-3) var(--sp-2);
    text-align: center;
    scroll-snap-align: start;
  }
  & .dest {
    flex: 0 1 auto;
    width: 100%;
    font-weight: var(--fw-semibold);
    line-height: 1.15;
    white-space: normal;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    text-wrap: balance;
  }
}
</style>
