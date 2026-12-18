<!-- SPDX-License-Identifier: GPL-3.0-only -->
<!-- A record laid out byte by byte: one box per field, its width following the field's size. -->
<script setup>
import { computed } from 'vue'

const props = defineProps({
  title: String,
  // [{ name, size, value?, kind? }]; `size: 0` marks a variable-length field.
  fields: { type: Array, required: true },
  offsets: { type: Boolean, default: true },
})

const cells = computed(() => {
  let offset = 0
  return props.fields.map((field) => {
    const cell = { ...field, offset }
    offset += field.size
    return cell
  })
})
const hex = (value) => '0x' + value.toString(16).toUpperCase().padStart(2, '0')
</script>

<template>
  <figure class="dg byte-layout">
    <div v-if="title" class="dg-title">{{ title }}</div>
    <div class="fields">
      <div
        v-for="cell in cells"
        :key="cell.offset + cell.name"
        class="dg-box field"
        :class="`dg-k-${cell.kind ?? 'default'}`"
        :style="{ flexGrow: cell.size || 3, flexBasis: (cell.size || 3) * 14 + 'px' }"
      >
        <div class="meta">
          <code v-if="offsets">{{ hex(cell.offset) }}</code>
          <span>{{ cell.size ? `${cell.size} B` : '…' }}</span>
        </div>
        <div class="name" v-html="cell.name" />
        <div v-if="cell.value" class="dg-note" v-html="cell.value" />
      </div>
    </div>
  </figure>
</template>

<style scoped>
.byte-layout { margin-left: 0; margin-right: 0; }
.fields { display: flex; flex-wrap: wrap; gap: 4px; }
.field { min-width: 76px; padding: 6px 8px; }
.meta { display: flex; justify-content: space-between; gap: 6px; font-size: 11px; color: var(--vp-c-text-2); }
.meta code { background: none; padding: 0; font-size: 11px; color: inherit; }
.name { font-weight: 600; word-break: break-word; }
</style>
