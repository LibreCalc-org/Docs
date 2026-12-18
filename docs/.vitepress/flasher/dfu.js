// SPDX-License-Identifier: GPL-3.0-only
export const VENDOR_ID = 0x0483
export const ROM_PRODUCT_ID = 0xdf11
export const LIBRECALC_PRODUCT_ID = 0xa291

const INTERNAL_FLASH = 0x08000000
export const SLOT_A = 0x90000000
export const SLOT_B = 0x90400000
export const EXTERNAL_FLASH_END = 0x90800000

const DNLOAD = 0x01
const UPLOAD = 0x02
const GETSTATUS = 0x03
const CLRSTATUS = 0x04
const ABORT = 0x06
const STATE_IDLE = 2
const STATE_DNLOAD_BUSY = 4
const STATE_DNLOAD_IDLE = 5
const STATE_ERROR = 10
const SET_ADDRESS = 0x21
const ERASE = 0x41
const TRANSFER_SIZE = 1024

const ROM_LAYOUT = '@Internal Flash   /0x08000000/8*128Kg'
const LIBRECALC_LAYOUT = '@Flash/0x08000000/04*128Kg/0x90000000/08*004Kg,01*032Kg,127*064Kg'

const hex = (n) => '0x' + (n >>> 0).toString(16).padStart(8, '0')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export const DFU_STATES = ['appIDLE', 'appDETACH', 'dfuIDLE', 'dfuDNLOAD_SYNC', 'dfuDNBUSY',
  'dfuDNLOAD_IDLE', 'dfuMANIFEST_SYNC', 'dfuMANIFEST', 'dfuMANIFEST_WAIT_RESET', 'dfuUPLOAD_IDLE', 'dfuERROR']
const STATUS_NAMES = ['OK', 'errTARGET', 'errFILE', 'errWRITE', 'errERASE', 'errCHECK_ERASED',
  'errPROG', 'errVERIFY', 'errADDRESS', 'errNOTDONE', 'errFIRMWARE', 'errVENDOR', 'errUSBR', 'errPOR', 'errUNKNOWN', 'errSTALLEDPKT']
const REQUEST_NAMES = ['DETACH', 'DNLOAD', 'UPLOAD', 'GETSTATUS', 'CLRSTATUS', 'GETSTATE', 'ABORT']

export function integer(value, name, max = 0xffffffff, min = 0) {
  if (!/^(0x[\da-f]+|\d+)$/i.test(String(value).trim())) throw new Error(`${name} must be a decimal or hexadecimal integer`)
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < min || number > max) throw new Error(`${name} must be between ${min} and ${max}`)
  return number
}

export function dfuInterfaces(device) {
  return device.configurations.flatMap((configuration) => configuration.interfaces.flatMap((intf) =>
    intf.alternates.filter((alt) => alt.interfaceClass === 0xfe && alt.interfaceSubclass === 1).map((alt) => ({
      configurationValue: configuration.configurationValue,
      interfaceNumber: intf.interfaceNumber,
      alternateSetting: alt.alternateSetting,
      protocol: alt.interfaceProtocol,
      name: alt.interfaceName || '',
    }))))
}

export function dfuSuffix(bytes) {
  const end = bytes.length
  if (end < 16 || String.fromCharCode(...bytes.subarray(end - 8, end - 5)) !== 'UFD') return null
  if (bytes[end - 5] !== 16) throw new Error('unsupported DFU suffix length')
  const view = new DataView(bytes.buffer, bytes.byteOffset, end)
  let crc = 0xffffffff
  for (const byte of bytes.subarray(0, end - 4)) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  if ((crc >>> 0) !== view.getUint32(end - 4, true)) throw new Error('invalid DFU checksum')
  return { productId: view.getUint16(end - 14, true), vendorId: view.getUint16(end - 12, true), version: view.getUint16(end - 10, true) }
}

export const isDfuSe = (bytes) => bytes.length >= 5 && new TextDecoder().decode(bytes.subarray(0, 5)) === 'DfuSe'

export function parseDfuSe(bytes, alternateSetting) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const text = (from, to) => new TextDecoder().decode(bytes.subarray(from, to))
  if (bytes.length < 11 + 274 + 16 || !isDfuSe(bytes)) throw new Error('not a DfuSe .dfu file')
  if (bytes[5] !== 1 || !bytes[10] || view.getUint32(6, true) !== bytes.length - 16) throw new Error('invalid DfuSe image header')
  if (dfuSuffix(bytes)?.version !== 0x011a) throw new Error('not a DfuSe 1.1a image')
  const segments = []
  let at = 11
  for (let target = 0; target < bytes[10]; target++) {
    if (at + 274 > bytes.length - 16 || text(at, at + 6) !== 'Target') throw new Error('invalid DfuSe target header')
    const alt = bytes[at + 6]
    const end = at + 274 + view.getUint32(at + 266, true)
    const count = view.getUint32(at + 270, true)
    at += 274
    if (end > bytes.length - 16) throw new Error('invalid DfuSe target size')
    for (let i = 0; i < count; i++) {
      if (at + 8 > end) throw new Error('truncated DfuSe element header')
      const address = view.getUint32(at, true)
      const size = view.getUint32(at + 4, true)
      at += 8
      if (at + size > end || address + size > 0x100000000) throw new Error('invalid DfuSe element range')
      if (alternateSetting === undefined || alt === alternateSetting) segments.push({ address, payload: bytes.subarray(at, at + size) })
      at += size
    }
    if (at !== end) throw new Error('invalid DfuSe target size')
  }
  if (at !== bytes.length - 16) throw new Error('invalid DfuSe image size')
  return segments
}

// A DfuSe interface name such as "@Flash/0x08000000/04*128Kg", as a list of sectors.
export function parseLayout(name) {
  const parts = name.split('/').slice(1)
  const sectors = []
  for (let i = 0; i + 1 < parts.length; i += 2) {
    let address = parseInt(parts[i], 16)
    for (const region of parts[i + 1].split(',')) {
      const match = region.trim().match(/^(\d+)\*\s*(\d+)([BKMG])([a-g])?$/i)
      if (!match) continue
      const count = Number(match[1])
      const size = Number(match[2]) * { B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 }[match[3].toUpperCase()]
      const permissions = match[4] ? match[4].toLowerCase().charCodeAt(0) - 96 : 7
      if (!Number.isInteger(address) || address < 0 || !size || sectors.length + count > 65536 || address + count * size > 0x100000000) throw new Error('invalid DFU memory layout')
      for (let j = 0; j < count; j++) {
        sectors.push({ start: address, end: address + size, readable: !!(permissions & 1), erasable: !!(permissions & 2), writable: !!(permissions & 4) })
        address += size
      }
    }
  }
  return sectors
}

// The segments of a custom image to write to slot B. A .dfu's internal-flash segments are
// dropped and slot A segments are moved to slot B; a .bin is written at the start of slot B.
export function slotBSegments(bytes) {
  let segments
  if (isDfuSe(bytes)) {
    const external = parseDfuSe(bytes).filter((s) => s.address >= SLOT_A)
    if (!external.length) throw new Error('the .dfu has nothing for external flash')
    const inSlotB = external.filter((s) => s.address >= SLOT_B)
    segments = inSlotB.length ? inSlotB : external.map((s) => ({ address: s.address + SLOT_B - SLOT_A, payload: s.payload }))
  } else {
    if (!bytes.length) throw new Error('the file is empty')
    segments = [{ address: SLOT_B, payload: bytes }]
  }
  for (const s of segments) {
    if (s.address + s.payload.length > EXTERNAL_FLASH_END) throw new Error(`the image does not fit in slot B (${hex(s.address)})`)
  }
  return segments
}

export class Dfu {
  #device

  constructor(device, target = null, onLog = () => {}) {
    this.#device = device
    this.target = target
    this.interfaceNumber = target?.interfaceNumber ?? 0
    this.transferSize = TRANSFER_SIZE
    this.version = target ? 0x0110 : 0x011a
    this.attributes = null
    this.detachTimeout = 1000
    this.timeout = 120_000
    this.onLog = onLog
  }

  get device() { return this.#device }
  get dfuse() { return this.version === 0x011a }

  static async choose(productId) {
    return new Dfu(await navigator.usb.requestDevice({ filters: [{ vendorId: VENDOR_ID, productId }] }))
  }

  async open() {
    const device = this.#device
    try {
      if (!device.opened) await device.open()
    } catch (error) {
      if (error.name === 'SecurityError') {
        throw new Error('no permission to open the USB device; check its USB permissions or driver')
      }
      throw error
    }
    const configuration = this.target?.configurationValue ?? device.configuration?.configurationValue ?? 1
    if (device.configuration?.configurationValue !== configuration) await device.selectConfiguration(configuration)
    if (!device.configuration.interfaces.find((intf) => intf.interfaceNumber === this.interfaceNumber)?.claimed) await device.claimInterface(this.interfaceNumber)
    if (this.target) {
      await device.selectAlternateInterface(this.interfaceNumber, this.target.alternateSetting)
      // The DFU functional descriptor supplies transfer size, detach policy and protocol version.
      try {
        const index = device.configurations.findIndex((config) => config.configurationValue === configuration)
        const setup = { requestType: 'standard', recipient: 'device', request: 6, value: 0x0200 | index, index: 0 }
        const header = await device.controlTransferIn(setup, 9)
        if (header.status !== 'ok' || header.data?.byteLength < 9) throw new Error('missing configuration descriptor')
        const result = await device.controlTransferIn(setup, header.data.getUint16(2, true))
        if (result.status !== 'ok' || !result.data) throw new Error('missing configuration descriptor')
        const view = result.data
        let currentInterface = -1
        let found = false
        for (let at = 0; at + 2 <= view.byteLength;) {
          const length = view.getUint8(at)
          const type = view.getUint8(at + 1)
          if (length < 2 || at + length > view.byteLength) throw new Error('invalid USB descriptor length')
          if (type === 4 && length >= 9) currentInterface = view.getUint8(at + 2)
          if (type === 0x21 && length >= 9 && currentInterface === this.interfaceNumber) {
            this.attributes = view.getUint8(at + 2)
            this.detachTimeout = view.getUint16(at + 3, true)
            this.transferSize = view.getUint16(at + 5, true) || TRANSFER_SIZE
            this.version = view.getUint16(at + 7, true)
            found = true
            break
          }
          at += length
        }
        if (!found) throw new Error('missing DFU functional descriptor')
      } catch (error) {
        this.onLog(`${error.message}; using DFU 1.1 and 1024-byte transfers unless overridden`)
      }
      if (this.target.name.startsWith('@')) this.version = 0x011a
      this.onLog(`Selected configuration ${configuration}, interface ${this.interfaceNumber}, alternate ${this.target.alternateSetting}`)
    }
  }

  async close() {
    if (this.#device.opened) await this.#device.close().catch(() => {})
  }

  // Selects the first alternate setting whose layout covers `address` and returns its sectors.
  async selectMemory(address, fallback) {
    for (const alternate of this.#device.configuration.interfaces.find((intf) => intf.interfaceNumber === this.interfaceNumber).alternates) {
      const sectors = parseLayout(alternate.interfaceName || fallback)
      if (sectors.some((s) => s.start <= address && address < s.end)) {
        await this.#device.selectAlternateInterface(this.interfaceNumber, alternate.alternateSetting)
        return sectors
      }
    }
    throw new Error(`the calculator offers no DFU memory at ${hex(address)}`)
  }

  async #transfer(input, request, value, payload) {
    if (!Number.isInteger(value) || value < 0 || value > 0xffff) throw new Error('DFU block number exceeds 65535')
    const length = input ? payload : payload.byteLength
    this.onLog(`${input ? 'IN' : 'OUT'} ${REQUEST_NAMES[request]} value=${value} interface=${this.interfaceNumber} length=${length}`)
    const setup = { requestType: 'class', recipient: 'interface', request, value, index: this.interfaceNumber }
    let timer
    try {
      const result = await Promise.race([
        input ? this.#device.controlTransferIn(setup, payload) : this.#device.controlTransferOut(setup, payload),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('USB transfer timed out')), this.timeout) }),
      ])
      if (result.status !== 'ok') throw new Error(`DFU ${REQUEST_NAMES[request]} failed (${result.status})`)
      if (input && !result.data || !input && result.bytesWritten !== undefined && result.bytesWritten !== length) throw new Error(`short DFU ${REQUEST_NAMES[request]} transfer`)
      return input ? new Uint8Array(result.data.buffer, result.data.byteOffset, result.data.byteLength) : result
    } catch (error) {
      if (error.message === 'USB transfer timed out') await this.close()
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  async status() {
    const bytes = await this.#transfer(true, GETSTATUS, 0, 6)
    if (bytes.length !== 6) throw new Error('invalid DFU_GETSTATUS reply')
    const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    this.onLog(`${DFU_STATES[bytes[4]] ?? bytes[4]} / ${STATUS_NAMES[bytes[0]] ?? bytes[0]}`)
    return { status: d.getUint8(0), pollTimeout: d.getUint8(1) | (d.getUint8(2) << 8) | (d.getUint8(3) << 16), state: d.getUint8(4) }
  }

  async #control(request) {
    await this.#transfer(false, request, 0, new Uint8Array(0))
  }

  async clearToIdle() {
    let status = await this.status()
    if (status.state === STATE_ERROR) {
      await this.#control(CLRSTATUS)
      status = await this.status()
    }
    if (status.state === STATE_DNLOAD_IDLE || status.state === 9) {
      await this.#control(ABORT)
      status = await this.status()
    }
    if (status.status !== 0 || status.state !== STATE_IDLE) throw new Error(`device is ${DFU_STATES[status.state] ?? status.state}; enter DFU mode before transferring`)
    return status
  }

  async #download(block, data, { manifest = false, willReset = false } = {}) {
    // Only a disconnect after an acknowledged write may count as an expected reset.
    await this.#transfer(false, DNLOAD, block, data)
    const deadline = Date.now() + this.timeout
    try {
      for (;;) {
        const status = await this.status()
        if (status.status !== 0) throw new Error(`DFU ${STATUS_NAMES[status.status] ?? status.status} in ${DFU_STATES[status.state] ?? status.state}`)
        if ([STATE_IDLE, STATE_DNLOAD_IDLE].includes(status.state) || manifest && status.state === 8) return
        if (![3, STATE_DNLOAD_BUSY, ...(manifest ? [6, 7] : [])].includes(status.state)) throw new Error(`unexpected DFU state ${DFU_STATES[status.state] ?? status.state}`)
        if (Date.now() + status.pollTimeout > deadline) throw new Error('DFU operation timed out')
        await sleep(Math.max(status.pollTimeout, 1))
      }
    } catch (error) {
      if ((willReset || manifest) && ['NetworkError', 'NotFoundError'].includes(error.name)) {
        this.onLog('Device disconnected after the accepted transfer')
        return
      }
      throw error
    }
  }

  async #command(command, address, willReset = false) {
    const buffer = new Uint8Array(address === undefined ? 1 : 5)
    buffer[0] = command
    if (address !== undefined) new DataView(buffer.buffer).setUint32(1, integer(address, 'Address'), true)
    await this.#download(0, buffer, { willReset })
    if (!willReset) await this.clearToIdle()
  }

  checkRange(address, length, sectors, permission, force = false) {
    integer(address, 'Address')
    integer(length, 'Length', 0x100000000, 1)
    if (address + length > 0x100000000) throw new Error('address plus length exceeds the 32-bit memory range')
    if (force) return
    let at = address
    while (at < address + length) {
      const sector = sectors.find((s) => s.start <= at && at < s.end)
      if (!sector || sector[permission] === false) throw new Error(`${hex(at)} is outside ${permission} memory; check the selected alternate setting`)
      at = Math.min(address + length, sector.end)
    }
  }

  async write(segments, sectors, onProgress = () => {}, { force = false, massErased = false, willReset = false } = {}) {
    integer(this.transferSize, 'Transfer size', 0xffff, 1)
    for (const s of segments) this.checkRange(s.address, s.payload.length, sectors, 'writable', force)
    const touched = (s) => sectors.filter((sector) => sector.end > s.address && sector.start < s.address + s.payload.length)
    const toErase = [...new Set(segments.flatMap((s) => touched(s).map((sector) => sector.start)))]
    const total = segments.reduce((n, s) => n + s.payload.length, 0) || 1
    const erased = new Set()
    let written = 0
    await this.clearToIdle()
    for (const segment of segments) {
      for (const { start } of touched(segment)) {
        if (erased.has(start) || massErased || sectors.find((s) => s.start === start)?.erasable === false) continue
        onProgress('erase', erased.size / toErase.length)
        await this.clearToIdle()
        await this.#command(ERASE, start)
        erased.add(start)
      }
      for (let offset = 0; offset < segment.payload.length; offset += this.transferSize) {
        const chunk = segment.payload.subarray(offset, offset + this.transferSize)
        // Devices can use their advertised transfer size for block offsets even when -t is smaller.
        await this.#command(SET_ADDRESS, segment.address + offset)
        await this.#download(2, chunk, { willReset: willReset && written + chunk.length === total })
        written += chunk.length
        onProgress('write', written / total)
      }
    }
  }

  async download(bytes, options = {}, onProgress = () => {}) {
    if (this.target?.protocol === 1) throw new Error('detach the runtime interface to enter DFU mode before transferring')
    integer(this.transferSize, 'Transfer size', 0xffff, 1)
    const suffix = dfuSuffix(bytes)
    if (suffix && !options.force && ((suffix.vendorId !== 0xffff && suffix.vendorId !== this.device.vendorId) ||
        (suffix.productId !== 0xffff && suffix.productId !== this.device.productId))) throw new Error('DFU suffix does not match the selected device; use the matching firmware or force')
    if (this.attributes !== null && !(this.attributes & 1)) throw new Error('device does not advertise download support')
    if (this.dfuse) {
      if (isDfuSe(bytes) && options.address !== undefined) throw new Error('DfuSe files contain their own addresses; clear the raw address field')
      let segments = isDfuSe(bytes) ? parseDfuSe(bytes, this.target?.alternateSetting) : [{ address: integer(options.address, 'Address'), payload: suffix ? bytes.subarray(0, -16) : bytes }]
      if (isDfuSe(bytes) && options.elements !== undefined) {
        if (!Array.isArray(options.elements) || options.elements.some((index) => !Number.isInteger(index) || index < 0 || index >= segments.length)) throw new Error('invalid DfuSe image selection')
        segments = segments.filter((_, index) => options.elements.includes(index))
      }
      if (!segments.length) throw new Error('the file contains no image for the selected alternate setting')
      const sectors = parseLayout(this.target?.name ?? '')
      for (const s of segments) this.checkRange(s.address, s.payload.length, sectors, 'writable', options.force)
      if (options.massErase) await this.erase(options)
      await this.write(segments, sectors, onProgress, { ...options, massErased: options.massErase })
      if (options.leave) await this.leave(segments[0].address)
    } else {
      if (isDfuSe(bytes) || options.address !== undefined) throw new Error('addresses and DfuSe images require a DfuSe interface')
      const payload = suffix ? bytes.subarray(0, -16) : bytes
      if (!payload.length || Math.ceil(payload.length / this.transferSize) > 0xffff) throw new Error('invalid file size for the selected transfer size')
      await this.clearToIdle()
      let block = 0
      for (let offset = 0; offset < payload.length; offset += this.transferSize) {
        await this.#download(block++, payload.subarray(offset, offset + this.transferSize))
        onProgress('write', Math.min(1, (offset + this.transferSize) / payload.length))
      }
      await this.#download(block, new Uint8Array(0), { manifest: true })
    }
    if (options.reset && this.device.opened) await this.reset()
  }

  async upload({ address, length, expectedSize = 0, force = false } = {}, onProgress = () => {}) {
    if (this.target?.protocol === 1) throw new Error('detach the runtime interface to enter DFU mode before transferring')
    integer(this.transferSize, 'Transfer size', 0xffff, 1)
    if (this.attributes !== null && !(this.attributes & 2)) throw new Error('device does not advertise upload support')
    const sectors = parseLayout(this.target?.name ?? '')
    if (this.dfuse) {
      address = integer(address, 'Address')
      length ??= sectors.find((s) => s.start <= address && address < s.end)?.end - address
      this.checkRange(address, length, sectors, 'readable', force)
    } else if (address !== undefined) throw new Error('a raw address requires a DfuSe interface')
    await this.clearToIdle()
    const parts = []
    let total = 0
    let block = 0
    try {
      while (length === undefined || total < length) {
        const size = Math.min(this.transferSize, length === undefined ? this.transferSize : length - total)
        if (this.dfuse) {
          if (total) await this.clearToIdle()
          await this.#command(SET_ADDRESS, address + total)
        }
        const part = await this.#transfer(true, UPLOAD, this.dfuse ? 2 : block++, size)
        if (part.length > size) throw new Error('device returned more data than requested')
        parts.push(part)
        total += part.length
        onProgress('read', length || expectedSize ? Math.min(1, total / (length || expectedSize)) : null)
        if (part.length < size) break
      }
      if (this.dfuse && total !== length) throw new Error(`short upload: received ${total} of ${length} bytes`)
    } finally {
      if (this.device.opened) await this.#control(ABORT)
    }
    const bytes = new Uint8Array(total)
    let at = 0
    for (const part of parts) { bytes.set(part, at); at += part.length }
    return bytes
  }

  async erase({ force = false, unprotect = false } = {}) {
    if (!this.dfuse) throw new Error('erase and unprotect require a DfuSe interface')
    if (!force) throw new Error(`${unprotect ? 'unprotect' : 'mass erase'} requires force, as in dfu-util`)
    await this.clearToIdle()
    await this.#command(unprotect ? 0x92 : ERASE, undefined, unprotect)
  }

  async detach(timeout = this.detachTimeout) {
    await this.#transfer(false, 0, integer(timeout, 'Detach timeout', 0xffff), new Uint8Array(0))
    if (this.attributes !== null && !(this.attributes & 8)) await this.reset()
  }

  async reset() { await this.device.reset() }

  // Leaves DFU at the requested address. A disconnect is expected only after the final DNLOAD.
  async leave(address) {
    await this.clearToIdle()
    if (this.dfuse) await this.#command(SET_ADDRESS, address)
    await this.#download(this.dfuse ? 2 : 0, new Uint8Array(0), { manifest: true })
  }
}

// Writes LibreCalc's bootloader through the STM32 ROM bootloader ("DFU in FS Mode") and starts it.
export async function flashBootloader(bytes, onProgress) {
  const segments = parseDfuSe(bytes).filter((s) => s.address < SLOT_A)
  if (!segments.length) throw new Error('the bootloader image has nothing for internal flash')
  const dfu = await Dfu.choose(ROM_PRODUCT_ID)
  await dfu.open()
  try {
    const sectors = await dfu.selectMemory(INTERNAL_FLASH, ROM_LAYOUT)
    await dfu.write(segments, sectors, onProgress)
    onProgress('start', 1)
    await dfu.leave(INTERNAL_FLASH)
  } finally {
    await dfu.close()
  }
}

// Writes external-flash segments through LibreCalc's bootloader in DFU mode.
export async function flashExternal(segments, onProgress) {
  const dfu = await Dfu.choose(LIBRECALC_PRODUCT_ID)
  await dfu.open()
  try {
    const sectors = (await dfu.selectMemory(SLOT_A, LIBRECALC_LAYOUT)).filter((s) => s.start >= SLOT_A)
    await dfu.write(segments, sectors, onProgress)
  } finally {
    await dfu.close()
  }
}
