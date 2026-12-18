# External Flash

The N0120 has **8 MiB** of quad-SPI NOR flash on OCTOSPI1. LibreCalc's driver names the part as an
**AT25SF641B**. In memory-mapped mode it reads at `0x90000000`–`0x907FFFFF`; erasing and programming go through
indirect commands.

How the 8 MiB are split into slots: [LibreCalc](/reference/librecalc/memory-map#external-flash),
[Epsilon](/epsilon/#memory).

## Sectors

The chip erases in three sizes. NumWorks numbers 136 sectors, and the [trampoline](/epsilon/trampolines)
`erase_sector` takes these numbers:

<MemoryMap :height="200" :regions="[
  { start: 0, size: 0x8000, label: 'Sectors 0–7', note: '4 KiB each, erase <code>0x20</code>', kind: 'brand' },
  { size: 0x8000, label: 'Sector 8', note: '32 KiB, erase <code>0x52</code>', kind: 'data' },
  { size: 0x7F0000, label: 'Sectors 9–135', note: '64 KiB each, erase <code>0xD8</code>', kind: 'default' },
]" />

Offsets are from `0x90000000`. DFU memory strings describe the same layout as `08*004Kg,01*032Kg,127*064Kg`.

## Wiring

The chip sits on OCTOSPI port 1 in quad mode; pins are in the [Pin Map](/reference/hardware/pinout#external-flash).
**PB11** switches the chip's power and must be high before it is used. Without it the chip still reads, through
leakage, but erase and program operations abort.

## Commands

| Purpose | Opcode | Notes |
|---|---|---|
| Memory-mapped read | `0xEB` | Quad I/O Fast Read: instruction on 1 line, address and data on 4, mode byte `0xA0`, 4 dummy cycles |
| Program | `0x33`, `0x32` | Quad page program (quad address / single-line address), pages up to 256 bytes. Issuing both works with either chip variant |
| Erase | `0x20`, `0x52`, `0xD8` | 4, 32 and 64 KiB; see [Sectors](#sectors) |
| Status | `0x05`, `0x35`, `0x31` | Read SR1 (BUSY = bit 0), read SR2, write SR2 (QE = bit 1) |
| Reset | `0x66`, `0x99` | |
| Power | `0xAB`, `0xB9` | Release from / enter deep power-down |

## Controller configuration

Known working values, from Epsilon 26.4.2:

| Setting | Value |
|---|---|
| Kernel clock | About 100 MHz, prescaler ÷1 |
| `DCR1` | `DEVSIZE = 22` (2<sup>23</sup> bytes), `CSHT = 5` (6 cycles), `CKMODE = 1`, `MTYP = 2` |

LibreCalc runs the controller from a different clock with a ÷2 prescaler; see
[LibreCalc drivers](/reference/librecalc/drivers#clocks).
