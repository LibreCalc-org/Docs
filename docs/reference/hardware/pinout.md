# Pin Map

Every MCU pin whose job on the N0120 is known, and the board's debug pads. This is the one place pins are listed;
other hardware pages link here. AF is the alternate-function number written to `GPIOx_AFR`.

**Role not identified** means firmware drives the pin, but what it connects to on the board is not established.
Pins not listed are left in analog mode.

## Display (FMC, 16-bit 8080 bus)

| Pin | AF | Signal |
|---|---|---|
| PC7 | 9 | `FMC_NE1`, chip select for bank 1 at `0x60000000` |
| PD4 | 12 | `FMC_NOE`, read strobe |
| PD5 | 12 | `FMC_NWE`, write strobe |
| PD11 | 12 | `FMC_A16`, command/data select |
| PD14, PD15, PD0, PD1 | 12 | `FMC_D0`–`FMC_D3` |
| PE7, PE8 | 12 | `FMC_D4`, `FMC_D5` |
| PD8, PD9, PD10 | 12 | `FMC_D13`–`FMC_D15` |
| PA4, PA5, PB14, PB15 | 12 | Data lines among `FMC_D6`–`FMC_D12` |
| PC0, PC12, PD2 | 1 | Data lines among `FMC_D6`–`FMC_D12` |
| PB1 | input | Tearing-effect (TE) output from the panel |
| PE4, PE5, PC13 | output | High before the panel starts, released when it powers down. Role not identified |
| PD3 | output | Backlight driver enable and dimming pulses |

The last seven data pins use STM32H72x-specific alternate functions; the datasheet's AF table says which carries
each of `FMC_D6`–`FMC_D12`. All 20 FMC pins run at medium speed. See [Display](/reference/hardware/display).

## External flash

| Pin | AF | Signal |
|---|---|---|
| PB2 | 9 | `OCTOSPIM_P1_CLK` |
| PB10 | 9 | `OCTOSPIM_P1_NCS` |
| PB12 | 12 | `OCTOSPIM_P1_IO0` or `IO2` |
| PB13 | 4 | `OCTOSPIM_P1_IO0` or `IO2` |
| PD12 | 9 | `OCTOSPIM_P1_IO1` |
| PD13 | 9 | `OCTOSPIM_P1_IO3` |
| PB11 | output | Power for the flash chip |

See [External Flash](/reference/hardware/external-flash).

## Keypad

| Pin | Role |
|---|---|
| PA1, PA0, PA2, PA3, PA6, PA7, PA8, PA10, PA15 | Rows 0–8: open-drain outputs, no pull |
| PC1, PC9, PC11, PC4, PC5, PC6 | Columns 0–5 on PCB ≥ 420: inputs with pull-ups |
| PC1, PC2, PC3, PC4, PC5, PC6 | Columns 0–5 on older boards. PC2/PC3 are read through ADC3 (`PC2_C`/`PC3_C`) |

PA0 is also the STM32's `WKUP1` pin. See [Keypad](/reference/hardware/keypad).

## Power, battery and USB

| Pin | AF | Role |
|---|---|---|
| PB0 | analog | Battery voltage through a 2:1 divider (`ADC1_INP9`) |
| PC10 | input, pull-up | Charger status: **low while charging** |
| PA9 | input | USB VBUS sense |
| PA11 | 10 | `OTG_HS_DM` |
| PA12 | 10 | `OTG_HS_DP` |

See [Power & Battery](/reference/hardware/power-battery) and [USB](/reference/hardware/usb).

## Status LED

| Pin | AF | Signal | Colour |
|---|---|---|---|
| PB4 | 2 | `TIM3_CH1` | Red |
| PB5 | 2 | `TIM3_CH2` | Green |
| PC8 | 2 | `TIM3_CH3` | Blue |

Active high. Driven as plain GPIO each channel is fully on or off; through TIM3 it takes any colour.

## Board revision straps

**PC3** and **PC11**, sampled with pull-downs, tell PCB 415 and 425 apart; see
[PCB version](/reference/hardware/soc#pcb-version).

## Debug

| Pin | AF | Signal |
|---|---|---|
| PA13 | 0 | `SWDIO` (JTMS) |
| PA14 | 0 | `SWCLK` (JTCK) |
| PB3 | 0 | `SWO` (JTDO / TRACESWO) |

No UART is brought out to a known pad.

### Debug pads

The board has a 10-position debug footprint in the bottom right corner. This pinout is from Ayabusa's
[N0120 write-up](https://blog.ayabusa.dev/2025/11/07/lets-create-an-os-for-the-numworks-a-different-approach-part-2/),
which does not give the orientation. Confirm it against your board.

| | |
|---|---|
| 3.3V | JIO |
| GND | JTCK |
| GND | JTDO |
| NC | NC |
| NC | NRST |

| Pad | MCU pin | Signal |
|---|---|---|
| JIO | PA13 | `SWDIO` |
| JTCK | PA14 | `SWCLK` |
| JTDO | PB3 | `SWO`, optional |
| NRST | NRST | Reset, needed to connect under reset |
| 3.3V | V<sub>DD</sub> | Reference only. Never power the board from it |
| GND | GND | |

How to use them: [Wire an SWD Probe](/how-to/swd-probe).
