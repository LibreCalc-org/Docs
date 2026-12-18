# Display

A **320 × 240** colour LCD, 57.6 mm × 43.2 mm active area. The panel has its own controller and frame memory, so
the STM32's LTDC is unused: the CPU writes pixels over a 16-bit parallel 8080-style bus driven by the **FMC**. The
command set is MIPI DCS plus ST7789-family extensions. Pins: [Pin Map](/reference/hardware/pinout#display-fmc-16-bit-8080-bus).

## Bus

FMC bank 1, sub-bank 1 (`FMC_NE1`), 16-bit SRAM mode. Address line `A16` selects command or data:

| Address | Port |
|---|---|
| `0x60000000` | Command (D/C low): write a halfword whose low byte is the command |
| `0x60020000` | Data (D/C high): parameters and pixels, or reads |

With a 16-bit bus `FMC_A16` follows address bit 17, which puts the data port `0x20000` above the command port.
Map the region as **Device** memory in the MPU so writes reach the bus in order, uncached and unmerged.

| Register | Value |
|---|---|
| `FMC_BCR1` | `MBKEN`, `MWID = 1` (16-bit), `MTYP = 0` (SRAM), `MUXEN = 0`, `WREN`, `EXTMOD`, then `FMCEN` |
| `FMC_BTR1` (read) | `ADDSET = 15`, `DATAST = 67`, `BUSTURN = 0`, `ACCMOD = 0` |
| `FMC_BWTR1` (write) | `ADDSET = 6`, `DATAST = 6`, `BUSTURN = 0`, `ACCMOD = 0` |

The timings count FMC kernel-clock cycles. At 180 MHz a write takes about 67 ns and a read about 0.46 µs: reads
are much slower to meet the panel's read timing.

## Power-up

```mermaid
flowchart TD
  A["Configure 20 FMC pins<br/>PE4, PE5, PC13 high · PB1 input"] --> B["Wait 120 ms, enable FMC"]
  B --> C["0x01 SWRESET, wait 5 ms"]
  C --> D["0x11 SLPOUT, wait 120 ms"]
  D --> E["0x04 RDDID → panel ID"]:::warn
  E --> F["0x3A 0x55 COLMOD · 0x35 0x00 TEON"]
  F --> G["Panel-specific settings<br/>frame rate, power, gamma"]:::warn
  G --> H["0x21 INVON · 0x29 DISPON"]
  H --> I["Backlight on"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

### Panel variants

| ID (RDDID) | `0xC6` frame rate | Extra power setup | Gamma `0xE0` / `0xE1` |
|---|---|---|---|
| `0x4E4101`, `0x4E4105`, `0x4E4106`, `0x4E4801` | `0x1E` | — | A / A |
| `0x4E4601` | `0x05` | — | E / E |
| `0x4E4102` | `0x05` | family 1 | B / B |
| `0x4E5401` | `0x05` | family 1 | C / D |
| `0x4E4901`, `0x4E4902` | `0x0F` | family 2 | F / G |
| any other | `0x05` | — | panel default |

| Command | Family 1 | Family 2 |
|---|---|---|
| `0xB2` porch control | `0C 0C 00 33 33` | same |
| `0xC0` LCM control | `2C` | same |
| `0xC2` VDV/VRH enable | `01` | same |
| `0xC4` VDV set | `20` | same |
| `0xD0` power control 1 | `A4 A1` | same |
| `0xB7` gate control | `35` | `57` |
| `0xBB` VCOM | `3C` | `1C` |
| `0xC3` VRH set | `10` | `0F` |

The seven 14-byte gamma tables A–G are in LibreCalc's `hardware/src/display.rs` (and Epsilon's
`display_panel.hpp`).

## Drawing

1. `0x36` MADCTL `0xA0` (row/column exchange, row mirror) gives row-major drawing in landscape.
2. `0x2A` CASET and `0x2B` RASET set the column and row range, four bytes each: start high, start low, end high,
   end low.
3. `0x2C` RAMWR, then one RGB565 halfword per pixel on the data port.

### Reading pixels back

The panel only reads in 18-bit colour:

1. `0x3A 0x66` (18 bits per pixel), set the area, `0x2E` RAMRD.
2. Discard one dummy halfword.
3. Read three halfwords per two pixels: one byte per component, in the top bits of each byte.
4. `0x3A 0x55` back to RGB565.

### Tearing effect

**PB1** carries the TE signal. Poll it for a low-to-high edge (give up after about 50 ms) and draw right after,
to stay ahead of the refresh scan.

### Sleep

Off: `0x28` DISPOFF, `0x10` SLPIN, wait 5 ms, then disable the FMC and set its pins to analog. On: `0x11` SLPOUT,
wait 120 ms, `0x29` DISPON.

## Backlight

**PD3** drives the backlight driver's enable input, which also counts pulses for 16 brightness levels. There is no
PWM.

| To | Do |
|---|---|
| Turn on | Drive PD3 high, wait 50 µs. The driver starts at level 15 (full) |
| Dim one step | A low pulse of about 20 µs. Level 0 wraps to 15 |
| Go from `current` to `target` | `(current − target) mod 16` pulses |
| Turn off | Hold PD3 low. After about 4 ms the driver resets to level 15 |
