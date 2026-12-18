# Kernel

The Epsilon kernel sits at the start of each slot, signed together with its userland. It owns the hardware, runs
privileged, and gives the unprivileged userland [61 SVCs](/epsilon/svc-table).

## Start-up

```mermaid
flowchart TD
  A["Reset: .data, .bss, MPU, clocks, priorities,<br/>vector table → 0x2403F400, caches"] --> B{"Bootloader<br/>header v3?"}
  B -- no --> X["Reinstall it and reset"]:::danger
  B -- yes --> C["Record reset cause, initialize the board<br/>(SWD pins → analog)"]
  C --> D["Lock flash and option bytes until reset"]:::danger
  D --> E{"Clearance 2?"}
  E -- yes --> W["Unofficial-software warning"]:::warn --> F
  E -- no --> F["Drop to unprivileged,<br/>jump to userland at slot + 0x20030"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

A HardFault in the kernel resets the chip.

### Option-byte lock

Just before entering userland, the kernel writes invalid keys, zero twice, to `FLASH_KEYR` and `FLASH_OPTKEYR`. The
STM32 treats that as an unlock violation and keeps flash programming and the option bytes **locked until the next
reset**, so nothing running later in that boot can change them. BusFaults are enabled around the writes and the
handler simply returns. In 26.4.2, `dsb`/`isb` fence the writes.

## SVC dispatch

Userland calls `svc #n`. The handler reads `n` from the instruction itself:

1. `n` above 60 is ignored.
2. If the [clearance level](/epsilon/#clearance-levels) is not 0, the LED calls are refused: 36
   `led_set_blinking`, 37 `led_set_color`, 38 `led_update_color_with_plug_and_charge` and 58 `led_set_lock`.
3. Empty entries (25, 40, 41) are ignored.
4. Otherwise the handler runs with `r0`–`r2` (and `s0`–`s15` for float arguments) from the caller's frame.

## External apps

When the userland finds external apps it calls SVC 6, which raises clearance to 1, turns the LED off and makes all
8 MiB of external flash executable. It then shows a "third party applications" warning saying the apps are
disabled in exam mode, and waits for a key.

SVC 7 does the same for an **unsigned userland in the other slot**, raising clearance to 2. It first checks that
the userland header is in the opposite slot, is well formed (magic `0xDEC0EDFE` at both ends, no zero fields) and
does not require a newer kernel; otherwise it resets or demands an official upgrade.

## Circuit breaker

The circuit breaker lets the userland abandon a long computation when the user presses a key. The userland sets a
**checkpoint** of a given type (Home, Back or any key) with SVC 11. The kernel saves the registers, including
`s16`–`s31` and `FPSCR`, and the stack. When a matching key arrives, PendSV restores the checkpoint, and execution
continues there as if the checkpoint call had just returned.

| SVC | Call |
|---|---|
| 8 | `has_checkpoint(type)` |
| 9 | `load_checkpoint(type)` |
| 10, 13 | `lock`, `unlock`: hold off interruptions in critical sections |
| 11 | `set_checkpoint(type)` |
| 12 | `status()`: busy, interrupted, set or ignored |
| 14 | `unset_checkpoint(type)` |

TIM6 fires a delayed checkpoint 100 ms after a request.

## MPU

`PRIVDEFENA` is set, so privileged code falls back to the default map; userland only reaches these regions. A
higher region wins where they overlap. Access is privileged / unprivileged.

| # | Base | Size | Access | Exec | Type | Purpose |
|---|---|---|---|---|---|---|
| 0 | `0x08000000` | 512 KiB | RO / RO | yes | Normal, WT | Bootloader |
| 1 | `0x24000000` | 256 KiB | RW / RW | no | Normal, WB, shareable | AXI SRAM |
| 2 | `0x2403F000` | 4 KiB | RW / none | no | Normal, WB, shareable | Kernel RAM |
| 3 | `0x40040000` | 256 KiB | RW / RW | no | Device | USB OTG core |
| 4 | `0x00000000` | 4 GiB, only `0x60000000`–`0x9FFFFFFF` enabled | none / none | no | Strongly ordered | Background deny |
| 5 | `0x60000000` | 256 MiB | RW / none | no | Device | Display |
| 6 | `0x90000000` | 8 MiB | RO / RO | no | Normal, WT | External flash |
| 7 | running slot | 4 MiB in 512 KiB subregions | RO / RO | yes | Normal, WT | Signed code |
| 8 | `0x40040000` | 32 B | RW / RO | no | Device | OTG `GOTGCTL`–`GRXSTSR` |
| 9–15 | — | — | — | — | — | Disabled |

- **No executable RAM.** The only executable memory is internal flash and the part of the running slot that
  region 7 covers: the 512 KiB subregions entirely below the userland's `external_apps_flash_start`.
- **Clearance 1 or 2** clears execute-never on region 6 and disables region 7, making all external flash
  executable (still read-only).
- **USB:** userland drives the OTG core itself through region 3. Region 8 makes the first 32 bytes read-only; it
  writes them through SVC 60, which always clears `GAHBCFG.DMAEN` so USB DMA cannot reach kernel memory.
- **Bootloader reinstall** briefly makes region 0 writable and region 7 non-cacheable.

## Interrupts

| IRQ | Vector | Purpose |
|---|---|---|
| 6–10, 23, 40 | EXTI0–4, EXTI9_5, EXTI15_10 | Keypad columns |
| 28 | TIM2 | Event timer and busy spinner |
| 30 | TIM4 | Keypad debounce |
| 54 | TIM6_DAC | Delayed circuit-breaker checkpoint |
| 127 | ADC3 | Analog watchdogs on old keypad columns |
| — | SysTick | 1 ms tick, 64-bit counter |
| — | PendSV, SVCall | Circuit breaker, SVCs |

All IRQs have priority `0x10`.
