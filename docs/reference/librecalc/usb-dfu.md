# USB & DFU

Every USB identity the N0120 can show, the DFU interfaces behind them, and the DFU files LibreCalc builds. For the
USB hardware itself, see [Hardware → USB](/reference/hardware/usb).

## USB devices

| What is running | VID:PID | Name in a connect dialog | Interface |
|---|---|---|---|
| LibreCalc (kernel) | `0483:a291` | LibreCalc Calculator | Bulk endpoint for [LCAP/LCPY](/reference/librecalc/lcap-protocol) |
| LibreCalc boot menu → **DFU** | `0483:a291` | LibreCalc Calculator | DFU, external flash only |
| STM32 ROM bootloader, **6** held at reset | `0483:df11` | DFU in FS Mode | DFU, internal flash and option bytes. Red LED |
| Stock Epsilon / stock rescue DFU | `0483:a291` | NumWorks Calculator | See [Epsilon bootloader](/epsilon/bootloader#rescue-dfu) |

The LibreCalc identities report `bcdDevice` `0x0120` and the serial number derived from the chip's unique ID
([Device identity](/reference/hardware/soc#device-identity)).

## Ways into DFU

```mermaid
flowchart TD
  R["Press RESET"] --> Q{"6 held?"}
  Q -- yes --> REC["ROM DFU<br/>0483:df11<br/>internal flash only"]:::danger
  Q -- no --> M["Boot menu"]
  M -- "choose DFU" --> BM["Boot-menu DFU<br/>0483:a291<br/>external flash only"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

The ROM DFU is also what the chip starts when the `BOOT0` pin is high at reset: the LibreCalc bootloader sets
`BOOT_ADD0` to itself and `BOOT_ADD1` to the ROM (`0x1FF00000`) on every boot. For the physical bridge, see
[Unbrick with BOOT0](/tutorials/boot0-recovery). Other recovery routes are in [Recover a Calculator](/how-to/recover).

## DFU interfaces

Each exposes a single alternate setting, `0`, with a 1024-byte transfer size:

| Interface | Memory string |
|---|---|
| Boot-menu DFU | `@Flash/0x90000000/08*004Kg,01*032Kg,127*064Kg` |
| ROM DFU | `@Flash/0x08000000/04*128Kg` |

- DfuSe images carry their own target addresses, so `dfu-util` writes each element to the right place, and the
  interface refuses elements outside its regions.
- Writes are verified by reading them back. Errors appear on the calculator's screen with their address.
- The ROM DFU erases whole 128 KiB sectors, so writing the last internal sector also erases the 512-byte
  [factory metadata](/reference/librecalc/memory-map#internal-flash).
- Boot-menu DFU: press **BACK** to reboot.

## DFU files

`make all` builds DfuSe files with `tools/pack_dfu.py`. They contain only the regions being written, and DFU only
erases the sectors it writes, so the [storage](/reference/librecalc/memory-map#external-flash) survives.

| File | Contains | Flash through |
|---|---|---|
| `librecalc-bootloader.dfu` | Bootloader at `0x08000000`, trampoline table at `0x0807FC00` | ROM DFU |
| `librecalc-firmware.dfu` | Firmware at `0x90000000` | Boot-menu DFU |
| `librecalc.dfu` | All three | No single DFU mode reaches both flashes: flash the two files above instead |

Commands for each case are in [Flash Firmware](/how-to/flash-firmware#with-dfu-util).

`pack_dfu.py` refuses a bootloader that reaches the factory metadata and a firmware that reaches the storage.
