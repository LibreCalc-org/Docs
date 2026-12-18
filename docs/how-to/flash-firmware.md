# Flash Firmware

Update LibreCalc, reinstall its bootloader, or put a second firmware in slot B. Installing LibreCalc for the first
time starts with an exploit instead: follow the [install tutorial](/tutorials/install-librecalc).

## Which file goes where

| To flash | File | Calculator mode |
|---|---|---|
| LibreCalc (update) | `librecalc-firmware.dfu` | Boot menu → **DFU** |
| LibreCalc bootloader | `librecalc-bootloader.dfu` | ROM DFU: hold **6** and press **RESET**, or from an exploit |
| A second firmware | Any slot B image | Boot menu → **DFU**, with the web flasher |

The files are in every [LibreCalc release](https://github.com/LibreCalc-org/OS/releases), or in `build/` after
`make all`. Updates keep your [saved data](/reference/librecalc/memory-map#external-flash) and installed apps,
unless the new firmware grows over them.

## With the web flasher

Use a Chromium-based browser (Chrome, Edge, Opera). The [Firmware Flasher](/flasher/firmware) always flashes the
latest release.

1. On the calculator, press **RESET** on the back, then choose **DFU** in the boot menu.
2. In the flasher, click **Connect & flash** under **Flash LibreCalc**, pick **LibreCalc Calculator**, and wait for
   **Done**.
3. Press **BACK** on the calculator to restart.

For slot B, choose a `.dfu` or `.bin` under **Flash slot B** instead. The flasher keeps only the slot B part of a
`.dfu`, so a full NumWorks release is safe to use.

If the calculator does not appear in the connect dialog, see [Fix USB Connection Problems](/how-to/usb-troubleshooting).

## With dfu-util

Choose **DFU** in the boot menu first.

```sh
# Update LibreCalc
dfu-util -d 0483:a291 -a 0 -D librecalc-firmware.dfu
```

For the bootloader, use the ROM DFU (`0483:df11`) instead: hold **6** and press **RESET**, or see
[Recover a Calculator](/how-to/recover).

```sh
# Update LibreCalc bootloader
dfu-util -d 0483:df11 -a 0 -D librecalc-bootloader.dfu
```

::: warning Slot B with dfu-util
A NumWorks release `.dfu` also contains NumWorks' bootloader and a slot A image. Flashing it whole with `dfu-util`
replaces LibreCalc's bootloader. Extract the slot B part first, or use the web flasher.
:::

Why the modes differ, and what each accepts: [USB & DFU](/reference/librecalc/usb-dfu).
