# Bootloader

NumWorks' bootloader lives in internal flash at `0x08000000` (header `0xDEC0B007`, version 3, at `0x08000244`).
It decides which slot to boot, refuses unsigned ones, and offers a rescue DFU.

## Reset

Before anything else, the bootloader:

- puts every pin of ports A–E in analog mode, then configures only what it needs (SWD pins to AF0);
- moves its stack to a **random** 8-byte-aligned position between `0x24024000` and `0x2403FFF8`, using the RNG;
- starts [PLL2 dithering](/epsilon/drivers#pll2-dithering) and the clocks;
- reads the **6** key ([how](/reference/hardware/keypad)).

## Boot policy

```mermaid
flowchart TD
  A["First boot: record the PCB version<br/>from the PC3/PC11 straps"] --> B["Pin option bytes<br/>BOOT_ADD0/1 → 0x08000000, RDP 1, all sectors protected"]:::danger
  B --> C{"6 held?"}
  C -- yes --> R["Rescue DFU"]:::warn
  C -- no --> D["Display self-test, battery LED, logo"]
  D --> E{"Which slots<br/>authorize?"}
  E -- neither --> R
  E -- "B valid and newer" --> FB["Boot slot B"]:::ok
  E -- otherwise --> FA["Boot slot A"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

The checks inside `authorize_image` are on [Image Authentication](/epsilon/authentication).

### LED at boot

The LED pins are plain GPIO here, so each colour is fully on or off:

| State | Colour |
|---|---|
| Battery ≥ 3.78 V | White |
| Battery < 3.78 V | Red |
| Display self-test failed | Magenta |
| Rescue DFU | Yellow |

The self-test waits for three TE edges, writes a test pattern to the panel and reads it back.

## Option bytes

| Option | Value | Effect |
|---|---|---|
| `RDP` | `0x00`: level 1 | No debug access to internal flash. Going back to level 0 mass-erases it |
| `WRPSN` | `0x00` | Every internal flash sector write-protected |
| `BOOT_ADD0`, `BOOT_ADD1` | `0x0800` | Both boot addresses point at the bootloader, so the `BOOT0` pin cannot select the ROM DFU |

They are checked and rewritten on every boot. To record the PCB version or a new rollback level, the bootloader
briefly sets `WRPSN = 0x08`, unprotecting only sector 3, then restores it. It only sets the normal `OPTLOCK` bit,
so the option bytes can still change while it runs; the [kernel](/epsilon/kernel#option-byte-lock) locks them hard.

## Rescue DFU

Holding **6** at reset, or having no bootable slot, starts a DFU device on `0483:a291`:

| Memory | DFU string |
|---|---|
| External flash | `@Flash/0x90000000/08*004Kg,01*032Kg,63*064Kg,64*064Kg` |
| AXI SRAM | `@SRAM/0x24000000/01*128Ke` |

The bootloader reprograms its MPU and drops to **unprivileged** mode for the DFU loop. Everything but internal
flash is execute-never, but unprivileged code can still reach every peripheral. Images flashed here still have to
pass `authorize_image` to boot. A buffer overflow in this handler was what [Wirehax](/epsilon/security#exploit-timeline)
exploited.

## MPU

`PRIVDEFENA` is clear, so even privileged code faults outside these regions. Access is privileged / unprivileged.

| # | Base | Size | Access | Exec | Type | Purpose |
|---|---|---|---|---|---|---|
| 0 | `0x08000000` | 512 KiB | RO / RO | yes | Normal, WT | Internal flash |
| 1 | `0x0807FA00` | 512 B | RW / RW | no | Normal, WT | PCB version and rollback banks |
| 2 | `0x20000000` | 512 MiB | RW / RW | no | Normal, WB | All SRAM |
| 3 | `0x40000000` | 512 MiB | RW / RW | no | Device | All peripherals, including `FLASH` |
| 4 | `0xE0000000` | 512 MiB | RW / none | no | Strongly ordered | System control space |
| 5 | `0x60000000` | 256 MiB | RW / none | no | Device | Display |
| 6 | `0x90000000` | 8 MiB | RW / RW | no | Normal, WT | External flash |
| 7 | `0x1FF00000` | 128 KiB | RO / RO | no | Normal, WT | System memory |

Before jumping to an image, it clears execute-never on the region that holds it: region 6 for external flash, or
region 2 for an image in AXI SRAM (`0x24000000`–`0x2403FFFF`). On a normal boot, external flash then stays RW and
executable until the kernel reprograms the MPU.

## SVCs

Unprivileged code in the rescue DFU loop reaches the bootloader through two SVCs:

| SVC | Does |
|---|---|
| 0 | `authorize_image(r0, 8)`, then hands off to that image privileged. Resets if it fails |
| 1 | Prepares for sleep and enters Standby, woken by On/Off (`WKUP1`) |

The kernel uses the [trampolines](/epsilon/trampolines) at `0x0807FC00` instead.
