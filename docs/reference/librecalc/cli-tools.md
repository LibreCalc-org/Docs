# lcnwa.py & lcpy.py

Two Python tools in `tools/` of a LibreCalc checkout, and in `tools/` of the SDK (`librecalc-sdk.tar.gz` in every
[release](https://github.com/LibreCalc-org/OS/releases)).

**Requirements:** Python 3. Over USB they need **pyusb** and libusb, plus access to `0483:a291` (on Linux a udev
rule, on Windows WinUSB; see [Fix USB Connection Problems](/how-to/usb-troubleshooting)). `lcnwa.py icon` needs
**Pillow**. Linking needs `ld.lld` and `llvm-objcopy`, or a Rust toolchain's `rust-lld` and `rust-objcopy`.

**Transport:** commands that talk to the calculator use a plugged-in calculator if there is one, and otherwise
the [emulator's USB/IP server](/reference/librecalc/emulator-cli#usbip-serve).

| Option | Effect |
|---|---|
| `--usb` | Only use a calculator over USB |
| `--emulator` | Only use the emulator |
| `--host H`, `--port P` | USB/IP server (default `127.0.0.1:3240`) |

## lcnwa.py

Links and installs [external apps](/reference/librecalc/nwa-format) over [LCAP](/reference/librecalc/lcap-protocol).
The calculator must show **Home**.

| Command | Does |
|---|---|
| `install APP… [--slot-a \| --slot-b]` | Installs each `APP.nwa` or `APP.nwa=DATA`. The calculator asks where; the flag picks which slot it offers first |
| `list` | Lists installed apps: address, size, name |
| `delete NAME` | Deletes an app; the calculator asks first |
| `icon ICON.png -o icon.o` | Turns a 55 × 56 PNG into the icon object (like `nwlink png-icon-o`) |
| `dfu APP… -o apps.dfu [--slot-b] [--firmware BIN]` | Packs apps into a DFU file that **replaces every app** in the slot |

| Global option | Default |
|---|---|
| `--eadk PATH` | `build/eadk.a` in a checkout, `lib/eadk.a` in the SDK. SDKs up to v1.0.0-rc need it passed explicitly |

`dfu` for slot A needs the installed firmware image to know where the app area starts: `--firmware`, by default
`build/librecalc-firmware.bin` (`librecalc-firmware.bin` in the SDK).

## lcpy.py

Transfers scripts to the Python app over [LCPY](/reference/librecalc/lcap-protocol#lcpy-commands). The app must
show its script list or shell.

| Command | Does |
|---|---|
| `list` | Lists scripts |
| `push FILE [NAME]` | Sends a script |
| `pull NAME [FILE]` | Reads a script back |
| `delete NAME` | Deletes a script |
| `run NAME\|FILE` | Runs a script, sending it first if `FILE` exists on the computer |
