# Drivers & Power

How the stock bootloader and kernel program the hardware. The hardware facts themselves are in the
[Hardware reference](/reference/hardware/soc).

## Clocks

```mermaid
flowchart TD
  HSI["HSI 64 MHz ÷ 8 = 8 MHz"] --> P1["PLL1: ÷4 → 2 MHz × 270<br/>540 MHz VCO"]
  HSI --> P2["PLL2: ÷2 → 4 MHz × 50 + fraction<br/>200–204 MHz VCO"]
  P1 -- "P ÷1" --> SYS["SYSCLK 540 MHz"]
  P1 -- "Q ÷3" --> FMC["FMC 180 MHz"]
  P2 -- "P ÷17" --> ADC["ADC ≈ 11.8 MHz"]
  P2 -- "R ÷2" --> OSPI["OCTOSPI ≈ 100 MHz"]
  SYS -- "÷2" --> AHB["AHB 270 MHz"]
  AHB -- "÷2" --> APB["APB1–4 135 MHz<br/>timers 270 MHz"]
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

The CPU drops to **÷512** (`D1CPRE`), about 1.05 MHz, during every `timing_msleep`, and every interrupt handler
switches back to full speed for its own duration. SysTick, TIM2, TIM4 and the LED timers are reprogrammed at each
switch so they keep their tick rates. Short delays are calibrated busy loops: 86 iterations per µs at full speed,
146 per ms at ÷512.

### PLL2 dithering

At reset the bootloader sets up a loop that keeps changing PLL2's fractional multiplier with no CPU involvement,
spreading the OCTOSPI and ADC clocks over about 2 % to reduce emissions:

```mermaid
flowchart TD
  A["LPTIM2<br/>ARR 9, CMP 4, ÷2"] --> B["DMAMUX2 request generators"]
  B --> C["BDMA ch 0: next triangle-table entry<br/>SRAM4 0x38000008 → RCC_PLL2FRACR"]
  B --> D["BDMA ch 1: toggle PLL2FRACEN<br/>so the new fraction applies"]
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

`FRACN2` sweeps 0 → 8191/8192 → 0. The loop stops before Stop and restarts after.

### Timers

| Timer | Set-up | Tick | Purpose |
|---|---|---|---|
| SysTick | Reload 67 500, CPU ÷ 8 | 1 ms | 64-bit millisecond counter |
| TIM2 | PSC 53 999 | 5 kHz | Events and busy spinner |
| TIM4 | PSC 269, ARR 20 000 | 1 MHz, 20 ms | Keypad debounce |
| TIM6 | PSC 53 999, ARR 500 | 100 ms | Delayed [circuit-breaker](/epsilon/kernel#circuit-breaker) checkpoint |
| TIM3 | ARR 57 | 5 kHz | LED PWM |
| TIM1 | | 5 kHz | LED blink gate |

## Keypad

The kernel does not poll. It waits for interrupts ([matrix](/reference/hardware/keypad)):

```mermaid
flowchart TD
  A["Idle: all rows low,<br/>column EXTIs on both edges"] --> B["Column EXTI: full speed, scan, start TIM4"]
  B --> C["Scan rows 8 → 0<br/>drive low, wait 5 µs, read GPIOC_IDR"]
  C --> D{"Settled after<br/>20 ms?"}
  D -- no --> C
  D -- yes --> E["Push to the 5-entry queue"]:::ok
  E --> A
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

On boards before PCB 420, ADC3's analog watchdogs 2 and 3 watch the two analog columns while idle and stand in for
EXTI. The kernel masks the state with `0x001F7DF7FFFFF17F`.

## Display

The kernel follows the [standard power-up](/reference/hardware/display#power-up) with these differences:

- It waits only **5 ms** after SLPOUT.
- It draws with MADCTL `0xA0`, but switches to `0x00` for column-major fills.
- It writes 8 pixels per loop iteration.
- For readback it sends `0x3A 0x06`, and `0x3A 0x05` to switch back.

Brightness runs 0–240 (`Ion::Backlight::MaxBrightness`). The kernel stores `brightness >> 4` as the
[backlight level](/reference/hardware/display#backlight), pulsing 20 µs low and 20 µs high.

## Battery and LED

**Charge levels** (`Ion::Battery::Charge`): the first threshold above the voltage, or `FULL`. ADC1 runs from PLL2 P.

| Level below | EMPTY | LOW | P40 | P60 | P80 |
|---|---|---|---|---|---|
| Discharging | 3.60 V | 3.78 V | 3.84 V | 3.95 V | 4.08 V |
| Charging | 3.64 V | 3.80 V | 3.86 V | 3.97 V | 4.10 V |

While charging the reported level only goes up, and on battery only down, unless the caller forces an update.

**LED:** TIM3 PWM mode 2, 58-tick period. Each RGB565 component is widened to 8 bits and maps to an on-time of
`component / 255 × 57` ticks. Blinking gates TIM3 from TIM1 (`SMS = 5`, `ITR0`). While charging the LED is
**orange**, plugged in but not charging **green**, otherwise off. With [clearance](/epsilon/#clearance-levels) above
0 the LED SVCs are refused, and SVC 58 freezes the current colour.

## Power

```mermaid
flowchart TD
  A["power_suspend (SVC 44)<br/>display, backlight, keypad, USB, ADC1 off"] --> B{"LED lit?"}
  B -- yes --> S["Sleep, clock on 8 MHz HSI"]
  B -- no --> T["Stop, D2 in Standby"]
  S --> W{"Woken by"}
  T --> W
  W -- "On/Off alone, USB plugged" --> R["Resume"]:::ok
  W -- "anything else" --> U["Update LED"] --> B
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

Both enter through the bootloader's [`suspend` trampoline](/epsilon/trampolines), which puts the external flash
in deep power-down (`0xB9`), gates clocks, switches to HSI, stops PLL1/PLL2, drops to VOS scale 3, executes
`SEV; WFE; WFE`, and on wake restores everything.

`power_standby` (SVC 43) uses true **Standby**: it waits for On/Off to be released, sets `PDDS_D1..D3`, arms
`WKUP1` (PA0, rising, pull-down) and calls the same trampoline. Waking resets the chip. SVC 42 selects whether
`power_suspend` goes to Standby instead.

## USB

The bootloader and kernel bring USB up as in [Hardware → USB](/reference/hardware/usb#bring-up). After that,
**userland drives the OTG core directly** through MPU region 3; see [Kernel → MPU](/epsilon/kernel#mpu).
