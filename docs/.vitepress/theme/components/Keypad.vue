<!-- SPDX-License-Identifier: GPL-3.0-only -->
<!-- The N0120 keypad matrix: 9 rows × 6 columns, each key with its bit number (row × 6 + column). -->
<script setup>
const props = defineProps({
  title: String,
  highlight: { type: Array, default: () => [] }, // key numbers to emphasise
  pins: { type: Boolean, default: true },
})

const rows = [
  ['Left', 'Up', 'Down', 'Right', 'OK', 'Back'],
  ['Home', null, 'On/Off', null, null, null],
  ['Shift', 'Alpha', 'x,n,t', 'var', 'Toolbox', '⌫'],
  ['exp', 'ln', 'log', 'i', ',', 'xʸ'],
  ['sin', 'cos', 'tan', 'π', '√', 'x²'],
  ['7', '8', '9', '(', ')', null],
  ['4', '5', '6', '×', '÷', null],
  ['1', '2', '3', '+', '−', null],
  ['0', '.', '×10ˣ', 'Ans', 'EXE', null],
]
const rowPins = ['PA1', 'PA0', 'PA2', 'PA3', 'PA6', 'PA7', 'PA8', 'PA10', 'PA15']
const columnPins = ['PC1', 'PC9 · PC2', 'PC11 · PC3', 'PC4', 'PC5', 'PC6']
</script>

<template>
  <figure class="dg keypad">
    <div v-if="title" class="dg-title">{{ title }}</div>
    <div class="scroll">
      <div class="grid" :class="{ pins }">
        <template v-if="pins">
          <div />
          <code v-for="(pin, column) in columnPins" :key="pin" class="pin">C{{ column }} {{ pin }}</code>
        </template>
        <template v-for="(keys, row) in rows" :key="row">
          <code v-if="pins" class="pin row-pin">R{{ row }} {{ rowPins[row] }}</code>
          <div
            v-for="(key, column) in keys"
            :key="column"
            class="dg-box key"
            :class="key === null ? 'dg-k-free' : highlight.includes(row * 6 + column) ? 'dg-k-brand' : 'dg-k-default'"
          >
            <template v-if="key !== null">
              <span class="name">{{ key }}</span>
              <span class="code">{{ row * 6 + column }}</span>
            </template>
          </div>
        </template>
      </div>
    </div>
    <div v-if="pins" class="dg-note foot">Columns 1 and 2: PC9/PC11 on PCB ≥ 420, PC2/PC3 (analog, ADC3) before.</div>
  </figure>
</template>

<style scoped>
.keypad { margin-left: 0; margin-right: 0; }
.scroll { overflow-x: auto; }
.grid { display: grid; grid-template-columns: repeat(6, minmax(56px, 1fr)); gap: 4px; min-width: 360px; }
.grid.pins { grid-template-columns: 74px repeat(6, minmax(56px, 1fr)); min-width: 440px; }
.pin { background: none; padding: 0; font-size: 10.5px; color: var(--vp-c-text-2); text-align: center; align-self: end; }
.row-pin { align-self: center; text-align: left; }
.key { display: flex; justify-content: space-between; align-items: baseline; padding: 6px 8px; min-height: 34px; }
.name { font-weight: 600; }
.code { font-size: 11px; color: var(--vp-c-text-2); font-family: var(--vp-font-family-mono); }
.foot { margin-top: 6px; }
</style>
