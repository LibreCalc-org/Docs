<!-- SPDX-License-Identifier: GPL-3.0-only -->
<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { Calculator, supported, VENDOR_ID, PRODUCT_ID } from './usb.js'
import { deleteApp, installLca, installNwa, isLca, listApps, SLOT_A, SLOT_B, SLOT_DEFAULT } from './lcnwa.js'
import { deleteScript, listScripts, pullScript, pushScript, runScript, scriptName } from './lcpy.js'

const props = defineProps({ mode: { type: String, required: true } })

const usbSupported = ref(true)
const calculator = shallowRef(null)
const busy = ref(false)
const error = ref('')
const notice = ref('')

const apps = ref(null)
const queue = ref([])
const slot = ref(SLOT_DEFAULT)
const linkerProgress = ref(null)
let linker = null

const scripts = ref(null)
const runAfterSending = ref(false)

const connected = computed(() => calculator.value !== null)
const serial = computed(() => calculator.value?.device.serialNumber ?? '')

async function task(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    await action()
  } catch (e) {
    if (e.name !== 'NotFoundError' || connected.value) error.value = e.message
  } finally {
    busy.value = false
  }
}

const connect = () => task(async () => {
  const chosen = await Calculator.choose()
  await chosen.open()
  calculator.value = chosen
  await refresh()
})

const disconnect = () => task(async () => {
  reconnecting = false
  await calculator.value?.close()
  calculator.value = null
  apps.value = scripts.value = null
})

async function refresh() {
  if (props.mode === 'apps') apps.value = await listApps(calculator.value)
  else scripts.value = await listScripts(calculator.value)
}

let reconnecting = false

function onDisconnect({ device }) {
  if (calculator.value?.device === device) {
    calculator.value = null
    apps.value = scripts.value = null
    reconnecting = true
    notice.value = 'The calculator disconnected. It does that when it changes apps; it reconnects when it comes back.'
  }
}

// Leaving an app makes the calculator drop off USB and come back as a new device.
function onConnect({ device }) {
  if (!reconnecting || calculator.value || device.vendorId !== VENDOR_ID || device.productId !== PRODUCT_ID) return
  reconnecting = false
  const next = new Calculator(device)
  task(async () => {
    await next.open()
    calculator.value = next
    await refresh()
  })
}

onMounted(async () => {
  usbSupported.value = supported()
  if (!usbSupported.value) return
  navigator.usb.addEventListener('disconnect', onDisconnect)
  navigator.usb.addEventListener('connect', onConnect)
  const remembered = await Calculator.remembered()
  if (remembered) task(async () => {
    await remembered.open()
    calculator.value = remembered
    await refresh()
  })
})

onBeforeUnmount(() => {
  if (!usbSupported.value) return
  navigator.usb.removeEventListener('disconnect', onDisconnect)
  navigator.usb.removeEventListener('connect', onConnect)
})

const readFile = async (file) => new Uint8Array(await file.arrayBuffer())

async function loadLinker() {
  if (!linker) {
    const { Linker } = await import('./linker.js')
    linker = new Linker()
    linker.onProgress = (done, total) => { linkerProgress.value = done / total }
  }
  await linker.load()
  linkerProgress.value = null
  return linker
}

function addApps(event) {
  for (const file of event.target.files) {
    queue.value.push({ file, data: null, kind: file.name.endsWith('.lca') ? 'lca' : 'nwa', status: '', progress: null, done: false })
  }
  event.target.value = ''
  if (queue.value.some((item) => item.kind === 'nwa')) loadLinker().catch((e) => { error.value = e.message })
}

function setData(item, event) {
  item.data = event.target.files[0] ?? null
}

const removeFromQueue = (index) => queue.value.splice(index, 1)

const install = () => task(async () => {
  for (const item of queue.value.filter((item) => !item.done)) {
    item.status = ''
    const onStatus = ({ name, stage, progress, address, size }) => {
      item.progress = stage === 'write' ? progress : null
      item.status = {
        confirm: `${name}: choose where to install it on the calculator`,
        link: `${name}: linking`,
        write: `${name}: writing`,
        done: `${name}: installed at 0x${address?.toString(16).padStart(8, '0')}, ${size} bytes`,
      }[stage]
    }
    try {
      const bytes = await readFile(item.file)
      if (isLca(bytes)) {
        await installLca(calculator.value, bytes, { slot: slot.value, onStatus })
      } else {
        item.status = 'Loading the linker'
        const loaded = await loadLinker()
        const data = item.data ? await readFile(item.data) : null
        await installNwa(calculator.value, ({ address }) => loaded.link({ nwa: bytes, data, address }), { slot: slot.value, onStatus })
      }
      item.done = true
    } catch (e) {
      item.status = `${item.file.name}: ${e.message}`
      item.progress = null
      throw e
    } finally {
      apps.value = await listApps(calculator.value).catch(() => apps.value)
    }
  }
  queue.value = queue.value.filter((item) => !item.done)
})

const removeApp = (app) => task(async () => {
  notice.value = `${app.name}: confirm on the calculator`
  await deleteApp(calculator.value, app.address)
  notice.value = `${app.name}: deleted`
  apps.value = await listApps(calculator.value)
})

const uploadScripts = (event) => task(async () => {
  const files = [...event.target.files]
  event.target.value = ''
  for (const file of files) {
    await pushScript(calculator.value, file.name, await readFile(file))
  }
  scripts.value = await listScripts(calculator.value)
  if (runAfterSending.value && files.length === 1) {
    await runScript(calculator.value, files[0].name)
    notice.value = `Running ${scriptName(files[0].name)}`
  } else {
    notice.value = `Sent ${files.map((f) => scriptName(f.name)).join(', ')}`
  }
})

const download = (name) => task(async () => {
  const source = await pullScript(calculator.value, name)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([source], { type: 'text/x-python' }))
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
})

const run = (name) => task(async () => {
  await runScript(calculator.value, name)
  notice.value = `Running ${name}`
})

const remove = (name) => task(async () => {
  if (!confirm(`Delete ${name} from the calculator?`)) return
  await deleteScript(calculator.value, name)
  scripts.value = await listScripts(calculator.value)
})

const hex = (n) => '0x' + n.toString(16).padStart(8, '0')
const kib = (n) => (n / 1024).toFixed(1) + ' KiB'
</script>

<template>
  <div class="flasher">
    <div v-if="!usbSupported" class="banner danger">
      This browser has no WebUSB. Use a Chromium-based browser (Chrome, Edge, Opera).
    </div>

    <template v-else>
      <div class="connection">
        <div v-if="connected" class="status">
          <span class="dot" />
          Connected to {{ calculator.device.productName || 'the calculator' }}
          <code v-if="serial">{{ serial }}</code>
        </div>
        <div v-else class="status muted">No calculator connected (USB {{ VENDOR_ID.toString(16).padStart(4, '0') }}:{{ PRODUCT_ID.toString(16) }})</div>
        <button v-if="connected" class="button" :disabled="busy" @click="disconnect">Disconnect</button>
        <button v-else class="button brand" :disabled="busy" @click="connect">Connect calculator</button>
      </div>

      <div v-if="error" class="banner danger">{{ error }}</div>
      <div v-else-if="notice" class="banner info">{{ notice }}</div>

      <section v-if="mode === 'apps'" class="panel">
        <p class="hint">Open <strong>Home</strong> on the calculator. It asks where to put each app, and before deleting one.</p>

        <h3>Install apps</h3>
        <label class="button file" :class="{ disabled: !connected || busy }">
          Choose .nwa files
          <input type="file" accept=".nwa,.lca" multiple :disabled="!connected || busy" @change="addApps" />
        </label>

        <ul v-if="queue.length" class="queue">
          <li v-for="(item, index) in queue" :key="index">
            <div class="row">
              <span class="name">{{ item.file.name }}</span>
              <label v-if="item.kind === 'nwa'" class="data">
                {{ item.data ? item.data.name : 'External data (optional)' }}
                <input type="file" :disabled="busy" @change="setData(item, $event)" />
              </label>
              <button class="link" :disabled="busy" @click="removeFromQueue(index)">Remove</button>
            </div>
            <div v-if="item.status" class="item-status">{{ item.status }}</div>
            <progress v-if="item.progress !== null" :value="item.progress" max="1" />
          </li>
        </ul>

        <div v-if="queue.length" class="row">
          <label>Offer first:
            <select v-model.number="slot" :disabled="busy">
              <option :value="SLOT_DEFAULT">Default</option>
              <option :value="SLOT_A">Slot A</option>
              <option :value="SLOT_B">Slot B (replaces a second firmware)</option>
            </select>
          </label>
          <button class="button brand" :disabled="!connected || busy" @click="install">Install</button>
        </div>

        <div v-if="linkerProgress !== null" class="linker">
          Downloading the linker (74 MB, about 22 MB compressed; cached afterwards): {{ Math.round(linkerProgress * 100) }}%
          <progress :value="linkerProgress" max="1" />
        </div>

        <div class="heading">
          <h3>Installed apps</h3>
          <button class="link" :disabled="!connected || busy" @click="task(refresh)">Refresh</button>
        </div>
        <p v-if="!connected" class="muted">Connect the calculator to see its apps.</p>
        <p v-else-if="apps && !apps.length" class="muted">No apps installed.</p>
        <table v-else-if="apps">
          <thead><tr><th>Name</th><th>Address</th><th>Size</th><th /></tr></thead>
          <tbody>
            <tr v-for="app in apps" :key="app.address">
              <td>{{ app.name }}</td>
              <td><code>{{ hex(app.address) }}</code></td>
              <td>{{ kib(app.size) }}</td>
              <td class="actions"><button class="link danger" :disabled="busy" @click="removeApp(app)">Delete</button></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-else class="panel">
        <p class="hint">Open the <strong>Python</strong> app on the calculator and stay on its script list or shell.</p>

        <h3>Send scripts</h3>
        <div class="row">
          <label class="button file" :class="{ disabled: !connected || busy }">
            Choose .py files
            <input type="file" accept=".py,text/x-python" multiple :disabled="!connected || busy" @change="uploadScripts" />
          </label>
          <label><input v-model="runAfterSending" type="checkbox" /> Run it after sending (one file)</label>
        </div>

        <div class="heading">
          <h3>Scripts on the calculator</h3>
          <button class="link" :disabled="!connected || busy" @click="task(refresh)">Refresh</button>
        </div>
        <p v-if="!connected" class="muted">Connect the calculator to see its scripts.</p>
        <p v-else-if="scripts && !scripts.length" class="muted">No scripts.</p>
        <table v-else-if="scripts">
          <thead><tr><th>Name</th><th /></tr></thead>
          <tbody>
            <tr v-for="name in scripts" :key="name">
              <td>{{ name }}</td>
              <td class="actions">
                <button class="link" :disabled="busy" @click="run(name)">Run</button>
                <button class="link" :disabled="busy" @click="download(name)">Download</button>
                <button class="link danger" :disabled="busy" @click="remove(name)">Delete</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>

<style scoped>
.flasher { margin-top: 24px; }
.connection {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 16px 20px; border: 1px solid var(--vp-c-divider); border-radius: 12px; background: var(--vp-c-bg-soft);
}
.status { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--vp-c-green-1); }
.muted { color: var(--vp-c-text-2); }
.banner { margin-top: 16px; padding: 12px 16px; border-radius: 8px; white-space: pre-wrap; }
.banner.danger { background: var(--vp-c-danger-soft); color: var(--vp-c-danger-1); }
.banner.info { background: var(--vp-c-default-soft); }
.panel { padding-top: 16px; }
.panel h3 { margin: 24px 0 12px; font-size: 16px; }
.hint { color: var(--vp-c-text-2); }
.heading { display: flex; align-items: baseline; justify-content: space-between; }
.row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 12px; }
.button {
  display: inline-block; padding: 0 16px; line-height: 36px; border-radius: 8px; font-weight: 500; font-size: 14px;
  border: 1px solid var(--vp-c-divider); background: var(--vp-c-bg); cursor: pointer;
}
.button.brand { border-color: transparent; background: var(--vp-c-brand-3); color: var(--vp-c-white); }
.button.brand:hover:not(:disabled) { background: var(--vp-c-brand-2); }
.button:disabled, .button.disabled { opacity: 0.5; cursor: not-allowed; }
.file { position: relative; }
.file input, .data input { position: absolute; inset: 0; opacity: 0; cursor: inherit; }
.data { position: relative; font-size: 13px; color: var(--vp-c-brand-1); cursor: pointer; }
.link { color: var(--vp-c-brand-1); font-size: 14px; font-weight: 500; }
.link.danger { color: var(--vp-c-danger-1); }
.link:disabled { opacity: 0.5; cursor: not-allowed; }
.queue { list-style: none; padding: 0; margin: 12px 0 0; }
.queue li { padding: 8px 0; border-bottom: 1px solid var(--vp-c-divider); margin: 0; }
.queue .row { margin-top: 0; }
.name { font-family: var(--vp-font-family-mono); font-size: 14px; flex: 1; }
.item-status { font-size: 13px; color: var(--vp-c-text-2); margin-top: 4px; }
progress { width: 100%; height: 6px; margin-top: 6px; accent-color: var(--vp-c-brand-1); }
.linker { margin-top: 16px; font-size: 13px; color: var(--vp-c-text-2); }
select { border: 1px solid var(--vp-c-divider); border-radius: 6px; padding: 4px 8px; margin-left: 6px; background: var(--vp-c-bg); }
.flasher table { display: table; width: 100%; margin: 8px 0 0; }
.actions { text-align: right; white-space: nowrap; }
.actions .link + .link { margin-left: 12px; }
</style>
