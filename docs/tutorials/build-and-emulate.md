# Build & Emulate LibreCalc

In this tutorial you build LibreCalc from source, run it in the N120 emulator, change something, and see your
change on screen. No calculator is needed. These steps are for Linux.

## 1. Install the tools

- **rustup**. The repository's `rust-toolchain.toml` makes it install the right Rust version and target on the
  first build.
- **GNU Make**, **Python 3** and the **GNU Arm Embedded Toolchain** (`arm-none-eabi-gcc`).
- For the emulator: a recent stable Rust (edition 2024) and the X11/Wayland development libraries.

## 2. Build LibreCalc

```sh
git clone https://github.com/LibreCalc-org/OS LibreCalc
cd LibreCalc
make all
```

The first build takes a while. When it finishes, `build/` holds:

| File | What |
|---|---|
| `librecalc.dfu` | Bootloader, trampoline table and firmware: the whole calculator |
| `librecalc-bootloader.dfu`, `librecalc-firmware.dfu` | The same, split by flash ([which goes where](/how-to/flash-firmware#which-file-goes-where)) |
| `*.elf` | Each part with symbols, for debugging |

## 3. Boot it in the emulator

Build the emulator next to the repository:

```sh
git clone https://github.com/Dotmazy/N120-Emulator ../N120-Emulator
(cd ../N120-Emulator && ./linux/build.sh)
E=$(realpath ../N120-Emulator/target/dist/numworks-linux-$(uname -m))
```

Open your image:

```sh
$E build/librecalc.dfu
```

The emulator shows LibreCalc's boot menu. Use the arrow keys and Enter to choose **Boot slot A**: LibreCalc starts
on Home. Close the window when you are done.

## 4. Change something

Open `bootloader/src/main.rs` and find the menu items:

```rust
let items = ["Boot slot A", "Boot slot B", "DFU", "Power off", "Info"];
```

Change `"Info"` to `"About"`, then rebuild and take a screenshot without opening a window:

```sh
make all
printf '\377' > /tmp/ext.bin
N120_EXERCISE_KEYBOARD=revised N120_EXERCISE_BOOT_LCD_WRITES=1 \
N120_EXERCISE_BOOT_INSTRUCTIONS=2000000000 N120_EXERCISE_OBSERVE_SECONDS=1 \
  timeout 60 $E --exercise build/librecalc.dfu /tmp/ext.bin /tmp/shots 7
```

Open `/tmp/shots/99-after-idle.png`: the last menu item now reads **About**.

Undo the change with `git checkout bootloader/src/main.rs`, and run the unit tests with `make test`.

## Next steps

- Everything the emulator can do: [Use the Emulator](/how-to/emulator) and the [CLI reference](/reference/librecalc/emulator-cli).
- Step through code: [Debug with GDB](/how-to/debug-gdb).
- How the pieces fit together: [Architecture](/reference/librecalc/architecture).
- Put your build on a real calculator: [Flash Firmware](/how-to/flash-firmware).
