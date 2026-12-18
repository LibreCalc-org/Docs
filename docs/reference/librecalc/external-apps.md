# How External Apps Run

LibreCalc runs NumWorks external apps (`.nwa`), the same files Epsilon runs. This page explains the design; the
byte formats are in [NWA Format](/reference/librecalc/nwa-format) and the tools in
[lcnwa.py](/reference/librecalc/cli-tools).

## Linked at install time

A `.nwa` is a relocatable object, not a program. It only becomes runnable once linked against an EADK runtime
at the flash address it will live at. Epsilon's `nwlink` does this with Epsilon's runtime. `lcnwa.py` does the same
with LibreCalc's runtime, so the app's EADK calls become LibreCalc [syscalls](/reference/librecalc/syscalls).
The app never makes LibreCalc syscalls itself, which is why the same file runs on both systems.

The catch is that the address is only known once the calculator has picked a free gap, so linking has to happen
on the computer, after the calculator answers:

```mermaid
sequenceDiagram
  participant C as Computer
  participant H as Calculator
  C->>H: App header (its size)
  H->>H: User picks slot A or B, first gap is erased
  H-->>C: Install address
  C->>C: Link the .nwa for that address
  C->>H: Image in 4 KiB parts
  C->>H: Finish: header written last
```

## Where apps live

Apps start on 64 KiB sectors in two regions ([addresses](/reference/librecalc/memory-map#external-flash)):

<MemoryMap :height="260" :regions="[
  { start: 0x901F0000, size: 0x20000, label: 'Game', note: 'Installed app', kind: 'warn' },
  { size: 0x10000, label: 'gap', kind: 'free' },
  { size: 0x30000, label: 'Editor', kind: 'warn' },
  { size: 0x170000, label: 'gap', note: 'A new app goes in the first gap large enough', kind: 'free' },
  { start: 0x903C0000, size: 0x40000, label: 'Storage', kind: 'data' },
]" />

The kernel finds apps by walking each region one sector at a time. Where it finds a valid header it lists the app
and skips past it. Anything else is free space, so deleting an app (erasing its sectors) leaves a gap the next
install can reuse.

**Slot B** holds apps only when it holds no firmware. Installing there erases a firmware, and the calculator warns
first. Once slot B starts with the app magic, the boot menu shows it as `(LC Apps)` instead of offering to boot it.

**DFU** can write apps too (`lcnwa.py dfu`), but it rewrites the whole region: it links the apps back to back
and erases the rest.

## Opening an app

```mermaid
flowchart TD
  A["Reserve the 192 KiB NWA_RAM"] --> B["Allocate a 32 KiB stack<br/>outside the first 256 KiB of RAM"]
  B --> C["Build the Epsilon file system<br/>from the store's nwa/ keys"]
  C --> D["Start at entry, unprivileged"]
  D --> E["_start: copy .data, zero .bss,<br/>note held keys, call main(0, NULL)"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

The app ends when `main` returns or calls `exit`, on a fault or runtime panic, or when **HOME** is pressed: the
runtime checks for HOME every time the app reads the keyboard. A fault ends only the app; the calculator returns
to Home.

### Saving files

Many apps save with the community helper
[numworks-extapp-storage](https://framagit.org/Yaya.Cout/numworks-extapp-storage), which finds Epsilon's file
system by reading Epsilon's memory directly. LibreCalc builds a convincing imitation of that memory before the app
starts ([layout](/reference/librecalc/nwa-format#storage-helper-layout)), and copies the files back to its own store
when the app exits, however it exits.

## Designing for 192 KiB

| Resource | Size |
|---|---|
| RAM | 192 KiB: `.data`, `.bss`, then the heap to the end |
| Stack | 32 KiB, separate |
| Saved files | 42 KiB, inside the 192 KiB |
| Flash | Up to about 1.8 MiB in slot A, 4 MiB in slot B |

- **Prefer static buffers to the heap.** Nothing else uses this RAM, so a buffer in `.bss` cannot fail at runtime
  or fragment. If you do use `malloc`, check for `NULL`: `_sbrk` refuses to grow past the end.
- **Keep constant data in flash.** `const` tables stay in `.rodata`; only `.data` costs RAM too. Use
  [external data](/reference/librecalc/nwa-format#external-data) for large assets.
- **Push the screen in strips.** A full 320 × 240 RGB565 frame is 150 KiB. Draw a few rows at a time, and use
  `eadk_display_push_rect_uniform` for flat areas.
- **Keep big arrays off the stack.** 32 KiB holds a few large locals at most.
- **Save as you go.** HOME ends the app immediately, so code after the main loop may never run.
- **Keep reading the keyboard.** Sleep and the power-off timeout are handled while the app waits for keys; an app
  that stops calling `eadk_event_get` or `eadk_keyboard_scan` cannot be put to sleep.
