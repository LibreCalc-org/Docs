# Clocks & Supply

## Supply and voltage scaling

The STM32H725 has an internal SMPS step-down converter and an LDO. The N0120 runs from the **SMPS**. Before
raising the clock, set:

```mermaid
flowchart TD
  A["PWR_CR3: SDEN 1, LDOEN 0, BYPASS 0<br/>direct SMPS · wait ACTVOSRDY"]:::warn --> B["PWR_D3CR: VOS 0<br/>wait VOSRDY"]
  B --> C["FLASH_ACR: LATENCY 3, WRHIGHFREQ 3"]
  C --> D["PWR_CR3.USB33DEN 1<br/>wait USB33RDY"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

::: warning Write-once
The supply configuration in `PWR_CR3` can only be written once after a power-on reset. Check whether the direct
SMPS supply is already selected before writing it: a wrong value can leave the chip unable to start.
:::

The chip is rated for **550 MHz** at VOS0.

## Oscillators

| Oscillator | Frequency | Notes |
|---|---|---|
| HSI | 64 MHz, divisible by 1/2/4/8 | Default system clock after reset |
| CSI | 4 MHz | Also needed for the I/O compensation cell (`SYSCFG_CCCSR`) |
| HSI48 | 48 MHz | USB and RNG. Trimmed by the CRS from USB start-of-frame |
| LSI | 32 kHz | |
| HSE, LSE | — | Neither firmware enables them. Whether a crystal is fitted is not established |

Without a crystal, full-speed USB depends on the **CRS** trimming HSI48 against the host's 1 kHz start-of-frame
packets; see [USB](/reference/hardware/usb#bring-up).

## Kernel clock sources

| Peripheral | Selector | Used on the N0120 |
|---|---|---|
| FMC (display) | `FMCSEL` | PLL1 Q or the AHB clock |
| OCTOSPI (external flash) | `OCTOSPISEL` | PLL2 R or the AHB clock |
| USB | `USBSEL = 3` | HSI48 |
| ADC | `ADCSEL`, `CKPERSEL` | PLL2 P, or CSI through `per_ck` |
| RNG | `RNGSEL` | HSI48 |

The full clock trees each firmware programs: [Epsilon](/epsilon/drivers#clocks),
[LibreCalc](/reference/librecalc/drivers#clocks).
