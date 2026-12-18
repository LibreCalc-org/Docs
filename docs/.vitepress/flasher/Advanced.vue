<!-- SPDX-License-Identifier: GPL-3.0-only -->
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { Dfu, DFU_STATES, dfuInterfaces, integer, isDfuSe, parseDfuSe } from './dfu.js'
import { supported } from './usb.js'

const usbSupported = ref(true)
const client = shallowRef(null)
const targets = ref([])
const selected = ref(0)
const detectedVersion = ref(0x0110)
const protocol = ref('auto')
const operation = ref('download')
const file = shallowRef(null)
const fileBytes = shallowRef(null)
const selectedImages = ref([])
const address = ref('')
const length = ref('')
const transferSize = ref('')
const filename = ref('firmware.bin')
const detachTimeout = ref('1000')
const force = ref(false)
const leave = ref(false)
const reset = ref(false)
const massErase = ref(false)
const willReset = ref(false)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const progress = ref(null)
const stage = ref('')
const log = ref([])
const logElement = ref(null)

const target = computed(() => targets.value[selected.value])
const images = computed(() => fileBytes.value && isDfuSe(fileBytes.value) ? parseDfuSe(fileBytes.value, target.value?.alternateSetting) : [])
const dfuse = computed(() => protocol.value === 'dfuse' || protocol.value === 'auto' && detectedVersion.value === 0x011a)
const runtime = computed(() => target.value?.protocol === 1)
const transfer = computed(() => ['download', 'upload'].includes(operation.value))
const needsAddress = computed(() => dfuse.value && (transfer.value || operation.value === 'leave'))
const canRun = computed(() => client.value && !busy.value &&
  (!runtime.value || ['detach', 'reset'].includes(operation.value)) &&
  (operation.value !== 'download' || fileBytes.value && (!dfuse.value || !images.value.length || selectedImages.value.length)) &&
  (!(['erase', 'unprotect'].includes(operation.value) || operation.value === 'download' && dfuse.value && massErase.value) || force.value))

watch(dfuse, (value) => {
  if (!value && ['erase', 'unprotect', 'leave'].includes(operation.value)) operation.value = 'download'
})

watch(file, () => task(async () => {
  fileBytes.value = null
  if (!file.value) return
  const bytes = new Uint8Array(await file.value.arrayBuffer())
  if (isDfuSe(bytes)) parseDfuSe(bytes)
  fileBytes.value = bytes
}))

watch(images, (value) => { selectedImages.value = value.map((_, index) => index) })

function append(message) {
  // shortcut: Keep 1,000 live log lines; stream to a file if full-session capture is needed.
  log.value = [...log.value.slice(-999), message]
  nextTick(() => { if (logElement.value) logElement.value.scrollTop = logElement.value.scrollHeight })
}

async function task(action) {
  if (busy.value) return
  busy.value = true
  error.value = notice.value = ''
  progress.value = null
  stage.value = ''
  try {
    await action()
  } catch (e) {
    error.value = e.message
    append(`Error: ${e.message}`)
  } finally {
    busy.value = false
    stage.value = ''
    progress.value = null
  }
}

async function openTarget(device) {
  await client.value?.close()
  client.value = null
  const next = new Dfu(device, target.value, append)
  try {
    await next.open()
    client.value = next
    detectedVersion.value = next.version
    transferSize.value = String(next.transferSize)
    detachTimeout.value = String(next.detachTimeout)
    protocol.value = 'auto'
    if (runtime.value) operation.value = 'detach'
    append(`Connected to ${device.productName || 'USB device'} (${device.vendorId.toString(16).padStart(4, '0')}:${device.productId.toString(16).padStart(4, '0')})`)
  } catch (e) {
    await next.close()
    throw e
  }
}

const connect = () => task(async () => {
  const device = await navigator.usb.requestDevice({ filters: [{ classCode: 0xfe, subclassCode: 1 }] }).catch((e) => {
    if (e.name === 'NotFoundError') return null
    throw e
  })
  if (!device) return
  targets.value = dfuInterfaces(device)
  if (!targets.value.length) throw new Error('the selected device exposes no DFU interfaces')
  selected.value = 0
  await openTarget(device)
})

const disconnect = () => task(async () => {
  await client.value?.close()
  client.value = null
  targets.value = []
  append('Disconnected')
})

const run = () => task(async () => {
  const dfu = client.value
  if (!dfu) throw new Error('connect a DFU device first')
  dfu.transferSize = integer(transferSize.value, 'Transfer size', 65535, 1)
  dfu.version = dfuse.value ? 0x011a : 0x0110
  const options = {
    address: needsAddress.value && address.value.trim() ? integer(address.value, 'Address') : undefined,
    elements: dfuse.value && images.value.length ? selectedImages.value : undefined,
    force: force.value,
    leave: operation.value === 'download' && dfuse.value && leave.value,
    reset: transfer.value && reset.value,
    massErase: operation.value === 'download' && dfuse.value && massErase.value,
    willReset: operation.value === 'download' && dfuse.value && willReset.value,
  }
  append(`Starting ${operation.value}`)
  const onProgress = (phase, fraction) => {
    stage.value = { erase: 'Erasing', write: 'Writing', read: 'Reading' }[phase] ?? phase
    progress.value = fraction
  }
  if (operation.value === 'download') {
    if (!fileBytes.value) throw new Error('choose a firmware file')
    await dfu.download(fileBytes.value, options, onProgress)
    notice.value = options.willReset ? 'Write accepted. The device may have reset; reconnect before the next operation.' : 'Write completed.'
  } else if (operation.value === 'upload') {
    const count = length.value.trim() ? integer(length.value, 'Length', 0xffffffff, 1) : undefined
    const bytes = await dfu.upload({ ...options, length: dfuse.value ? count : undefined, expectedSize: count }, onProgress)
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
    const link = document.createElement('a')
    link.href = url
    link.download = filename.value.trim() || 'firmware.bin'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    if (reset.value) await dfu.reset()
    notice.value = `Read ${bytes.length.toLocaleString()} bytes. File saved as ${link.download}.`
  } else if (operation.value === 'erase' || operation.value === 'unprotect') {
    await dfu.erase({ force: force.value, unprotect: operation.value === 'unprotect' })
    notice.value = operation.value === 'unprotect' ? 'Unprotect command accepted. The device erases and resets; reconnect afterwards.' : 'Mass erase completed.'
  } else if (operation.value === 'detach') {
    await dfu.detach(integer(detachTimeout.value, 'Detach timeout', 65535))
    notice.value = 'Detach command sent. Reconnect to the device when it enters DFU mode.'
  } else if (operation.value === 'reset') {
    await dfu.reset()
    notice.value = 'USB reset sent.'
  } else if (operation.value === 'leave') {
    if (options.address === undefined) throw new Error('enter the address to leave DFU at')
    await dfu.leave(options.address)
    notice.value = 'Leave DFU command sent.'
  }
  if (['detach', 'reset', 'leave', 'unprotect'].includes(operation.value) || options.leave || options.reset || options.willReset) {
    await dfu.close()
    if (client.value === dfu) {
      client.value = null
      targets.value = []
    }
  }
  append(notice.value)
})

function onDisconnect({ device }) {
  if (client.value?.device !== device) return
  client.value = null
  targets.value = []
  append('USB device disconnected')
  if (!busy.value) notice.value = 'Device disconnected. Connect again to continue.'
}

onMounted(() => {
  usbSupported.value = supported()
  if (usbSupported.value) navigator.usb.addEventListener('disconnect', onDisconnect)
})

onBeforeUnmount(() => {
  if (usbSupported.value && typeof navigator !== 'undefined') navigator.usb?.removeEventListener('disconnect', onDisconnect)
  client.value?.close()
})
</script>

<template>
  <div class="advanced-flasher">
    <p v-if="!usbSupported" class="banner danger" role="alert">This browser has no WebUSB. Use Chrome, Edge or Opera.</p>
    <template v-else>
      <div class="connection">
        <div v-if="client" class="device">
          <strong>{{ client.device.productName || 'USB device' }}</strong>
          <span class="muted">{{ client.device.vendorId.toString(16).padStart(4, '0') }}:{{ client.device.productId.toString(16).padStart(4, '0') }}</span>
          <span v-if="client.device.serialNumber" class="serial">{{ client.device.serialNumber }}</span>
        </div>
        <span v-else class="muted">Connect a device to select its DFU interface.</span>
        <button v-if="client" class="button" :disabled="busy" @click="disconnect">Disconnect</button>
        <button v-else class="button brand" :disabled="busy" @click="connect">Connect device</button>
      </div>

      <p v-if="error" class="banner danger" role="alert">{{ error }}</p>
      <p v-else-if="notice" class="banner" role="status">{{ notice }}</p>

      <fieldset :disabled="busy || !client">
        <legend>Device and interface</legend>
        <label class="wide">DFU interface <span class="muted">(-c / -i / -a)</span>
          <select v-model.number="selected" @change="task(() => openTarget(client.device))">
            <option v-if="!targets.length" :value="0">Connect a device first</option>
            <option v-for="(item, index) in targets" :key="index" :value="index">
              Configuration {{ item.configurationValue }}, interface {{ item.interfaceNumber }}, alternate {{ item.alternateSetting }}{{ item.name ? ` — ${item.name}` : '' }}
            </option>
          </select>
        </label>
        <div class="grid">
          <label>Protocol
            <select v-model="protocol">
              <option value="auto">Auto ({{ detectedVersion === 0x011a ? 'DfuSe' : 'DFU' }})</option>
              <option value="dfu">Standard DFU</option>
              <option value="dfuse">ST DfuSe</option>
            </select>
          </label>
          <label>Transfer size <span class="muted">(-t, bytes)</span>
            <input v-model="transferSize" type="text" inputmode="numeric" autocomplete="off" />
          </label>
        </div>
        <p v-if="runtime" class="hint">Runtime interface. Use Detach to enter DFU mode, then connect again.</p>
        <p v-if="target?.name.startsWith('@')" class="memory">{{ target.name }}</p>
      </fieldset>

      <fieldset :disabled="busy || !client">
        <legend>Operation</legend>
        <label>Action
          <select v-model="operation">
            <option value="download">Write to device (-D)</option>
            <option value="upload">Read from device (-U)</option>
            <option value="detach">Detach (-e)</option>
            <option value="reset">USB reset (-R)</option>
            <option v-if="dfuse" value="leave">Leave DFU (-s leave)</option>
            <option v-if="dfuse" value="erase">Mass erase (-s mass-erase)</option>
            <option v-if="dfuse" value="unprotect">Read unprotect (-s unprotect)</option>
          </select>
        </label>
        <label v-if="operation === 'download'" class="file">Firmware file
          <input type="file" @change="file = $event.target.files[0] ?? null" />
        </label>
        <p v-if="operation === 'download'" class="hint">Raw binary or a DFU file. DfuSe files use their embedded addresses and the selected alternate setting.</p>
        <div v-if="operation === 'download' && dfuse && images.length > 1" class="options" role="group" aria-label="Images to write">
          <strong>Images to write</strong>
          <label v-for="(image, index) in images" :key="index" class="check">
            <input v-model="selectedImages" type="checkbox" :value="index" />
            <code>0x{{ image.address.toString(16).padStart(8, '0') }}</code> ({{ image.payload.length.toLocaleString() }} bytes)
          </label>
        </div>
        <div v-if="needsAddress || operation === 'upload'" class="grid">
          <label v-if="needsAddress">Address <span class="muted">(-s, decimal or hex)</span>
            <input v-model="address" type="text" placeholder="0x08000000" autocomplete="off" spellcheck="false" />
            <span v-if="operation === 'download'" class="hint">Leave blank for a DfuSe file.</span>
          </label>
          <label v-if="operation === 'upload'">{{ dfuse ? 'Read length (-s, bytes)' : 'Expected size (-Z, bytes)' }}
            <input v-model="length" type="text" :placeholder="dfuse ? 'To end of memory region' : 'Optional; used for progress'" autocomplete="off" />
          </label>
          <label v-if="operation === 'upload'">Save as
            <input v-model="filename" type="text" autocomplete="off" />
          </label>
        </div>
        <label v-if="operation === 'detach'">Detach timeout <span class="muted">(milliseconds)</span>
          <input v-model="detachTimeout" type="text" inputmode="numeric" autocomplete="off" />
        </label>

        <div v-if="transfer || ['erase', 'unprotect'].includes(operation)" class="options">
          <label class="check"><input v-model="force" type="checkbox" /> Force (-s force)</label>
          <span class="hint">Required for mass erase and unprotect. Bypasses memory-map and firmware-ID checks.</span>
          <template v-if="operation === 'download' && dfuse">
            <label class="check"><input v-model="massErase" type="checkbox" /> Mass erase before writing</label>
            <label class="check"><input v-model="leave" type="checkbox" /> Leave DFU after writing</label>
            <label class="check"><input v-model="willReset" type="checkbox" /> Device will reset during the write (-s will-reset)</label>
          </template>
          <label v-if="transfer" class="check"><input v-model="reset" type="checkbox" /> USB reset after transfer (-R)</label>
        </div>
        <button class="button brand run" :disabled="!canRun" @click="run">{{ busy ? 'Working…' : 'Run operation' }}</button>
        <div v-if="stage" class="progress" role="status">
          {{ stage }}{{ progress === null ? '…' : ` (${Math.round(progress * 100)}%)` }}
          <progress :value="progress === null ? undefined : progress" max="1" :aria-label="stage" />
        </div>
      </fieldset>

      <section class="output" aria-label="Operation log">
        <div class="log-heading">
          <h3>Logs</h3>
          <div class="row">
            <button class="link" :disabled="!client || busy" @click="task(async () => { const status = await client.status(); notice = `${DFU_STATES[status.state]} (status ${status.status})` })">Get status</button>
            <button class="link" :disabled="busy || !log.length" @click="log = []">Clear</button>
          </div>
        </div>
        <pre ref="logElement" tabindex="0" role="log" aria-label="USB requests and results" aria-live="off">{{ log.length ? log.join('\n') : 'USB requests and results appear here.' }}</pre>
      </section>
    </template>
  </div>
</template>

<style scoped>
.advanced-flasher { margin-top: 24px; }
.connection { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 20px; border: 1px solid var(--vp-c-divider); border-radius: 12px; background: var(--vp-c-bg-soft); }
.device, .row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-width: 0; }
.serial, .memory { overflow-wrap: anywhere; font-family: var(--vp-font-family-mono); font-size: 12px; }
.muted, .hint { color: var(--vp-c-text-2); }
.hint { display: block; font-size: 13px; line-height: 1.5; margin: 6px 0 0; }
.banner { margin: 16px 0 0; padding: 12px 16px; border-radius: 8px; background: var(--vp-c-default-soft); white-space: pre-wrap; }
.banner.danger { background: var(--vp-c-danger-soft); color: var(--vp-c-danger-1); }
fieldset { min-width: 0; margin-top: 24px; padding: 0; border: 0; }
legend { padding: 0; margin-bottom: 12px; font-size: 16px; font-weight: 600; }
label { display: block; min-width: 0; font-size: 14px; }
label + label, .file, .grid { margin-top: 12px; }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.grid label { margin: 0; }
select, input[type='text'] { display: block; width: 100%; min-width: 0; min-height: 36px; margin-top: 6px; padding: 6px 10px; border: 1px solid var(--vp-c-divider); border-radius: 6px; background: var(--vp-c-bg); color: var(--vp-c-text-1); }
select { text-overflow: ellipsis; }
input[type='file'] { display: block; max-width: 100%; margin-top: 8px; }
.options { margin-top: 16px; }
.check { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
input[type='checkbox'] { width: 16px; height: 16px; accent-color: var(--vp-c-brand-1); }
.button { flex-shrink: 0; padding: 0 16px; line-height: 36px; border-radius: 8px; font-weight: 500; font-size: 14px; border: 1px solid var(--vp-c-divider); background: var(--vp-c-bg); cursor: pointer; }
.button.brand { border-color: transparent; background: var(--vp-c-brand-3); color: var(--vp-c-white); }
.button.brand:hover:not(:disabled) { background: var(--vp-c-brand-2); }
.run { margin-top: 20px; }
button:disabled, fieldset:disabled input, fieldset:disabled select { opacity: 0.5; cursor: not-allowed; }
button:focus-visible, input:focus-visible, select:focus-visible, pre:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; }
.progress { margin-top: 12px; font-size: 13px; color: var(--vp-c-text-2); }
progress { display: block; width: 100%; height: 6px; margin-top: 6px; accent-color: var(--vp-c-brand-1); }
.output { margin-top: 28px; }
.log-heading { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.log-heading h3 { margin: 0; font-size: 16px; }
.row { gap: 16px; }
.link { color: var(--vp-c-brand-1); font-size: 13px; font-weight: 500; }
.output pre { max-height: 280px; min-height: 96px; margin: 12px 0 0; padding: 14px 16px; border: 1px solid var(--vp-c-divider); border-radius: 8px; background: var(--vp-code-block-bg); font-size: 12px; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; overflow: auto; }
@media (max-width: 540px) { .grid { grid-template-columns: 1fr; } .connection { align-items: flex-start; flex-wrap: wrap; } }
</style>
