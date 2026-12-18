# Hardware Drivers

How LibreCalc drives the hardware, where it makes its own choices (`hardware/src/`). The hardware facts these
build on are in [Hardware reference](/reference/hardware/soc); Epsilon's choices are in
[Epsilon drivers](/epsilon/drivers).

## Clocks

PLL1 runs from **CSI** (4 MHz). Three speed profiles share the same bus dividers (AHB ÷2, every APB ÷2):

| Profile | Used by | PLL1 reference | `SYSCLK` | FMC and OCTOSPI clock |
|---|---|---|---|---|
| `STOCK_CPU_MHZ` | Boot menu, DFU | 1 MHz (`DIVM1 = 4`) | 270 MHz | AHB, 135 MHz |
| `FAST_CPU_MHZ` | LibreCalc kernel | 2 MHz (`DIVM1 = 2`) | 520 MHz | PLL1 Q ÷4, 130 MHz |
| `EPSILON_CPU_MHZ` | Just before booting Epsilon | 2 MHz | 540 MHz | PLL1 Q ÷4, 135 MHz |

- The OCTOSPI prescaler is ÷2 (`DCR2.PRESCALER = 1`).
- PLL2 is left alone, so a memory-mapped OCTOSPI that earlier code set up on PLL2 R keeps working.
- The ADC runs from CSI through `CKPERSEL`.
- **TIM2** is a free-running 32-bit microsecond counter, extended to 64 bits in software. Its capture/compare 1
  wakes the core from `WFI`.
- The **RTC** runs from LSI.

## Display

The standard [power-up](/reference/hardware/display#power-up) with a 120 ms wait after SLPOUT. MADCTL is set to
`0xA0` once. `wait_for_vblank` gives up after 50 ms.

## Keypad

- `read_keyboard` scans rows 0 to 8, waiting 100 µs after driving each row.
- To wait for a key, it drives all rows low, arms falling-edge EXTI on the columns and sleeps with `WFI`. On boards
  before PCB 420 it polls every 20 ms instead, because the analog columns cannot raise EXTI interrupts.

## Battery

- ADC1 calibrated in two passes (linearity, then differential).
- Level as a percentage: `(V − 3.6) × 166`, clamped to 0–100.
- One reading per second, averaged as 7/8 old + 1/8 new, because 1 % is only 6 mV.

## LED

TIM3 PWM with a 58-tick period. `blink` reprograms TIM3 for a 1 s period, 50 % on. External apps can set it with
[`lc_led_set`](/reference/librecalc/eadk-api#librecalc-additions); it turns off when they exit.

## Power

| Function | Does |
|---|---|
| `standby()` | Panel off (`0x28`, `0x10`), backlight low. Arms EXTI on PA0's rising edge, sets `SLEEPDEEP` and calls the bootloader's `suspend` trampoline. Turns the panel back on after waking |
| `power_off()` | Keypad pins to analog, then Standby with `WKUP1` (PA0, pull-down). Waking resets the chip |

## USB

`synopsys-usb-otg` with `usb-device`, the [standard clock set-up](/reference/hardware/usb#bring-up) and a
1024-word FIFO.

## Debug

LibreCalc never reconfigures PA13, PA14 or PB3, so SWD stays available while it runs. On a panic or HardFault,
`hardware::crash` turns the LED magenta and prints the fault on screen; see [Get Debug Output](/how-to/debug-output).
