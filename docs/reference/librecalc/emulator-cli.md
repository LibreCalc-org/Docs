# Emulator CLI

The [N120-Emulator](https://github.com/Dotmazy/N120-Emulator) runs LibreCalc's real firmware image. Its binary is
`target/dist/numworks-linux-<arch>` after `./linux/build.sh`. Below, `E` stands for that binary. Task-oriented
usage is in [Use the Emulator](/how-to/emulator).

Every mode takes the firmware as `INTERNAL EXTERNAL`: two raw images, or one `.dfu` (such as
`build/librecalc.dfu`) in place of `INTERNAL`.

## Modes

| Command | Does |
|---|---|
| `E FIRMWARE` | Opens the GUI. F12 saves a screenshot. **Tools → Connections → Start server only** serves USB/IP |
| `E --probe FIRMWARE [-] N` | Runs `N` instructions headless and prints PC, stop reason, instruction and LCD-write counts |
| `E --exercise FIRMWARE EXT OUTDIR KEY…` | Boots, presses each key in turn and saves the LCD as PNG after each one |
| `E --gdb-serve FIRMWARE EXT\|- ADDR:PORT` | GDB remote server. Hardware breakpoints and watchpoints work |
| `E --usbip-serve FIRMWARE EXT [PORT]` | Serves the calculator's USB device over USB/IP (default port 3240) |

`--exercise` needs an external image argument even with a `.dfu`; the DFU's contents replace it. A one-byte file
works: `printf '\377' > ext.bin`.

::: tip Always use `timeout`
A firmware hang, a large instruction count or a forgotten GDB server can keep the emulator running forever.
Wrap every run in `timeout 60`.
:::

## Key arguments

`--exercise` and `N120_USBIP_KEYS` take key numbers, the same `row × 6 + column` numbers as the
[keypad reference](/reference/hardware/keypad#key-numbers). Number 7 has no key, which makes it a convenient
pause. Common ones:

| Key | No. | Key | No. | Key | No. |
|---|---|---|---|---|---|
| Left | 0 | Up | 1 | Down | 2 |
| Right | 3 | OK | 4 | Back | 5 |
| Home | 6 | *(pause)* | 7 | On/Off | 8 |
| Shift | 12 | Alpha | 13 | EXE | 52 |

## Environment variables

### `--exercise`

| Variable | Effect |
|---|---|
| `N120_EXERCISE_KEYBOARD` | Keyboard wiring. Use `revised`, which LibreCalc's bootloader expects |
| `N120_EXERCISE_BOOT_INSTRUCTIONS` | Instruction budget for booting |
| `N120_EXERCISE_BOOT_LCD_WRITES` | Start pressing keys once the firmware reaches this many LCD writes |
| `N120_EXERCISE_OBSERVE_SECONDS` | Guest seconds to watch after the last key (default 12) |
| `N120_EXERCISE_PRESS_CYCLES`, `N120_EXERCISE_RELEASE_CYCLES` | How long each key is held and released |
| `N120_EXERCISE_WATCH` | Comma-separated addresses whose words are logged with each sample |

### `--usbip-serve`

| Variable | Effect |
|---|---|
| `N120_USBIP_KEYBOARD` | Keyboard wiring (`revised`) |
| `N120_USBIP_SPEED` | Speed multiplier. `1` is real time; unlimited speed reaches the power-off timeout within seconds |
| `N120_USBIP_KEYS` | Space-separated key numbers to press after boot |
| `N120_USBIP_SNAPSHOT` | PNG path, rewritten with the LCD every second |
| `N120_USBIP_TRACE` | Logs the USB/IP handshake and transfers |

### `--probe`

| Variable | Effect |
|---|---|
| `N120_PROBE_TRACE_STEPS` | Appends this many instruction-trace lines |

## Which ELF matches a PC

`make all` leaves an ELF with symbols for each part of the image. The firmware is packed in this order, so the
boundaries move with every build:

<MemoryMap title="Code addresses → ELF" :height="220" :regions="[
  { start: 0x08000000, size: 0x7FA00, label: 'build/librecalc-bootloader.elf', note: 'Bootloader in internal flash, and its code copied to DTCM (0x20000000)', kind: 'boot' },
  { start: 0x90000000, size: 0x12000, label: 'build/librecalc-kernel.elf', note: 'Kernel, from the slot header', kind: 'brand' },
  { size: 0x70000, label: 'build/graphite-ui.elf', note: 'Shared UI library, right after the kernel (16-byte aligned)', kind: 'data' },
  { size: 0x160000, label: 'build/&lt;app&gt;.elf', note: 'Built-in apps, 4 KiB-aligned: home first, units and settings last', kind: 'warn' },
]" />

To find an app's exact range, run `arm-none-eabi-nm build/<app>.elf | grep __app_flash`. To turn a PC into a
source line: `arm-none-eabi-addr2line -fe ELF PC`.

## Limitations

- **Unsupported instructions** stop the run with `unsupported instruction at PC: ENCODING`. That is an emulator gap,
  not a LibreCalc bug.
- Timing is modelled, not cycle-exact. DMA, caches, the MPU and some timer and LCD features are limited (see the
  emulator's README). If something fails only in the emulator, check it on hardware before changing LibreCalc.
