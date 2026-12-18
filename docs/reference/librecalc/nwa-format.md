# NWA Format

A `.nwa` is a relocatable ARM object, not a finished binary. `lcnwa.py` links it against LibreCalc's EADK runtime
at the flash address it will live at, the way NumWorks' `nwlink` does. Why it works this way is in
[How External Apps Run](/reference/librecalc/external-apps).

## Sections an app defines

| Section | Contents | Required |
|---|---|---|
| `.rodata.eadk_app_name` | The app's name, NUL-terminated | yes |
| `.rodata.eadk_api_level` | A `uint32_t`, usually 0 | yes |
| `.rodata.eadk_app_icon` | The icon: 55 × 56 RGB565, compressed as an LZ4 block (`lcnwa.py icon` makes it) | yes |
| `.rodata.eadk_external_data` | [External data](#external-data), added at link time | no |

Linking fails with a message naming the missing section if a required one is absent.

## Linked app

<ByteLayout title="App header (32 bytes, every field a little-endian u32, offsets from the header)" :fields="[
  { name: 'magic', size: 4, value: '<code>0xDEC0BEBA</code>', kind: 'boot' },
  { name: 'api_level', size: 4 },
  { name: 'name', size: 4, value: 'offset' },
  { name: 'icon_size', size: 4 },
  { name: 'icon', size: 4, value: 'offset' },
  { name: 'entry', size: 4, value: 'offset of _start', kind: 'brand' },
  { name: 'size', size: 4, value: 'whole app' },
  { name: 'magic_end', size: 4, value: '<code>0xDEC0BEBA</code>', kind: 'boot' },
]" />

The header is Epsilon's. Unlike `nwlink`, `lcnwa.py` counts the flash copy of `.data` in `size`, so the next app
cannot start inside it. The kernel lists an app only when:

- both magics match,
- `entry` and `name` are below `size`,
- the app fits in its region, and
- the name has a NUL before `size`.

<MemoryMap title="Linked layout" :height="260" :regions="[
  { start: 0x90200000, size: 0x20, label: 'Header', kind: 'boot' },
  { size: 0x1000, label: 'Name, icon', kind: 'default' },
  { size: 0x8000, label: '.text, .rodata', kind: 'brand' },
  { size: 0x800, label: '.data load image', note: 'Copied to RAM by _start', kind: 'brand' },
  { start: 0x24020000, size: 0x800, label: '.data', note: 'RAM from here on', kind: 'warn' },
  { size: 0x4000, label: '.bss', kind: 'warn' },
  { size: 0x30000 - 0x4800, label: 'Heap', note: 'To the end of the 192 KiB', kind: 'free' },
]" />

The flash part is linked at the install address (a 64 KiB-aligned address in the
[app area](/reference/librecalc/memory-map#external-flash)). The RAM part is always linked at `0x24020000`,
192 KiB, because only one external app runs at a time. The stack (32 KiB) is allocated separately by the kernel.

`lcnwa.py` links with `ld.lld` and `llvm-objcopy` from `PATH`, or `rust-lld` and `rust-objcopy` from a Rust
toolchain.

## External data

An app that declares `eadk_external_data` needs a data file at link time, passed after an `=`:

```sh
python3 tools/lcnwa.py install game.nwa=data.bin
```

The file goes into `.rodata.eadk_external_data`, and the runtime exposes its address and size as
`eadk_external_data` and `eadk_external_data_size`. Without it, linking fails and says which argument to add.

## Storage helper layout

Apps that save files with [numworks-extapp-storage](https://framagit.org/Yaya.Cout/numworks-extapp-storage)
find Epsilon's file system by reading Epsilon's memory. Before an app starts, the kernel builds what the helper
looks for:

```mermaid
flowchart TD
  A["Slot info, start of AXI SRAM<br/>0xEFEEDBBA"] --> B["Userland header<br/>0xDEC0EDFE: app flash, NWA_RAM, device name"]
  B --> C["42 KiB Epsilon file system in the app's RAM<br/>0xEE0BDDBA, filled from nwa/ keys"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

On exit the kernel writes every file back as `nwa/<name>` and deletes the keys of files the app removed. If the
app left the file system unreadable, nothing is saved.
