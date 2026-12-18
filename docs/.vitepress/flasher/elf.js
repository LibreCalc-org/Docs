// SPDX-License-Identifier: GPL-3.0-only
const SHF_ALLOC = 2
const SHT_NOBITS = 8
const PT_LOAD = 1

// Like `llvm-objcopy -O binary`: allocated sections at their load addresses, gaps filled with zeros.
export function elfToBinary(elf) {
  const view = new DataView(elf.buffer, elf.byteOffset, elf.byteLength)
  if (view.getUint32(0) !== 0x7f454c46 || elf[4] !== 1 || elf[5] !== 1) throw new Error('not a 32-bit little-endian ELF file')
  const phoff = view.getUint32(28, true)
  const shoff = view.getUint32(32, true)
  const phentsize = view.getUint16(42, true)
  const phnum = view.getUint16(44, true)
  const shentsize = view.getUint16(46, true)
  const shnum = view.getUint16(48, true)
  const segments = []
  for (let i = 0; i < phnum; i++) {
    const at = phoff + i * phentsize
    if (view.getUint32(at, true) !== PT_LOAD) continue
    segments.push({ offset: view.getUint32(at + 4, true), vaddr: view.getUint32(at + 8, true), paddr: view.getUint32(at + 12, true), filesz: view.getUint32(at + 16, true) })
  }
  const pieces = []
  for (let i = 0; i < shnum; i++) {
    const at = shoff + i * shentsize
    const type = view.getUint32(at + 4, true)
    const flags = view.getUint32(at + 8, true)
    const addr = view.getUint32(at + 12, true)
    const offset = view.getUint32(at + 16, true)
    const size = view.getUint32(at + 20, true)
    if (!(flags & SHF_ALLOC) || type === SHT_NOBITS || size === 0) continue
    const segment = segments.find((s) => offset >= s.offset && offset < s.offset + s.filesz)
    const lma = segment ? segment.paddr + (offset - segment.offset) : addr
    pieces.push({ lma, bytes: elf.subarray(offset, offset + size) })
  }
  if (pieces.length === 0) return new Uint8Array(0)
  const start = Math.min(...pieces.map((p) => p.lma))
  const end = Math.max(...pieces.map((p) => p.lma + p.bytes.length))
  const image = new Uint8Array(end - start)
  for (const piece of pieces) image.set(piece.bytes, piece.lma - start)
  return image
}

// The object `lcnwa.py` makes with `llvm-objcopy -I binary` for an app's external data.
export function externalDataObject(data) {
  const strtab = new TextEncoder().encode('\0_eadk_external_data_start\0_eadk_external_data_size\0')
  const shstrtab = new TextEncoder().encode('\0.rodata.eadk_external_data\0.symtab\0.strtab\0.shstrtab\0')
  const align = (n) => (n + 3) & ~3
  const dataOffset = 52
  const symtabOffset = align(dataOffset + data.length)
  const strtabOffset = symtabOffset + 3 * 16
  const shstrtabOffset = strtabOffset + strtab.length
  const shoff = align(shstrtabOffset + shstrtab.length)
  const elf = new Uint8Array(shoff + 5 * 40)
  const view = new DataView(elf.buffer)
  elf.set([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1])
  view.setUint16(16, 1, true) // ET_REL
  view.setUint16(18, 40, true) // EM_ARM
  view.setUint32(20, 1, true)
  view.setUint32(32, shoff, true)
  view.setUint16(40, 52, true)
  view.setUint16(46, 40, true)
  view.setUint16(48, 5, true)
  view.setUint16(50, 4, true)
  elf.set(data, dataOffset)
  const symbol = (index, name, value, shndx) => {
    const at = symtabOffset + index * 16
    view.setUint32(at, name, true)
    view.setUint32(at + 4, value, true)
    elf[at + 12] = 0x10 // STB_GLOBAL, STT_NOTYPE
    view.setUint16(at + 14, shndx, true)
  }
  symbol(1, 1, 0, 1)
  symbol(2, 27, data.length, 0xfff1) // SHN_ABS
  elf.set(strtab, strtabOffset)
  elf.set(shstrtab, shstrtabOffset)
  const section = (index, name, type, flags, offset, size, link, info, addralign, entsize) => {
    const at = shoff + index * 40
    for (const [i, value] of [name, type, flags, 0, offset, size, link, info, addralign, entsize].entries()) view.setUint32(at + i * 4, value, true)
  }
  section(1, 1, 1, SHF_ALLOC, dataOffset, data.length, 0, 0, 1, 0)
  section(2, 28, 2, 0, symtabOffset, 3 * 16, 3, 1, 4, 16)
  section(3, 36, 3, 0, strtabOffset, strtab.length, 0, 0, 1, 0)
  section(4, 44, 3, 0, shstrtabOffset, shstrtab.length, 0, 0, 1, 0)
  return elf
}
