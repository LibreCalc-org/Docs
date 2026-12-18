# Return to Stock Epsilon

Replace LibreCalc with the official NumWorks bootloader and Epsilon OS on a NumWorks N0120, using the
[Advanced Flasher](/flasher/advanced). You need a working LibreCalc boot menu, a USB-C data cable and Chrome,
Edge or Opera. No CLI or file preparation is needed.

This installs the current official firmware. Stock Epsilon restores NumWorks' security restrictions, so
installing LibreCalc again depends on the available [unlock method](/tutorials/install-librecalc#_2-unlock-the-calculator).

::: warning Read before flashing
Flashing a bootloader carries high risks and can **leave your device BRICKED** if you follow the steps wrongly, or flash bad/invalid firmware to the boot sector. Join our [Discord server](https://discord.gg/D8dKsYvVSR) if you need help.
:::

## 1. Save your files and download Epsilon

Copy any Python scripts you want to keep with the [Python Flasher](/flasher/python), and save your external apps
and other files. Flashing slot B replaces its current contents.

[Sign in to NumWorks](https://my.numworks.com/users/sign_in) and download the
[official N0120 firmware](https://my.numworks.com/firmwares/N0120/stable.dfu) as `stable.dfu`.
Use this same file for both writes below. If the boot menu does not work, [recover LibreCalc](/how-to/recover) first.

## 2. Write Epsilon to slot B

1. Connect the calculator and press **RESET** on the back.
2. Select **DFU** in LibreCalc's boot menu and press **OK**.
3. Open the [Advanced Flasher](/flasher/advanced) in another tab. Click **Connect device** and select
   **LibreCalc Calculator** (`0483:a291`). The calculator must show LibreCalc's **DFU mode** screen.
4. Choose `stable.dfu` and set:

| Field | Value |
|---|---|
| DFU interface | Alternate `0`, with a memory map that includes external flash at `0x90000000` |
| Protocol | **ST DfuSe** |
| Action | **Write to device (-D)** |
| Images to write | **Only** `0x90400000` and `0x907f0000`; uncheck every other image |
| Address | Leave blank; the DFU file contains the addresses |
| Force | Unchecked |

These two images contain Epsilon's slot B firmware and storage. If either is missing, stop and check that you
downloaded the N0120 firmware.

Keep the detected **Transfer size**. Leave **Mass erase before writing**, **Leave DFU after writing**,
**Device will reset during the write** and **USB reset after transfer** unchecked throughout this tutorial.

Click **Run operation** and wait for **Write completed**. Keep the calculator connected. Do not select the
`0x08000000` image in this mode: LibreCalc protects part of that region and would refuse the write partway through.

## 3. Restore the stock bootloader

1. Click **Disconnect** in the Advanced Flasher.
2. On the calculator, hold **6** and press **RESET** on the back. Release **6** once the LED turns red; the screen
   stays dark. This is the STM32 ROM bootloader.
3. Click **Connect device** and select **DFU in FS Mode** (`0483:df11`).

For connection or driver errors, see [Fix USB Connection Problems](/how-to/usb-troubleshooting).

Keep `stable.dfu` selected and change:

| Field | Value |
|---|---|
| DFU interface | Internal flash at `0x08000000`, usually alternate `0` |
| Protocol | **ST DfuSe** |
| Action | **Write to device (-D)** |
| Images to write | **Only** `0x08000000`; uncheck every other image |
| Address | Leave blank |
| Force | Checked; the file identifies `0483:a291`, while ROM DFU uses `0483:df11` |

Recheck **Images to write** after reconnecting: only the internal-flash image must be checked. **Force** bypasses
the firmware-ID and memory-map checks; the ROM bootloader cannot write the external-flash images.

This write erases the factory metadata in the last internal-flash sector. The stock bootloader detects the PCB
revision again on first boot; this procedure does not preserve the old Epsilon rollback state.

Click **Run operation** and wait for **Write completed**. If the write fails, leave the calculator in ROM DFU
and ask on Discord before resetting.

## 4. Start Epsilon

Click **Disconnect**, then press **RESET** on the calculator without holding a key. The NumWorks bootloader should
start Epsilon from slot B. Open **Settings → About** to check the version.

The stock bootloader rejects the LibreCalc image still in slot A. This restores the bootloader and OS; it does not
securely erase old data. Use NumWorks' normal update process for future Epsilon updates.
