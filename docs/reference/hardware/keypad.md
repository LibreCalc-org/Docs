# Keypad

A 9-row × 6-column matrix. Rows are on GPIOA, columns on GPIOC, and every key is in the matrix, **On/Off**
included.

## Key numbers

A key's number is `row × 6 + column`. It is the key's bit in the 64-bit keyboard state, Epsilon's
`Ion::Keyboard::Key` value, LibreCalc's `Key` enum value, and the number the [emulator](/reference/librecalc/emulator-cli#key-arguments)
takes.

<Keypad :highlight="[8, 38]" />

Highlighted: **On/Off** (8), which can wake the chip, and **6** (38), which both bootloaders check at reset. The
mask of valid keys is `0x001F7DF7FFFFF17F`.

## Electrical

- **Rows** are open-drain outputs with no pull. To scan, drive one row low and release the others.
- **Columns** are inputs with internal pull-ups. A pressed key pulls its column low while its row is low.
- **Idle:** with every row low, any key press pulls a column low, which can raise an EXTI interrupt.
- **On/Off** is row 1 (PA0) × column 2. PA0 is also `WKUP1`, so On/Off can wake the chip from Standby, and from
  Stop through EXTI0. With the rows released, the column's strong pull-up drives PA0 high when the key is
  pressed: arm the wake-up on a **rising** edge with PA0's pull-down.

## Board revisions

PCB version **420** moved two columns ([which board you have](/reference/hardware/soc#pcb-version)):

| | Columns 1 and 2 | Read as |
|---|---|---|
| PCB ≥ 420 | PC9, PC11 | Digital inputs, like the other columns |
| PCB < 420 | PC2_C, PC3_C | **ADC3** channels 0 and 1. These pads are analog-only on the STM32H72x |

On older boards:

- Set `SYSCFG_PMCR.PC2SO` and `PC3SO` to disconnect the digital PC2/PC3 pads from `PC2_C`/`PC3_C`.
- Read both columns in one ADC3 sequence: 12-bit, `SQ1 = 0`, `SQ2 = 1`, shortest sample time.
- A key counts as pressed only if the column **follows its row**: below `0x400` with the row driven low, and at or
  above `0xC00` with the row driven high (push-pull).
- These columns cannot raise EXTI interrupts. ADC3's analog watchdogs (`AWD2CR`, `AWD3CR`, IRQ 127) can stand in,
  or the firmware polls.

How each firmware scans: [Epsilon](/epsilon/drivers#keypad), [LibreCalc](/reference/librecalc/drivers#keypad).
