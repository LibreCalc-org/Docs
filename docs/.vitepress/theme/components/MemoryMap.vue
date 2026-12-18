<!-- SPDX-License-Identifier: GPL-3.0-only -->
<!-- A vertical memory map: lowest address at the top, box heights roughly proportional to size. -->
<script setup>
import { computed } from 'vue'
import { formatAddress, formatSize } from './format.js'

const props = defineProps({
  title: String,
  // [{ start, size, label, note?, kind? }] in address order. `start` defaults to the previous end.
  regions: { type: Array, required: true },
  height: { type: Number, default: 320 },
  legend: Object, // { kind: 'meaning' }
})

const rows = computed(() => {
  let next = 0
  const placed = props.regions.map((region) => {
    const start = region.start ?? next
    next = start + region.size
    return { ...region, start }
  })
  const total = placed.reduce((sum, region) => sum + region.size, 0)
  return placed.map((region) => ({
    ...region,
    px: Math.round(Math.min(150, Math.max(34, (region.size / total) * props.height))),
  }))
})
const end = computed(() => {
  const last = rows.value.at(-1)
  return last.start + last.size
})
</script>

<template>
  <figure class="dg memory-map">
    <div v-if="title" class="dg-title">{{ title }}</div>
    <div v-for="region in rows" :key="region.start + region.label" class="row">
      <code class="address">{{ formatAddress(region.start) }}</code>
      <div class="dg-box region" :class="`dg-k-${region.kind ?? 'default'}`" :style="{ minHeight: region.px + 'px' }">
        <div class="label" v-html="region.label" />
        <div v-if="region.note" class="dg-note" v-html="region.note" />
      </div>
      <span class="size">{{ formatSize(region.size) }}</span>
    </div>
    <div class="row end"><code class="address">{{ formatAddress(end) }}</code></div>
    <div v-if="legend" class="dg-legend">
      <span v-for="(text, kind) in legend" :key="kind" :class="`dg-k-${kind}`">{{ text }}</span>
    </div>
  </figure>
</template>

<style scoped>
.memory-map { margin-left: 0; margin-right: 0; }
.row { display: grid; grid-template-columns: 96px 1fr 64px; gap: 10px; align-items: start; }
.row + .row { margin-top: 3px; }
.address { padding-top: 2px; color: var(--vp-c-text-2); background: none; padding-left: 0; font-size: 12px; }
.region { padding: 6px 10px; display: flex; flex-direction: column; justify-content: center; }
.label { font-weight: 600; }
.size { padding-top: 4px; color: var(--vp-c-text-2); font-size: 12px; text-align: right; }
.end { margin-top: -2px; }
@media (max-width: 480px) {
  .row { grid-template-columns: 82px 1fr; }
  .size { display: none; }
}
</style>
