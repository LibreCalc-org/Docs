# SoC & Memory

The NumWorks N0120 is built around an **STMicroelectronics STM32H725** (512 KiB flash variant, STM32H725xE).
Sources: datasheet DS13311 and reference manual RM0468 (STM32H723/733/725/735/730).

## Core

| Feature | STM32H725 |
|---|---|
| CPU | Arm Cortex-M7 (ARMv7E-M), rated up to 550 MHz at VOS0 |
| FPU | Single and double precision |
| L1 caches | 32 KiB instruction + 32 KiB data |
| MPU | 16 regions |
| On-chip RAM | 564 KiB: TCMs, AXI SRAM, SRAM1/2/4, backup SRAM |
| Supply | Internal SMPS and LDO; see [Clocks & Supply](/reference/hardware/clocks-supply) |

## Address space

| Memory / window | Base address | Size | Notes |
|---|---|---|---|
| ITCM | `0x00000000` | 64 KiB | Default size |
| Internal flash | `0x08000000` | 512 KiB | Bank 1: four 128 KiB sectors |
| OTP | `0x08FFF000` | 1 KiB | Real one-time-programmable area. Unused by both firmwares |
| System memory | `0x1FF00000` | 128 KiB | ST ROM bootloader (DFU `0483:df11`), device ID |
| DTCM | `0x20000000` | 128 KiB | |
| AXI SRAM | `0x24000000` | 320 KiB | Main RAM, reachable by every bus master |
| SRAM1, SRAM2 | `0x30000000` | 32 KiB | AHB SRAM, D2 domain |
| SRAM4 | `0x38000000` | 16 KiB | D3 domain, reachable by BDMA |
| Backup SRAM | `0x38800000` | 4 KiB | Kept in Standby only with `PWR_CR2.BREN`, which neither firmware sets |
| FMC bank 1 | `0x60000000` | 256 KiB | [Display](/reference/hardware/display) command and data ports |
| OCTOSPI1 window | `0x90000000` | 8 MiB | [External flash](/reference/hardware/external-flash) |

The H72x has 192 KiB of RAM that can belong to the ITCM or to AXI SRAM, in
64 KiB steps. The default split, 64 KiB of ITCM and 320 KiB of AXI SRAM, is what both firmwares use; the
`TCM_AXI_SHARED` option bytes can move up to all 192 KiB to the ITCM.

How each firmware uses this space: [LibreCalc memory map](/reference/librecalc/memory-map),
[Epsilon overview](/epsilon/#memory).

## Internal flash

The H7 erases internal flash in whole 128 KiB sectors (`0x08000000`, `0x08020000`, `0x08040000`, `0x08060000`)
and programs it in 32-byte flash words. The board's factory data lives at the top of sector 3:

| Address | Size | Contents |
|---|---|---|
| `0x0807FA00` | 512 B | Factory metadata, which NumWorks calls "pseudo-OTP". Word 0 is the [PCB version](#pcb-version), inverted. Epsilon keeps its [rollback banks](/epsilon/authentication#rollback-counter) here too |
| `0x0807FC00` | 1 KiB | Bootloader [trampoline table](/epsilon/trampolines) |

The metadata is ordinary flash, not the chip's OTP area: write protection on sector 3 is all that keeps it
one-time, and erasing the sector erases it.

### PCB version

Two straps tell the board revisions apart. They are read with pull-downs:

| PC3 | PC11 | Version |
|---|---|---|
| low | high | 425 |
| anything else | | 415 |

Epsilon's bootloader records the version on first boot as `~version` at `0x0807FA00`. An erased word reads as
"not recorded". Firmware treats **420 or higher** as the revised board, whose [keypad](/reference/hardware/keypad#board-revisions)
uses different column pins.

## Device identity

| Item | Address or source | Notes |
|---|---|---|
| Unique device ID | `0x1FF1E800`, 96 bits | In system memory |
| Serial number | Derived | The 12 UID bytes in standard Base64: 16 characters. Both firmwares report the same string as the USB serial number |
| Flash size | `0x1FF1E880` (16-bit, KiB) | |
| PCB version | `0x0807FA00` | Inverted; see [above](#pcb-version) |
| FCC ID | `2ALWP-N0120` | |

## Peripherals

The peripherals either firmware programs on the N0120. Addresses are from RM0468.

| Peripheral | Base | Role on the N0120 |
|---|---|---|
| TIM2 | `0x40000000` | General timer |
| TIM3 | `0x40000400` | RGB LED PWM |
| TIM4 | `0x40000800` | Keypad debounce (Epsilon) |
| TIM6 | `0x40001000` | Circuit-breaker timer (Epsilon) |
| CRS | `0x40008400` | Trims HSI48 against USB start-of-frame |
| TIM1 | `0x40010000` | LED blink gate (Epsilon) |
| ADC1 | `0x40022000` | Battery voltage |
| USB OTG HS | `0x40040000` | USB device, internal full-speed PHY |
| RNG | `0x48021800` | Random numbers |
| FLASH | `0x52002000` | Internal flash and option bytes |
| FMC | `0x52004000` | Display bus |
| OCTOSPI1 | `0x52005000` | External flash |
| EXTI | `0x58000000` | Keypad, power key, VBUS and charger wake-ups |
| SYSCFG | `0x58000400` | EXTI routing, `PC2SO`/`PC3SO`, I/O compensation |
| LPTIM2 | `0x58002400` | PLL2 dithering trigger (Epsilon) |
| VREFBUF | `0x58003C00` | 2.5 V ADC reference |
| RTC | `0x58004000` | Clock (LibreCalc) |
| GPIOA–K | `0x58020000` + `0x400 × n` | See [Pin Map](/reference/hardware/pinout) |
| RCC | `0x58024400` | Clocks and resets |
| PWR | `0x58024800` | Supply, voltage scaling, low-power modes |
| BDMA, DMAMUX2 | `0x58025400`, `0x58025800` | PLL2 dithering (Epsilon) |
| ADC3 | `0x58026000` | Analog keypad columns on older boards |
| DBGMCU | `0x5C001000` | Debug in low-power modes, trace clocks |
