# Epsilon Compatibility

LibreCalc replaces NumWorks' bootloader, but it can still boot stock Epsilon from a slot, and it runs Epsilon's
external apps. Both work by giving Epsilon code the things it expects to find, at the addresses it expects to find
them. This page lists those things and explains why each one is needed. How Epsilon itself works is in
[Epsilon](/epsilon/).

## Booting Epsilon

Epsilon's kernel was written for NumWorks' bootloader. Before and after LibreCalc's bootloader jumps into an
Epsilon slot, it has to look like that bootloader:

| Epsilon expects | LibreCalc provides | Without it |
|---|---|---|
| A stock bootloader header at `0x08000244` | Magic `0xDEC0B007`, version `0x7FFFFFFF`, magic again, in unused vector-table slots | Epsilon 26.4+ treats the bootloader as outdated, **reinstalls its own** and sets RDP level 1 ([details](/epsilon/authentication#bootloader-reinstall)) |
| 13 bootloader services at `0x0807FC00` | Its own [trampoline table](/epsilon/trampolines): `suspend`, external-flash erase/write, libc helpers | Epsilon calls into garbage |
| Keypad pin tables in the bootloader | Row pins at `0x0800AC60`, column pins (both board revisions) at `0x0800B356` | Keypad scanning breaks |
| The PCB version in the factory metadata | Re-detected from the straps and rewritten if blank | Wrong keypad columns |
| The hardware as the stock bootloader leaves it | 540 MHz clock, battery ADC, USB core reset and set up for device mode | USB and battery misbehave |

The version `0x7FFFFFFF` is deliberate: Epsilon replaces any bootloader older than its own, so LibreCalc claims to
be newer than every release.

The bootloader's write-memory trampoline only writes **external** flash, so Epsilon cannot use it to overwrite
the bootloader.

### Exam mode

If either slot holds Epsilon in **exam mode**, the bootloader boots it straight away, before the menu appears.
Exam mode is meant to be impossible to leave without a reset, and the exam LED must not be faked
([Academic Integrity](/about/academic-integrity)). The bootloader reads the exam state from the last
non-erased halfword of Epsilon's persisting area at the end of the slot.

### What the slot needs

The boot menu only recognizes Epsilon images with header level 2, which is what 26.4.2 kernels carry
([slot headers](/reference/librecalc/memory-map#slot-headers)). An image must also be linked for the slot it is
flashed into. Epsilon releases contain an image for each slot; the [Firmware Flasher](/flasher/firmware) writes
the slot B part of a release to slot B.

## Running Epsilon apps

| Epsilon apps expect | LibreCalc provides |
|---|---|
| The EADK API, linked by `nwlink` | Its own [EADK runtime](/reference/librecalc/eadk-api), linked by `lcnwa.py` |
| The app header and sections Epsilon uses | The same [format](/reference/librecalc/nwa-format) |
| Epsilon's memory layout, for the storage helper | An [imitation](/reference/librecalc/nwa-format#storage-helper-layout) built before each app starts |
| Epsilon's event numbers | The same numbers, including modifier pages |

## Looking like a NumWorks to computers

LibreCalc keeps NumWorks' USB ID, `0483:a291`, and only renames the product to "LibreCalc Calculator"
([USB & DFU](/reference/librecalc/usb-dfu)).
Udev rules, WinUSB driver installs and browser permissions made for NumWorks calculators therefore work unchanged.
