# USB

The STM32H725 has one USB OTG controller, `OTG_HS` (USB1), at `0x40040000`. The N0120 uses it in **device mode
at full speed** (12 Mbit/s) through the controller's **embedded full-speed PHY**; there is no external ULPI PHY.

| Pin | Function |
|---|---|
| PA11 | `OTG_HS_DM` (AF10) |
| PA12 | `OTG_HS_DP` (AF10) |
| PA9 | VBUS sense: GPIO input and `GCCFG.VBDEN` |

Which identities the device shows (VID:PID, names, DFU interfaces) is in
[USB & DFU](/reference/librecalc/usb-dfu).

## Bring-up

```mermaid
flowchart TD
  A["Clock: HSI48, USBSEL 3,<br/>CRS on USB SOF (SYNCSRC 2, AUTOTRIMEN, CEN)"] --> B["Supply: PWR_CR3.USB33DEN,<br/>wait USB33RDY"]:::warn
  B --> C["Core: GUSBCFG PHYSEL 1, FDMOD 1, TRDT 6<br/>soft reset GRSTCTL.CSRST"]
  C --> D["Transceiver: GCCFG PWRDWN, VBDEN<br/>DCFG.DSPD 3, RX FIFO"]
  D --> E["Unmask ENUMDNE, RXFLVL, IEPINT<br/>GAHBCFG.GINTMSK"]
  E --> F["Attach: clear DCTL.SDIS"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

Both firmwares poll the core; neither enables the OTG interrupt in the NVIC.

## DMA

The core can DMA into memory (`GAHBCFG.DMAEN`). Epsilon's userland drives the core directly, which is how
Librehax reached kernel memory; see [Epsilon security](/epsilon/security).
