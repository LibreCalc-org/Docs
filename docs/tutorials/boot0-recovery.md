# Unbrick with BOOT0

Get a NumWorks N0120 into the STM32's ROM DFU when LibreCalc's boot menu and **6 + RESET** recovery no longer
work. This requires opening the calculator and temporarily bridging two pads on its board.

## Before you start

Try the [software recovery routes](/how-to/recover) first. You need tools to open the case, a temporary conductive
bridge such as an insulated wire with exposed ends, a USB-C **data** cable, and a computer with Chrome, Edge or
Opera.

::: danger Bridge only the two indicated pads
A misplaced wire can short the board and permanently damage the calculator. Disconnect **both USB and the
battery** before fitting or removing the bridge. Keep bare wire away from all other pads and components.
:::

## 1. Open the calculator and disconnect the battery

1. Unplug the USB cable.
2. Open the calculator's case carefully using a T6 screwdriver.
3. Disconnect the battery by its connector, without pulling on the wires. Leave it disconnected until step 5.

## 2. Bridge BOOT0 to 3.3 V

Match the two endpoints of the red line to your board:

- **BOOT0:** the small pad at the left endpoint, just above and to the right of the large circular gold contact.
- **3.3 V:** the pad marked **3.3V** at the right edge, between the **GND** and **VBAT** pads.

[![board](/tutorials/boot0-recovery.png)](/tutorials/boot0-recovery.png)

## 3. Power it from USB and check for ROM DFU

1. Keep the bridge in place and plug the USB data cable into the calculator and computer.
2. The screen may stay dark. Look for a device named **DFU in FS Mode**  on your computer.
3. Confirm the USB ID is **`0483:df11`**. You can connect in the [Advanced Flasher](/flasher/advanced) to see the
   device's ID, or list devices with:

   ```sh
   dfu-util -l
   ```
4. If the calculator has entered DFU and is detected on the computer, you can remove the bridge and continue to step 4. If not, check the bridge and USB connection, then try again.

If the device is missing, check the data cable and [USB permissions or drivers](/how-to/usb-troubleshooting).
Unplug USB before adjusting the bridge, then try again. Do not reconnect the battery while repositioning it.

## 4. Reflash LibreCalc's bootloader

Keep the bridge stable and the calculator powered by USB throughout the flash.

1. Open the [Firmware Flasher](/flasher/firmware). Close any Advanced Flasher tab connected to the device first.
2. Under **Flash the bootloader**, click **Connect & flash** and select **DFU in FS Mode**.
3. Wait for **Done**. Do not unplug USB or move the bridge while the write is running.

Do not use NumWorks' rescue page (`my.numworks.com/devices/rescue`) for this recovery. ROM DFU also does not
preserve the [factory metadata](/reference/librecalc/usb-dfu#dfu-interfaces) when its flash sector is erased.

The boot menu may not appear yet. Finish removing the bridge and restarting before deciding whether recovery
worked.

## 5. Remove the bridge and restart

1. After the flash finishes, unplug USB. The battery should still be disconnected, so the board is now unpowered.
2. Reconnect the battery and close the case.
3. Press **RESET** without holding a key. LibreCalc's boot menu should appear.
4. If the OS also needs reinstalling, choose **DFU** and follow
   [Flash LibreCalc](/tutorials/install-librecalc).

If ROM DFU never appears, the boot address may still point to internal flash, as it does with the
[stock bootloader](/epsilon/bootloader#option-bytes). BOOT0 does not change those option bytes. Ask on Discord or
use [SWD recovery](/how-to/swd-probe) rather than trying other pad combinations.
