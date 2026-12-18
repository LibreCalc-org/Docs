# Architecture

LibreCalc is three programs, each at its own Cortex-M7 privilege level.

```mermaid
flowchart TD
  BL["Bootloader<br/>internal flash, run from DTCM · privileged<br/>hardware start, boot menu, DFU"] --> K["Kernel<br/>start of slot A · privileged<br/>hardware, MPU, processes, storage, USB"]
  U["Userland apps · unprivileged<br/>built-in apps + one external app<br/>each sees only its own 4 KiB pages"] -- "svc 0" --> K
  U -- calls --> G["Graphite UI library<br/>runs in the caller's context"]
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

| Mode | Privilege | Runs |
|---|---|---|
| Handler | Privileged | Interrupts, faults, syscalls |
| Thread, privileged | Privileged | Bootloader, kernel |
| Thread, unprivileged | Unprivileged | Apps |

## Bootloader

The bootloader is the only code in internal flash. It never verifies signatures: it boots whatever looks like a
firmware. What happens after a reset:

```mermaid
flowchart TD
  A["Reset: vector table → DTCM, read keypad"] --> B{"6 held?"}
  B -- yes --> R["ROM DFU · 0483:df11<br/>internal flash only, red LED"]:::warn
  B -- no --> C["Clocks 270 MHz, display, backlight"]
  C --> D["Claim boot address<br/>BOOT_ADD0 → LibreCalc, BOOT_ADD1 → ROM DFU"]
  D --> E{"Epsilon in<br/>exam mode?"}
  E -- yes --> X["Boot that slot"]:::danger
  E -- no --> M["Boot menu<br/>slot A · slot B · DFU · Power off · Info"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

The details behind each step: [USB & DFU](/reference/librecalc/usb-dfu#ways-into-dfu) for the DFU modes,
[Memory Map](/reference/librecalc/memory-map#slot-headers) for how slots are recognized and checked, and
[Epsilon Compatibility](/reference/librecalc/epsilon-compatibility) for what changes when the slot holds Epsilon.

## Kernel

- **Processes:** up to eight, each with a 32 KiB stack. Home is the boot app. An app can `launch` another and
  `pause` back to its parent, which keeps its state.
- **Memory:** RAM is handed out in 4 KiB pages. On every switch the kernel maps only the running app's pages in
  the MPU, so apps cannot touch each other or the hardware.
- **Syscalls:** `svc 0` with the number in `r12`. Arguments are checked against the caller's pages before use.
- **Storage:** a key-value store in the last 256 KiB of slot A, shared by every app and kept across updates.
- **Power:** sleep, power-off and the status LED, driven from the keyboard wait so that an app reading keys can
  always be put to sleep.

## Userland

Built-in apps are linked at fixed addresses after the kernel and the Graphite UI library. They call the kernel
only through the syscall ABI and never touch hardware registers.

**External apps** (`.nwa`) are NumWorks apps. They are linked at install time with LibreCalc's EADK runtime,
which turns the EADK API into syscalls; see [How External Apps Run](/reference/librecalc/external-apps).

Where all of this sits in flash and RAM: [Memory Map](/reference/librecalc/memory-map).
