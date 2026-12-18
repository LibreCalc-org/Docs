// SPDX-License-Identifier: GPL-3.0-only
// The browser side of LibreCalc's tools/lcnwa.py: installs, lists and deletes external apps over
// the `LCAP` protocol of apps/home/src/install.rs. Keep the linker script and constants in step
// with lcnwa.py.
import { elfToBinary, externalDataObject } from './elf.js'

export const HOME = {
  magic: 'LCAP',
  notListening: 'does the calculator show Home?',
  statuses: {
    1: 'bad request', 2: 'no such app', 3: 'cancelled on the calculator', 4: 'not enough space',
    5: 'request too large', 6: 'the calculator could not install it', 7: 'the app is open',
  },
}

export const SLOT_DEFAULT = 0
export const SLOT_A = 1
export const SLOT_B = 2

const MAGIC = 0xdec0beba
const HEADER_SIZE = 32
// NWA_RAM in hardware/src/mmio.rs: the kernel gives a running app this RAM.
const RAM_START = 0x24020000
const RAM_LENGTH = 192 * 1024
// Slot B, the largest region an app can go in.
const MAX_APP_SIZE = 4 * 1024 * 1024
const WRITE_SIZE = 4096
// How long the calculator may wait for its user.
const ANSWER_TIMEOUT = 300_000

const hex = (n) => '0x' + n.toString(16)

export function linkerScript(flash, flashLength) {
  return `
MEMORY {
  FLASH (rx) : ORIGIN = ${hex(flash)}, LENGTH = ${hex(flashLength)}
  RAM (rwx) : ORIGIN = ${hex(RAM_START)}, LENGTH = ${hex(RAM_LENGTH)}
}
ENTRY(_start);
SECTIONS {
  .eadk_app_info ORIGIN(FLASH) : {
    LONG(0xDEC0BEBA);
    KEEP(*(.rodata.eadk_api_level))
    LONG(ADDR(.rodata.eadk_app_name) - ORIGIN(FLASH));
    LONG(SIZEOF(.rodata.eadk_app_icon));
    LONG(ADDR(.rodata.eadk_app_icon) - ORIGIN(FLASH));
    LONG(_start - ORIGIN(FLASH));
    LONG(_eadk_app_end - ORIGIN(FLASH));
    LONG(0xDEC0BEBA);
  } >FLASH
  .rodata.eadk_app_name : { KEEP(*(.rodata.eadk_app_name)) } >FLASH
  .rodata.eadk_app_icon : { KEEP(*(.rodata.eadk_app_icon)) } >FLASH
  .text : { . = ALIGN(4); *(.text) *(.text.*) } >FLASH
  .rodata : { *(.rodata) *(.rodata.*) } >FLASH
  .data : {
    . = ALIGN(4);
    _data_section_start_flash = LOADADDR(.data);
    _data_section_start_ram = .;
    *(.data) *(.data.*)
    _data_section_end_ram = .;
  } >RAM AT >FLASH
  /* Unlike nwlink, the size includes .data, so the next app cannot start inside it. */
  _eadk_app_end = LOADADDR(.data) + SIZEOF(.data);
  .bss (NOLOAD) : {
    . = ALIGN(4);
    _bss_section_start_ram = .;
    *(.bss) *(.bss.*) *(COMMON)
    _bss_section_end_ram = .;
  } >RAM
  .heap (NOLOAD) : {
    _heap_start = .;
    . = ORIGIN(RAM) + LENGTH(RAM);
    _heap_end = .;
  } >RAM
}
ASSERT(SIZEOF(.eadk_app_info) == 32, "Missing api level. Please define a .rodata.eadk_api_level section.");
ASSERT(SIZEOF(.rodata.eadk_app_name) > 0, "Missing app name. Please define a .rodata.eadk_app_name section.");
ASSERT(SIZEOF(.rodata.eadk_app_icon) > 0, "Missing app icon. Please define a .rodata.eadk_app_icon section.");
`
}

export function parseHeader(image) {
  if (image.length < HEADER_SIZE) throw new Error('not an app: too short')
  const view = new DataView(image.buffer, image.byteOffset, image.byteLength)
  const word = (i) => view.getUint32(i * 4, true)
  if (word(0) !== MAGIC || word(7) !== MAGIC) throw new Error('not an app: no app header')
  const nameAt = word(2)
  const nameEnd = image.indexOf(0, nameAt)
  return {
    apiLevel: word(1),
    name: new TextDecoder().decode(image.subarray(nameAt, nameEnd < 0 ? image.length : nameEnd)),
    size: word(6),
  }
}

// `runLLVM` is @yowasp/clang's; `nwa`, `data` and `eadk` are byte arrays, `data` may be null.
export async function linkApp(runLLVM, { nwa, data, eadk, address }) {
  const files = { 'linker.ld': linkerScript(address, MAX_APP_SIZE), 'app.nwa': nwa, 'eadk.a': eadk }
  const inputs = ['app.nwa', 'eadk.a']
  if (data) {
    files['extra-data.o'] = externalDataObject(data)
    inputs.push('extra-data.o')
  }
  let errors = ''
  const decoder = new TextDecoder()
  const stderr = (bytes) => { if (bytes) errors += decoder.decode(bytes, { stream: true }) }
  let output
  try {
    // lc_* are weak in librecalc.h, and a weak reference alone never pulls an archive member in.
    output = await runLLVM(['ld.lld', '--script', 'linker.ld', '--gc-sections', '--allow-multiple-definition',
      '--undefined-glob', 'lc_*', '-z', 'execstack', ...inputs, '-o', 'app.elf'], files, { stdout: stderr, stderr, decodeASCII: false })
  } catch (error) {
    if (errors.includes('_eadk_external_data')) throw new Error('this app uses external data: add its data file')
    throw new Error('linking failed:\n' + (errors.trim() || error.message))
  }
  const image = elfToBinary(output['app.elf'])
  const header = parseHeader(image)
  if (header.size !== image.length) throw new Error('the app did not link into a valid image')
  return image
}

// An .lca from `lcnwa.py build`: the app linked at 0, with the offsets of the words that hold its address.
const LCA_MAGIC = [0x4c, 0x43, 0x41, 0x01]
const MOVT = 0x80000000

export function isLca(bytes) {
  return LCA_MAGIC.every((b, i) => bytes[i] === b)
}

export function readLca(lca) {
  const view = new DataView(lca.buffer, lca.byteOffset, lca.byteLength)
  const size = view.getUint32(4, true)
  const count = view.getUint32(8, true)
  if (!isLca(lca) || lca.length !== 12 + size + 4 * count) throw new Error('not an .lca file from `lcnwa.py build`')
  const image = lca.slice(12, 12 + size)
  const relocations = Array.from({ length: count }, (_, i) => view.getUint32(12 + size + 4 * i, true))
  return { image, relocations }
}

function movt(view, at) {
  const first = view.getUint16(at, true)
  const second = view.getUint16(at + 2, true)
  return (first & 0xf) << 12 | (first >> 10 & 1) << 11 | (second >> 12 & 7) << 8 | second & 0xff
}

function setMovt(view, at, value) {
  const first = view.getUint16(at, true)
  const second = view.getUint16(at + 2, true)
  view.setUint16(at, first & 0xfbf0 | value >> 12 & 0xf | (value >> 11 & 1) << 10, true)
  view.setUint16(at + 2, second & 0x8f00 | (value >> 8 & 7) << 12 | value & 0xff, true)
}

export function relocate(image, relocations, base) {
  const moved = image.slice()
  const view = new DataView(moved.buffer)
  for (const relocation of relocations) {
    const at = (relocation & ~MOVT) >>> 0
    if (relocation & MOVT) setMovt(view, at, (movt(view, at) + (base >>> 16)) & 0xffff)
    else view.setUint32(at, (view.getUint32(at, true) + base) >>> 0, true)
  }
  return moved
}

// `place(address)` returns the image for that address.
async function install(calculator, { name, header, place, slot, onStatus }) {
  onStatus?.({ name, stage: 'confirm' })
  const request = new Uint8Array(HEADER_SIZE + 1)
  request.set(header.subarray(0, HEADER_SIZE))
  request[HEADER_SIZE] = slot
  const reply = await calculator.request(HOME, 'I', { name, data: request, timeout: ANSWER_TIMEOUT, size: 4 })
  const address = new DataView(reply.buffer, reply.byteOffset).getUint32(0, true)
  const image = await place(address)
  for (let start = HEADER_SIZE; start < image.length; start += WRITE_SIZE) {
    await calculator.request(HOME, 'W', { data: image.subarray(start, start + WRITE_SIZE), size: 0 })
    onStatus?.({ name, stage: 'write', progress: Math.min(start + WRITE_SIZE, image.length) / image.length })
  }
  await calculator.request(HOME, 'F', { size: 4 })
  onStatus?.({ name, stage: 'done', address, size: image.length })
}

export async function installLca(calculator, lca, { slot = SLOT_DEFAULT, onStatus } = {}) {
  const { image, relocations } = readLca(lca)
  const { name } = parseHeader(image)
  await install(calculator, { name, header: image, slot, onStatus, place: async (address) => relocate(image, relocations, address) })
}

// `link({ address })` links the app there: once at 0 for the header the calculator wants first,
// then at the address it chose.
export async function installNwa(calculator, link, { slot = SLOT_DEFAULT, onStatus } = {}) {
  const probe = await link({ address: 0 })
  const { name } = parseHeader(probe)
  await install(calculator, {
    name, header: probe, slot, onStatus,
    place: async (address) => {
      onStatus?.({ name, stage: 'link' })
      const image = await link({ address })
      if (image.length !== probe.length || image.subarray(0, HEADER_SIZE).some((b, i) => b !== probe[i])) {
        throw new Error(`${name} links differently at ${hex(address)}`)
      }
      return image
    },
  })
}

export async function listApps(calculator) {
  const text = new TextDecoder().decode(await calculator.request(HOME, 'L'))
  return text.split('\n').filter(Boolean).map((line) => {
    const [address, size, ...name] = line.split(' ')
    return { address: parseInt(address, 16), size: Number(size), name: name.join(' ') }
  })
}

export async function deleteApp(calculator, address) {
  const data = new Uint8Array(4)
  new DataView(data.buffer).setUint32(0, address, true)
  await calculator.request(HOME, 'D', { data, timeout: ANSWER_TIMEOUT, size: 0 })
}
