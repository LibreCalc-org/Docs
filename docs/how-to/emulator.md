# Use the Emulator

Run LibreCalc without a calculator, take screenshots, and talk to it over USB. Every flag and variable is in the
[Emulator CLI reference](/reference/librecalc/emulator-cli).

## Build it

You need a recent stable Rust toolchain (edition 2024) and the usual X11/Wayland development libraries.

```sh
git clone https://github.com/Dotmazy/N120-Emulator
cd N120-Emulator
./linux/build.sh
```

The binary is `target/dist/numworks-linux-$(uname -m)`. The commands below call it `$E`:

```sh
E=$PWD/target/dist/numworks-linux-$(uname -m)
```

Check it works, from your LibreCalc checkout after `make all`:

```sh
timeout 60 $E --probe build/librecalc.dfu 1000
```

This prints `paused at instruction limit | PC=0x0800…`.

## Open the GUI

```sh
$E build/librecalc.dfu
```

F12 saves a screenshot.

## Take screenshots after key presses

```sh
printf '\377' > ext.bin
N120_EXERCISE_KEYBOARD=revised N120_EXERCISE_BOOT_LCD_WRITES=1 \
N120_EXERCISE_BOOT_INSTRUCTIONS=2000000000 N120_EXERCISE_OBSERVE_SECONDS=3 \
  timeout 60 $E --exercise build/librecalc.dfu ext.bin shots 4 7 7 4
```

`4 7 7 4` presses OK (boot slot A), pauses twice, and presses OK again. The PNGs land in `shots/`. If the
firmware faults, the run stops and names the address and opcode.

## Talk to it over USB

Serve the calculator's USB device over USB/IP, open an app with key presses, and use the normal tools with
`--emulator`:

```sh
N120_USBIP_KEYBOARD=revised N120_USBIP_SPEED=1 N120_USBIP_KEYS="4 7 7" \
N120_USBIP_SNAPSHOT=lcd.png timeout 300 $E --usbip-serve build/librecalc.dfu ext.bin &

python3 tools/lcnwa.py install app.nwa --emulator    # while Home is shown
python3 tools/lcpy.py --emulator push snake.py       # while the Python app is shown
```

Keep `N120_USBIP_SPEED=1`. At unlimited speed the calculator reaches its power-off timeout within seconds.
`lcd.png` shows the screen every second. In the GUI, **Tools → Connections → Start server only** does the same.

To debug, see [Debug with GDB](/how-to/debug-gdb).
