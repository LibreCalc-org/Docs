# Fix USB Connection Problems

When the calculator does not show up in a browser's connect dialog, in `dfu-util -l`, or for `lcnwa.py` and
`lcpy.py`.

First check that the calculator is in the right mode: the boot menu's **DFU** for firmware, **Home** for apps, the
Python app for scripts. Then try another cable, as some USB-C cables only charge.

## Linux

Your user needs permission to access the device. Create `/etc/udev/rules.d/50-numworks-calculator.rules`:

```
SUBSYSTEM=="usb", ATTR{idVendor}=="0483", ATTR{idProduct}=="a291", TAG+="uaccess"
SUBSYSTEM=="usb", ATTR{idVendor}=="0483", ATTR{idProduct}=="df11", TAG+="uaccess"
SUBSYSTEM=="usb", ATTR{idVendor}=="0483", ATTR{idProduct}=="a51a", TAG+="uaccess"
```

Reload the rules and plug the calculator in again:

```sh
sudo udevadm control --reload-rules && sudo udevadm trigger
```

## Windows

Browsers and the Python tools can only talk to the calculator through the **WinUSB** driver. Install it with
[Zadig](https://zadig.akeo.ie/):

1. Download Zadig and run it (no installation needed).
2. Plug in the calculator, in the mode you want to use.
3. In Zadig, open **Options** and turn on **List All Devices**.
4. Select the calculator: **LibreCalc Calculator** (stock Epsilon: **NumWorks Calculator**) or
   **DFU in FS Mode**.
5. Make sure the driver right of the green arrow is **WinUSB**, then click **Install Driver** (or **Replace Driver**).
6. Unplug and replug the calculator, reload the page, and try again.

Each mode is a separate device to Windows, so repeat this for the ROM DFU (`DFU in FS Mode`) if you use it.

## Still nothing

- Only Chromium-based browsers have WebUSB.
- Close other programs that may hold the device: another flasher tab, `dfu-util`, NumWorks' site, or the [laptop browser bridge](/how-to/browse-web#option-a-connect-a-laptop-over-usb).
- Ask on [Discord](https://discord.gg/D8dKsYvVSR).
