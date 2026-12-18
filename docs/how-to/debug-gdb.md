# Debug with GDB

Step through LibreCalc with `arm-none-eabi-gdb`, in the emulator or on hardware. The same commands work for both;
only the server differs.

## Start a server

**Emulator** (no hardware needed; `$E` is the emulator binary from [Use the Emulator](/how-to/emulator#build-it)):

```sh
timeout 600 $E --gdb-serve build/librecalc.dfu - 127.0.0.1:3333 &
```

**Calculator:** wire a probe and start OpenOCD; see [Wire an SWD Probe](/how-to/swd-probe). OpenOCD listens on
port 3333 too.

## Connect

Load the ELF for the code you want to debug:

```sh
arm-none-eabi-gdb build/librecalc-kernel.elf -ex 'target extended-remote 127.0.0.1:3333'
```

```
(gdb) monitor reset halt      # OpenOCD only
(gdb) hbreak main
(gdb) continue
```

Use hardware breakpoints (`hbreak`): all code runs from flash, where GDB cannot insert software breakpoints.
Watchpoints work in both.

## Pick the right ELF

The bootloader, kernel, UI library and each built-in app have their own ELF in `build/`. Which one covers an
address is in [Which ELF matches a PC](/reference/librecalc/emulator-cli#which-elf-matches-a-pc). For a crash
address:

```sh
arm-none-eabi-addr2line -fe build/home.elf 0x9012345a
```

LibreCalc's crash screen lists the addresses to feed it; see [Get Debug Output](/how-to/debug-output#crash-screen).
