# Image Authentication

Before booting a slot, the stock bootloader calls `authorize_image(address, entry_offset)`. It checks an Ed25519
signature against the NumWorks public key embedded in the bootloader, a rollback level, and where the image lies.

## Signed image

<ByteLayout title="An image as authorize_image sees it" :offsets="false" :fields="[
  { name: 'level', size: 4, kind: 'boot' },
  { name: 'payload length', size: 4, kind: 'boot' },
  { name: 'payload', size: 0, value: 'Kernel header, vectors, code; userland', kind: 'brand' },
  { name: 'unsigned', size: 64, kind: 'free' },
  { name: 'signature', size: 64, value: 'Ed25519', kind: 'danger' },
]" />

The signature covers the 8-byte header and the payload. It sits 64 bytes after the payload; those 64 bytes are not
signed.

## Checks

```mermaid
flowchart TD
  A["Header level ≤ 2"] --> B{"Trailer?"}
  B -- yes --> B2["Level = word at +0x268<br/>uncapped"] --> C
  B -- no --> C{"Level OK?"}
  C -- yes --> D{"Location OK?"}
  D -- yes --> E{"Entry OK?"}
  E -- yes --> F{"Signature OK?"}
  F -- yes --> G["Authorized<br/>a higher level burns the next rollback bank"]:::ok
  C -- no --> X["Refused"]:::danger
  D -- no --> X
  E -- no --> X
  F -- no --> X
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

| Check | Passes when |
|---|---|
| Trailer | The words at +0x264 and +0x2A0 both hold `0x0ffbea75` |
| Level | The level is at least the device's rollback level |
| Location | The image and 1 KiB past its signature lie entirely in external flash, or entirely in AXI SRAM `0x24000000`–`0x2403FFFF` |
| Entry | The word at `address + entry_offset + 4` points into the signed body |
| Signature | Ed25519 over the header and payload, against NumWorks' key |

The bootloader passes `entry_offset = 32` (the kernel's reset vector); its [SVC 0](/epsilon/bootloader#svcs)
passes 8. 26.4.2 kernels carry header level 2 and trailer level 3. The trailer sits right after the kernel's vector
table, inside the signed payload.

## Rollback counter

The device's rollback level lives in the factory metadata ([internal flash](/reference/hardware/soc#internal-flash)),
one 32-byte bank per level:

<ByteLayout title="0x0807FA00: 16 banks of 32 bytes" :offsets="false" :fields="[
  { name: 'bank 0', size: 32, value: 'PCB version', kind: 'boot' },
  { name: 'bank 1', size: 32, value: 'word 0: <code>0xFFFFFFFF >> level</code>', kind: 'warn' },
  { name: 'bank 2', size: 32, value: 'next upgrade', kind: 'warn' },
  { name: '…', size: 32, kind: 'free' },
  { name: 'bank 15', size: 32, kind: 'free' },
]" />

- `rollback_level()` scans from bank 15 down and returns `clz` of the first programmed word.
- An upgrade writes the first erased bank. Once all fifteen are used, the stock loop that looks for a free bank never
  ends.
- These banks are not the STM32's OTP area (`0x08FFF000`). Write protection on sector 3 is all that makes them
  one-time.

## Bootloader reinstall

Every 26.4.2 kernel embeds a bootloader. At start-up it checks the one installed:

```mermaid
flowchart TD
  A{"Header version?"}
  A -- "version 3" --> B["Carry on booting"]:::ok
  A -- "missing or version ≤ 2" --> C["RDP → 0 and unprotect<br/>(erases internal flash)"]:::danger
  C --> D["Write the embedded bootloader and trampolines"]
  D --> E["Restore PCB version and rollback level"]
  E --> F["RDP → 1, reset"]
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

This is how the new rollback-bank format reached existing devices. It is also why LibreCalc's bootloader carries a
stock header claiming the highest version ([Epsilon Compatibility](/reference/librecalc/epsilon-compatibility)).
