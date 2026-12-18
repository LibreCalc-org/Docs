# Install LibreCalc

::: warning Read before flashing
Flashing a custom bootloader modifies your calculator, may void its warranty, and can **leave it bricked** if a
step goes wrong. Only go on if you are comfortable with firmware flashing and recovery. Ask on
[Discord](https://discord.gg/D8dKsYvVSR) whenever you are unsure.
:::

## 1. Check your Epsilon version

On the calculator, open **Settings → About**. Note the version, for example `26.3.0`.

## 2. Unlock the calculator

The stock bootloader only runs software signed by NumWorks, so an exploit has to open it up first. Which one
depends on your version:

| Your version | Unlock with |
|---|---|
| Below `16.3.0` | Nothing: already unlocked. Ask on [Discord](https://discord.gg/D8dKsYvVSR) for the direct DFU steps |
| `16.3.0` – `26.3.0` | [Slothax-N0120](https://slothax.andrei1010.dev/) |
| `26.4.0` – `26.4.1` | [Librehax](https://librehax.andrei1010.dev/) |
| `26.4.2` and above | No public exploit yet |

The exploit site walks you through unlocking. After you have installed the LibreCalc bootloader and OS, check out the
next steps below.

How these exploits work: [Epsilon Security & Exploits](/epsilon/security).

## Next steps

- Keep Epsilon too: flash it to slot B with **Flash slot B** in the [Firmware Flasher](/flasher/firmware), then
  boot it from the menu.
- Install apps: [Manage NWA Apps](/how-to/manage-apps), or write one in
  [Your First NWA App](/tutorials/first-nwa-app).
- Something went wrong? [Recover a Calculator](/how-to/recover).
- Restore NumWorks' bootloader and OS: [Return to Stock Epsilon](/tutorials/return-to-stock).
