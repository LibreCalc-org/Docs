<!-- SPDX-License-Identifier: GPL-3.0-only -->
<script setup>
import { onMounted, reactive, ref } from 'vue'
import { withBase } from 'vitepress'
import { flashBootloader, flashExternal, parseDfuSe, slotBSegments, SLOT_A } from './dfu.js'
import { supported } from './usb.js'

const usbSupported = ref(true)
const busy = ref(false)
const error = ref('')
const slotBFile = ref(null)

const newStep = () => reactive({ progress: null, label: '', done: false })
const steps = { bootloader: newStep(), librecalc: newStep(), slotB: newStep() }

onMounted(() => { usbSupported.value = supported() })

async function fetchImage(name) {
  const response = await fetch(withBase(`/flasher/${name}`))
  if (!response.ok) throw new Error(`could not download ${name} (HTTP ${response.status})`)
  return new Uint8Array(await response.arrayBuffer())
}

// Erasing takes the first 15% of the bar, writing the rest.
const reporter = (step, writeLabel) => (stage, fraction) => {
  if (stage === 'erase') Object.assign(step, { progress: fraction * 0.15, label: 'Erasing' })
  else if (stage === 'write') Object.assign(step, { progress: 0.15 + fraction * 0.85, label: writeLabel })
  else Object.assign(step, { progress: 1, label: 'Starting the bootloader' })
}

async function run(step, action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  Object.assign(step, { progress: 0, label: 'Connecting', done: false })
  try {
    await action()
    Object.assign(step, { progress: 1, label: 'Done', done: true })
  } catch (e) {
    Object.assign(step, { progress: null, label: '' })
    if (e.name !== 'NotFoundError') error.value = e.message
  } finally {
    busy.value = false
  }
}

const installBootloader = () => run(steps.bootloader, async () => {
  const image = await fetchImage('librecalc-bootloader.dfu')
  await flashBootloader(image, reporter(steps.bootloader, 'Writing the bootloader'))
})

const installLibreCalc = () => run(steps.librecalc, async () => {
  const segments = parseDfuSe(await fetchImage('librecalc-firmware.dfu')).filter((s) => s.address >= SLOT_A)
  if (!segments.length) throw new Error('the LibreCalc image has nothing for external flash')
  await flashExternal(segments, reporter(steps.librecalc, 'Writing LibreCalc'))
})

function chooseSlotB(event) {
  slotBFile.value = event.target.files[0] ?? null
  Object.assign(steps.slotB, { progress: null, label: '', done: false })
}

const installSlotB = () => run(steps.slotB, async () => {
  const segments = slotBSegments(new Uint8Array(await slotBFile.value.arrayBuffer()))
  await flashExternal(segments, reporter(steps.slotB, `Writing ${slotBFile.value.name}`))
})
</script>

<template>
  <div class="flasher">
    <div v-if="!usbSupported" class="banner danger">
      This browser has no WebUSB. Use a Chromium-based browser (Chrome, Edge, Opera).
    </div>

    <template v-else>
      <div v-if="error" class="banner danger">{{ error }}</div>

      <section class="card" :class="{ done: steps.bootloader.done }">
        <div class="head">
          <span class="badge">{{ steps.bootloader.done ? '✓' : 1 }}</span>
          <h3>Flash the bootloader</h3>
        </div>
        <p class="note">Connect to <strong>DFU in FS Mode</strong>.</p>
        <p>
            Writes the LibreCalc bootloader. You should only do this when told to do so by Librehax.
            If it says Done but the calculator doesn't start LibreCalc, press the RESET button on the back.
        </p>
        <button class="button brand" :disabled="busy" @click="installBootloader">Connect &amp; flash</button>
        <div v-if="steps.bootloader.progress !== null" class="progress">
          <progress :value="steps.bootloader.progress" max="1" />
          {{ steps.bootloader.label }} ({{ Math.round(steps.bootloader.progress * 100) }}%)
        </div>
      </section>

      <section class="card" :class="{ done: steps.librecalc.done }">
        <div class="head">
          <span class="badge">{{ steps.librecalc.done ? '✓' : 2 }}</span>
          <h3>Flash LibreCalc</h3>
        </div>
        <p class="note">Choose <strong>DFU</strong> in the LibreCalc bootloader menu first, then connect to <strong>LibreCalc Calculator</strong>.</p>
        <p>Writes the LibreCalc OS to slot A. You can also use this to safely update LibreCalc to a newer version.</p>
        <button class="button brand" :disabled="busy" @click="installLibreCalc">Connect &amp; flash</button>
        <div v-if="steps.librecalc.progress !== null" class="progress">
          <progress :value="steps.librecalc.progress" max="1" />
          {{ steps.librecalc.label }} ({{ Math.round(steps.librecalc.progress * 100) }}%)
        </div>
      </section>

      <section class="card" :class="{ done: steps.slotB.done }">
        <div class="head">
          <span class="badge">{{ steps.slotB.done ? '✓' : 3 }}</span>
          <h3>Flash slot B</h3>
        </div>
        <p class="note">Choose <strong>DFU</strong> in the LibreCalc bootloader menu first, then connect to <strong>LibreCalc Calculator</strong>.</p>
        <p>
          Optional. Writes a <code>.dfu</code> or <code>.bin</code> firmware image of your choice to slot B, such as the
          <a href="https://my.numworks.com/firmwares/N0120/stable.dfu">official Epsilon firmware</a>.
          The parts of a <code>.dfu</code> below <code>0x90400000</code> (slot A or a bootloader) are ignored, or moved to
          slot B if it has nothing for slot B. Statically linked images will almost certainly not work.
        </p>
        <div class="row">
          <label class="button file" :class="{ disabled: busy }">
            {{ slotBFile ? slotBFile.name : 'Choose a .dfu or .bin file' }}
            <input type="file" accept=".dfu,.bin" :disabled="busy" @change="chooseSlotB" />
          </label>
          <button class="button brand" :disabled="busy || !slotBFile" @click="installSlotB">Connect &amp; flash</button>
        </div>
        <div v-if="steps.slotB.progress !== null" class="progress">
          <progress :value="steps.slotB.progress" max="1" />
          {{ steps.slotB.label }} ({{ Math.round(steps.slotB.progress * 100) }}%)
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.flasher { margin-top: 24px; }
.banner { margin-top: 16px; padding: 12px 16px; border-radius: 8px; white-space: pre-wrap; }
.banner.danger { background: var(--vp-c-danger-soft); color: var(--vp-c-danger-1); }
.card {
  margin-top: 16px; padding: 16px 20px; border: 1px solid var(--vp-c-divider); border-radius: 12px; background: var(--vp-c-bg-soft);
}
.card.done { border-color: var(--vp-c-brand-1); }
.card p { margin: 8px 0; font-size: 14px; }
.head { display: flex; align-items: center; gap: 12px; }
.head h3 { margin: 0; font-size: 16px; }
.badge {
  display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%;
  font-size: 14px; font-weight: 600; border: 1px solid var(--vp-c-divider); background: var(--vp-c-bg); color: var(--vp-c-text-2);
}
.card.done .badge { border-color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1); }
.note { color: var(--vp-c-text-2); }
.row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.button {
  display: inline-block; padding: 0 16px; line-height: 36px; border-radius: 8px; font-weight: 500; font-size: 14px;
  border: 1px solid var(--vp-c-divider); background: var(--vp-c-bg); cursor: pointer;
}
.button.brand { border-color: transparent; background: var(--vp-c-brand-3); color: var(--vp-c-white); }
.button.brand:hover:not(:disabled) { background: var(--vp-c-brand-2); }
.button:disabled, .button.disabled { opacity: 0.5; cursor: not-allowed; }
.file { position: relative; }
.file input { position: absolute; inset: 0; opacity: 0; cursor: inherit; }
.progress { margin-top: 12px; font-size: 13px; color: var(--vp-c-text-2); }
progress { display: block; width: 100%; height: 6px; margin-bottom: 4px; accent-color: var(--vp-c-brand-1); }
</style>
