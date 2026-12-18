# Memory Map

Where LibreCalc keeps everything, in flash and in RAM. Other pages link here instead of repeating these
addresses. The constants are in `hardware/src/mmio.rs`.

## External flash

The 8 MiB external flash ([chip details](/reference/hardware/external-flash)) is split into two 4 MiB slots.

<script setup>
const external = [
  { start: 0x90000000, size: 0x400, label: 'Slot header', note: '<a href="#slot-headers">LCAL</a>, initial SP, reset vector', kind: 'boot' },
  { size: 0x1F0000 - 0x400, label: 'Firmware', note: 'Kernel, then Graphite UI library (16-byte aligned), then built-in apps (4 KiB-aligned, Home first)', kind: 'brand' },
  { size: 0x1D0000, label: 'External apps (slot A)', note: 'From the end of the firmware, rounded up to 64 KiB: about 1.8 MiB with a 1.9 MiB firmware', kind: 'warn' },
  { start: 0x903C0000, size: 0x40000, label: 'Storage', note: 'Key-value store. DFU updates never erase it', kind: 'data' },
  { start: 0x90400000, size: 0x400000, label: 'Slot B', note: 'Empty, a second firmware (e.g. Epsilon), or external apps', kind: 'free' },
]
const internal = [
  { start: 0x08000000, size: 0x400, label: 'Vector table', note: 'Slots <code>0x244</code>–<code>0x24F</code> hold the <a href="/reference/librecalc/epsilon-compatibility">stock bootloader header</a>', kind: 'boot' },
  { size: 0x7FA00 - 0x400, label: 'Bootloader', note: 'Boot services first (at <code>0x08000400</code>), then the rest. Copied to DTCM and run from there', kind: 'boot' },
  { start: 0x0807FA00, size: 0x200, label: 'Factory metadata', note: 'PCB version, Epsilon rollback banks.', kind: 'danger' },
  { start: 0x0807FC00, size: 0x400, label: 'Trampoline table', note: '13 entries Epsilon calls by address', kind: 'warn' },
]
const ram = [
  { start: 0x24000000, size: 0x1000, label: 'Running app\'s globals page', note: 'Last 512 B: the Graphite UI library\'s statics', kind: 'brand' },
  { size: 0x1F000, label: 'App pages', note: '4 KiB pages, mapped per app by the MPU', kind: 'default' },
  { start: 0x24020000, size: 0x30000, label: 'External app RAM', note: '<code>NWA_RAM</code>. Reserved while an external app runs; app pages otherwise', kind: 'warn' },
]
const dtcm = [
  { start: 0x20000000, size: 0xE000, label: 'Kernel data', kind: 'boot' },
  { size: 0x2000, label: 'Kernel stack', kind: 'boot' },
  { size: 0x10000, label: 'App pages', kind: 'default' },
]
</script>

<MemoryMap title="External flash (8 MiB at 0x90000000)" :regions="external"
  :legend="{ boot: 'Header', brand: 'Firmware image', warn: 'External apps', data: 'Saved data' }" />

- The firmware may grow up to the storage (3.75 MiB). Its exact end depends on the build, so the start of the app
  area moves with each release.
- [External apps](/reference/librecalc/external-apps) start on 64 KiB sectors in the gap after the firmware, or fill slot
  B. A slot whose first word is the app magic `0xDEC0BEBA` holds apps and the boot menu shows it as `(LC Apps)`.
- The storage holds settings, Python scripts and the files of external apps (`nwa/<name>` keys).

## Internal flash

<MemoryMap title="Internal flash (512 KiB at 0x08000000)" :regions="internal" :height="200" />

The bootloader is linked to stop before the factory metadata. `tools/pack_dfu.py` refuses a larger one.

## RAM

The kernel hands out RAM to apps in 4 KiB pages: all of AXI SRAM, the upper 64 KiB of DTCM, SRAM1–2 and the upper
32 KiB of ITCM.

<MemoryMap title="AXI SRAM (320 KiB)" :regions="ram" :height="240" />

<MemoryMap title="DTCM (128 KiB)" :regions="dtcm" :height="160" />

While the bootloader runs, it uses the whole DTCM (`0x20000000`, 128 KiB) and leaves AXI SRAM alone.

## Slot headers

Every firmware slot starts with a 32-byte header in Epsilon's layout, followed by the initial stack pointer and
the reset vector:

<ByteLayout title="LibreCalc slot header" :fields="[
  { name: 'schema', size: 4, value: '1', kind: 'boot' },
  { name: 'length', size: 4, value: 'image bytes' },
  { name: 'magic', size: 4, value: '<code>LCAL</code>', kind: 'boot' },
  { name: 'version', size: 8, value: 'ASCII, NUL-padded' },
  { name: '—', size: 8, value: '0', kind: 'free' },
  { name: 'magic', size: 4, value: '<code>LCAL</code>', kind: 'boot' },
  { name: 'initial SP', size: 4, kind: 'brand' },
  { name: 'reset', size: 4, kind: 'brand' },
]" />

<ByteLayout title="Epsilon slot header" :fields="[
  { name: 'level', size: 4, value: '2 in 26.4.2', kind: 'boot' },
  { name: 'length', size: 4, value: 'payload bytes' },
  { name: 'magic', size: 4, value: '<code>0xDEC00DF0</code>', kind: 'boot' },
  { name: 'version', size: 8 },
  { name: 'build', size: 8 },
  { name: 'magic', size: 4, value: '<code>0xDEC00DF0</code>', kind: 'boot' },
  { name: 'initial SP', size: 4, kind: 'brand' },
  { name: 'reset', size: 4, kind: 'brand' },
]" />

The boot menu labels a slot when:

| Check | Rule |
|---|---|
| Magic | The words at `0x08` and `0x1C` match |
| Kind | Word `0x00` is 1 with `LCAL` (LibreCalc), or 2 with `0xDEC00DF0` (Epsilon) |
| Length | From `0x28` to 4 MiB − 64 KiB |
| Version | Non-empty printable ASCII |

Before it boots a slot, it also checks:

| Word | Must be |
|---|---|
| Initial SP (`0x20`) | 8-byte aligned, inside DTCM or AXI SRAM |
| Reset (`0x24`) | A Thumb address from slot + 1 KiB up to slot + 4 MiB − 64 KiB |

There is no signature check. See [Epsilon Image Authentication](/epsilon/authentication) for what the stock
bootloader checks instead.
