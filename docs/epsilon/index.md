# Epsilon

How NumWorks' stock firmware for the N0120 works: the bootloader, the signed kernel, and how they keep unofficial
code out. Nothing in this section applies to LibreCalc.

::: info Epsilon 26.4.2 (build e4869ec)
Every page describes this release unless it says otherwise. Older behaviour is in
[Changes by Version](/epsilon/changes).
:::

## Boot chain

```mermaid
flowchart TD
  A["Bootloader<br/>internal flash, privileged"] --> K{"6 held?"}
  K -- yes --> R["Rescue DFU"]:::warn
  K -- no --> B{"Signed slot?"}:::danger
  B -- "neither valid" --> R
  B -- valid --> C["Kernel of the chosen slot<br/>privileged: MPU, option-byte lock, SVCs"]
  C --> D["Userland<br/>unprivileged, signed with its kernel"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

Each step is on its own page: [Bootloader](/epsilon/bootloader), [Image Authentication](/epsilon/authentication),
[Kernel](/epsilon/kernel).

## Clearance levels

The kernel tracks how far the running system has strayed from official software. Once raised, the level never
goes down until reset.

| Level | Reached when | Effect |
|---|---|---|
| 0 | Official kernel and userland | Everything allowed |
| 1 | [External apps](/epsilon/kernel#external-apps) are found | LED SVCs refused, external flash made executable, warning shown |
| 2 | An unsigned userland in the other slot is accepted | Same, plus the "unofficial software" warning at every boot |

Refusing the LED SVCs means unofficial code cannot light the LED, so it cannot fake the exam-mode LED.

## Memory

<MemoryMap title="Each 4 MiB slot" :height="300" :regions="[
  { start: 0x90000000, size: 0x20000, label: 'Signed header + kernel', note: 'Level, length, kernel header at +8, vectors at +0x20', kind: 'boot' },
  { size: 0x1D0000, label: 'Userland', note: 'Header at +0x20000 (magic <code>0xDEC0EDFE</code>), vectors at +0x20030. Signature follows the payload', kind: 'brand' },
  { size: 0x200000, label: 'External apps', note: 'From the userland header\'s <code>external_apps_flash_start</code>', kind: 'warn' },
  { start: 0x903F0000, size: 0x10000, label: 'Persisting bytes', note: 'Settings and exam-mode state; not signed', kind: 'data' },
]" />

The userland header tells the kernel where the storage, external apps flash and RAM, and device name are. Sizes of
userland and app area vary by release.

<MemoryMap title="AXI SRAM as Epsilon uses it" :height="200" :regions="[
  { start: 0x24000000, size: 0x3F000, label: 'Userland', note: 'Data, heap and stack; external apps get a range of it', kind: 'brand' },
  { start: 0x2403F000, size: 0x1000, label: 'Kernel', note: 'State, stack and vector table copy (<code>0x2403F400</code>). Privileged only', kind: 'boot' },
  { start: 0x24040000, size: 0x10000, label: 'Unused', note: 'Epsilon uses only the first 256 KiB', kind: 'free' },
]" />

The bootloader's stack top is `0x2403FFF8`, moved to a random spot at reset; see
[Bootloader](/epsilon/bootloader#reset).
