# Wire an SWD Probe

Use a Raspberry Pi as a Serial Wire Debug probe with OpenOCD, to halt the core, read memory, set hardware
breakpoints and program flash on a real calculator.

::: warning Soldering required
The debug pads are on the main board. Check every wire's polarity before powering anything, and never connect a
second power source to the 3.3 V rail.
:::

## What you can reach

| Running | SWD |
|---|---|
| LibreCalc | Always available: LibreCalc never reconfigures the debug pins |
| Stock Epsilon | The kernel switches the debug pins to analog at start-up. Connect **under reset** (NRST wired) |
| Any, with RDP level 1 | Connects, but internal flash cannot be read through the debug port |

The boot menu's **Info** screen shows the current RDP level. Lowering RDP to level 0 mass-erases internal flash.

## Wire it

Pads: [Pin Map → Debug pads](/reference/hardware/pinout#debug-pads). Both boards use 3.3 V logic, so no level
shifter is needed. Keep the wires a few centimetres long: long wires are the most common cause of failed
connections. Power the calculator from its battery or USB.

| N0120 pad | Raspberry Pi | BCM GPIO | Header pin |
|---|---|---|---|
| JTCK (SWCLK) | SWCLK | GPIO 11 | 23 |
| JIO (SWDIO) | SWDIO | GPIO 8 | 24 |
| GND | GND | — | 20 |
| NRST (optional) | SRST | GPIO 24 | 18 |

## Configure OpenOCD

Create `n0120.cfg`:

```tcl
source [find interface/raspberrypi-native.cfg]   ;# Pi 5: interface/raspberrypi5-gpiod.cfg
transport select swd
adapter speed 1000
source [find target/stm32h7x.cfg]
gdb_breakpoint_override hard
```

To connect under reset (stock Epsilon), wire NRST and add after the interface line:

```tcl
adapter gpio srst 24
reset_config srst_only srst_nogate connect_assert_srst
```

Start it with `openocd -f n0120.cfg`, then run `reset halt` in its console (`telnet localhost 4444`).

## Common tasks

Halt the core first.

```tcl
dump_image axi_sram.bin 0x24000000 0x50000
dump_image ext_flash.bin 0x90000000 0x800000      ;# needs OCTOSPI in memory-mapped mode
dump_image metadata.bin 0x0807FA00 0x200          ;# fails while RDP is level 1
mdw 0x5C001000                                    ;# DBGMCU_IDCODE
```

- **External flash** reads only once the bootloader has set up memory-mapped mode, so halt after it ran.
- **Internal flash** can be programmed by OpenOCD's `stm32h7x` driver once RDP is 0 and write protection is off.
  [DFU](/how-to/flash-firmware) is easier and needs no probe.
- **Low-power modes** can drop the connection. Keep the debug clocks running in Sleep, Stop and Standby with
  `mww 0x5C001004 0x7`.

Next: [Debug with GDB](/how-to/debug-gdb).
