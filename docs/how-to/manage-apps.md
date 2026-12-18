# Manage NWA Apps

Install, list and delete external apps (`.nwa`) on a calculator running LibreCalc. Open **Home** on
the calculator first: only Home accepts apps.

## In the browser

Open the [NWA Apps Flasher](/flasher/apps) in a Chromium-based browser, connect, and pick files. It links `.nwa`
files in the browser, so no tools are needed.

## With lcnwa.py

Get `lcnwa.py` from the SDK (`librecalc-sdk.tar.gz` in a [release](https://github.com/LibreCalc-org/OS/releases))
or a LibreCalc checkout. Linking a `.nwa` needs `ld.lld` and `llvm-objcopy`; see
[requirements](/reference/librecalc/cli-tools).

```sh
python3 tools/lcnwa.py install game.nwa             # the calculator asks: slot A or B
python3 tools/lcnwa.py install game.nwa=data.bin    # with external data
python3 tools/lcnwa.py list
python3 tools/lcnwa.py delete Game
```

Add `--slot-b` to offer slot B first. Slot B holds up to 4 MiB of apps, but **erases a second firmware** there
(the calculator warns first).

## On the calculator

Select an app's tile in Home and press **Backspace** to delete it. Apps that are running or paused cannot be
deleted.

## Install many apps at once

The bootloader's DFU mode can write a set of apps in one go. This **replaces every app** in the slot:

```sh
python3 tools/lcnwa.py dfu game.nwa other.nwa -o apps.dfu [--slot-b]
dfu-util -d 0483:a291 -a 0 -D apps.dfu     # boot menu → DFU
```

For slot A, `lcnwa.py` needs the installed firmware image to know where apps start (`--firmware`).

How apps are placed and run: [How External Apps Run](/reference/librecalc/external-apps).
