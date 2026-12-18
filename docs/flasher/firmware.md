---
title: Firmware Flasher
aside: false
outline: false
---

<script setup>
import Firmware from '../.vitepress/flasher/Firmware.vue'
</script>

# Firmware Flasher

Flash the LibreCalc bootloader and OS, and an optional second firmware in slot B. To get your calculator
to the first step, follow [Install LibreCalc](/tutorials/install-librecalc).

::: warning Read before flashing
Flashing a custom bootloader modifies your calculator, may void its warranty, and can **leave it BRICKED** if you follow the steps wrongly, or flash bad/invalid firmware to the boot sector. Join our [Discord server](https://discord.gg/D8dKsYvVSR) if you need help.
:::

<ClientOnly>
  <Firmware />
</ClientOnly>

Calculator not in the connect dialog? See [Fix USB Connection Problems](/how-to/usb-troubleshooting).

For generic DFU reads, writes and device controls, use the [Advanced Flasher](/flasher/advanced).
