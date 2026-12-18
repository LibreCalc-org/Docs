# Recover a Calculator

Get a calculator with LibreCalc's bootloader working again when LibreCalc does not start, the boot menu is broken,
or a flash went wrong.

To reinstall NumWorks' bootloader and OS, follow [Return to Stock Epsilon](/tutorials/return-to-stock).

Pick the first route that works:

```mermaid
flowchart TD
  A{"Boot menu<br/>after RESET?"} -- yes --> M["Boot menu → DFU:<br/>reflash LibreCalc"]:::ok
  A -- no --> B{"6 + RESET:<br/>USB connected?"}
  B -- yes --> R["ROM DFU:<br/>reflash the bootloader"]:::ok
  B -- no --> H["Troubleshoot first,<br>may need BOOT0 or SWD"]:::danger
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

## From the boot menu

1. Press **RESET** on the back. The boot menu appears.
2. Choose **DFU** and [flash LibreCalc](/how-to/flash-firmware). If the menu itself is broken, check
   the steps below.

## ROM DFU

The STM32's own DFU lives in read-only system memory, so nothing on the calculator can break it.

The bootloader checks the **6** key before it touches any other hardware, so this works even when everything
after that point is broken. Hold **6** and press **RESET**. The LED turns red and the screen stays dark.
The calculator appears as **DFU in FS Mode** (`0483:df11`), and the
[Firmware Flasher](/flasher/firmware)'s **Flash the bootloader** step works.

## Hardware recovery

If the bootloader crashes before it reads the keypad, neither DFU above is reachable:

- **BOOT0:** with the ROM boot address still configured, a temporary bridge can select ROM DFU at power-on.
  Follow [Unbrick with BOOT0](/tutorials/boot0-recovery) for the pads, power sequence and bootloader reinstall.
- **SWD:** a debug probe can reflash internal flash; see [Wire an SWD Probe](/how-to/swd-probe).
