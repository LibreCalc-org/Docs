# Power & Battery

The N0120 runs on a rechargeable lithium battery and charges over USB-C. The charger works on its own: firmware
never sends it commands, and only watches three signals ([pins](/reference/hardware/pinout#power-battery-and-usb)):

| Signal | Pin | Meaning |
|---|---|---|
| Battery voltage | PB0 (`ADC1_INP9`) | Half the battery voltage, through a 2:1 divider |
| Charging | PC10 | Pull-up input, **low while charging** |
| USB power | PA9 | High when VBUS is present |

## Battery voltage

**ADC1** measures channel 9 against **VREFBUF** set to 2.5 V (`VRS = 0`):

| Setting | Value |
|---|---|
| Channel | 9 (`PCSEL` bit 9), the only conversion in the sequence |
| Sample time | `SMP9 = 7`, 810.5 cycles |
| Calibration | Linearity and differential mode (`ADCALLIN`, `ADCALDIF`) |
| Result | 16-bit, from `ADC1_DR` |

```
V_battery = raw × 2.5 V × 2 / 65535
```

A 1 % step of charge is only a few millivolts, less than the ADC noise, so readings need averaging. How the
firmwares turn volts into a level: [Epsilon](/epsilon/drivers#battery-and-led),
[LibreCalc](/reference/librecalc/drivers#battery).

## Status LED

An RGB LED on **PB4** (red), **PB5** (green) and **PC8** (blue), active high. Those pins are channels 1–3 of
**TIM3** (AF2), so PWM on TIM3 mixes any colour. As plain GPIO outputs, each channel is just on or off.

## Wake-up sources

| Source | Pin | Arm as |
|---|---|---|
| On/Off key | PA0 | Stop: EXTI0, rising edge, pull-down. Standby: `WKUP1`, rising edge, pull-down |
| USB plugged or unplugged | PA9 | EXTI9, both edges |
| Charge state change | PC10 | EXTI10 |

On/Off wakes on a rising edge because the keypad rows are released during sleep; see
[Keypad → Electrical](/reference/hardware/keypad#electrical). Standby wakes with a full reset.

## Reset

- **Software reset:** write `0x05FA0004` (`VECTKEY | SYSRESETREQ`) to `SCB_AIRCR`.
- **Reset cause:** `RCC_RSR.SFTRSTF` marks a software reset; `RMVF` clears the flags.
- **RESET button** on the back resets the chip. What happens next depends on the bootloader and on whether **6**
  is held: see [Ways into DFU](/reference/librecalc/usb-dfu#ways-into-dfu).
