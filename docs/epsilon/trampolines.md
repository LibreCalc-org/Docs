# Trampolines

A table of 13 function pointers at `0x0807FC00`, in the bootloader's internal flash. The Epsilon kernel calls these
services by address instead of carrying its own copies. Each pointer is a Thumb address (low bit set) into the
bootloader.

| # | Entry | Function | Does |
|---|---|---|---|
| 0 | `0x0807FC00` | `suspend` | Low-power entry and exit; see [Power](/epsilon/drivers#power) |
| 1 | `0x0807FC04` | `external_flash_erase_sector` | Erases one [numbered sector](/reference/hardware/external-flash#sectors) |
| 2 | `0x0807FC08` | `external_flash_write_memory` | Programs external flash |
| 3 | `0x0807FC0C` | `memcmp` | |
| 4 | `0x0807FC10` | `memcpy` | |
| 5 | `0x0807FC14` | `memmove` | |
| 6 | `0x0807FC18` | `memset` | |
| 7 | `0x0807FC1C` | `strchr` | |
| 8 | `0x0807FC20` | `strcmp` | |
| 9 | `0x0807FC24` | `strlcat` | |
| 10 | `0x0807FC28` | `strlcpy` | |
| 11 | `0x0807FC2C` | `strlen` | |
| 12 | `0x0807FC30` | `strncmp` | |

`suspend` has to live in internal flash: it puts the external flash, where the kernel runs from, into deep
power-down.

Any replacement bootloader that wants to boot Epsilon has to provide this table, with the same calling
conventions. LibreCalc's does; its write function only writes external flash. See
[Epsilon Compatibility](/reference/librecalc/epsilon-compatibility).
