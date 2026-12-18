# Get Debug Output

The N0120 has **no serial console**: neither firmware enables a UART, and no UART pin is known to reach a pad.
These are the ways to get information out instead, quickest first.

| Way | Needs | Gives |
|---|---|---|
| [Crash screen](#crash-screen) | Nothing | Panic message or fault registers, and a backtrace |
| [Emulator](#emulator) | A computer | Traces, screenshots, GDB |
| [SWO trace](#swo-trace) | Probe with SWO capture | `printf`-style output at speed |
| [Semihosting](#semihosting) | Any SWD probe | Slow printing through the debugger |
| [USB serial](#usb-serial) | Firmware work | Not implemented yet |

## Crash screen

When LibreCalc panics or takes a HardFault, the LED turns magenta and the screen shows:

- the panic message and location, or the exception frame with `CFSR`, `HFSR`, `MMFAR` and `BFAR`,
- MSP, PSP and LR,
- up to 12 code addresses found on the stack.

Feed the addresses to `addr2line`; see [Debug with GDB](/how-to/debug-gdb#pick-the-right-elf).

## Emulator

The [emulator](/how-to/emulator) runs the real image. `--probe` with `N120_PROBE_TRACE_STEPS` prints an
instruction trace, and `--gdb-serve` gives a full debugger. This is usually the quickest way to see what the
firmware is doing.

## SWO trace

**PB3** (`TRACESWO`) is brought out as `JTDO` on the [debug pads](/reference/hardware/pinout#debug-pads). The ITM
can send output over it.

1. Use a probe that captures SWO, such as an ST-Link (STM32CubeProgrammer's SWV viewer) or a J-Link. OpenOCD's
   Raspberry Pi drivers cannot.
2. Turn on the trace clocks: set `DBGMCU_CR` (`0x5C001004`) bits 20 (`TRACECLKEN`), 21 (`D1DBGCKEN`) and 22
   (`D3DBGCKEN`).
3. Set the SWO baud rate for the current CPU clock ([LibreCalc clocks](/reference/librecalc/drivers#clocks)).

LibreCalc does not write to the ITM yet. Stock Epsilon switches PB3 to analog at start-up.

## Semihosting

With a probe attached, ARM semihosting (`BKPT 0xAB`) prints through the debugger: run `arm semihosting enable` in
OpenOCD. Every call halts the core, so it is slow, and without a debugger the `BKPT` faults.

## USB serial

The USB port could enumerate as a CDC-ACM serial port (`usbd-serial` on top of LibreCalc's `usb-device` stack).
Neither firmware ships one today.
