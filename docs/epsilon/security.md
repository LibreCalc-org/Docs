# Security & Exploits

How stock Epsilon keeps unofficial code from running privileged, and how each public exploit got around it.

## Protection layers

| Layer | Stops | Where |
|---|---|---|
| **Read-out protection** (RDP level 1) | Debug-port reads of internal flash. Also stops the ROM DFU writing internal flash; going back to level 0 mass-erases it | [Bootloader](/epsilon/bootloader#option-bytes), every boot |
| **Write protection** (WRP, all sectors) | Erasing or programming internal flash | Bootloader, every boot |
| **Boot address pinning** (`BOOT_ADD0/1` → bootloader) | Reaching the ROM DFU with the `BOOT0` pin | Bootloader, every boot |
| **Ed25519 signatures + rollback** | Booting unsigned or older images | [Image Authentication](/epsilon/authentication) |
| **MPU** | Userland touching hardware or kernel RAM; executing RAM | [Kernel → MPU](/epsilon/kernel#mpu) |
| **Option-byte lock** | Changing option bytes or flash later in the same boot | [Kernel](/epsilon/kernel#option-byte-lock), since 26.4.0 |
| **Bootloader reinstall** | Old or foreign bootloaders surviving an update | [Authentication](/epsilon/authentication#bootloader-reinstall) |
| **Clearance levels** | Unofficial code lighting the exam LED | [Overview](/epsilon/#clearance-levels) |

## Exploit timeline

| Exploit | Epsilon versions | Status |
|---|---|---|
| None needed | Below 16.3.0 | Shipped unlocked |
| [Wirehax](https://github.com/LibreCalc-org/Wirehax) | 20.4.0 – 26.3.0 | Deprecated |
| [Slothax-N0120](https://github.com/LibreCalc-org/Slothax-N0120/) | 16.3.0 – 26.4.0 (bootloader overwriter up to 26.3.0) | Current |
| [Librehax](https://github.com/LibreCalc-org/Librehax) | 26.4.0 – 26.4.1 | Current |
| — | 26.4.2 and above | No public exploit |

### Before 16.3.0: unlocked

Devices below Epsilon 16.3.0 shipped without RDP or strong option-byte protection. Custom bootloaders could be
written directly over DFU.

### Wirehax (20.4.0 – 26.3.0, deprecated)

```mermaid
flowchart TD
  A["Rescue DFU, 0483:a291"] --> B["Buffer overflow in the DFU handler<br/>→ ROP chain"]:::danger
  B --> C["Make SRAM executable through the MPU"]
  C --> D["Chainload an unsigned slot B image<br/>at 0x90400000"]
  D --> E["Overwrite the bootloader sectors"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

Superseded by Slothax-N0120 on 10 December 2026.

### Slothax-N0120 (16.3.0 – 26.4.0)

Based on [original research by Maxime](https://blog.mfriess.xyz/slothax/), and more reliable and safer than
Wirehax. It moves the signed slot A image to slot B while keeping its start address pointing at slot A, which lets
an unsigned image boot from slot A. The exploit works up to 26.4.0; its bootloader overwriter only up to 26.3.0,
because 26.4.0 [locks the option bytes](/epsilon/kernel#option-byte-lock).

### Librehax (26.4.0 – 26.4.1)

A userland app that ends with the calculator in the ST ROM DFU, with RDP lowered:

```mermaid
flowchart TD
  A["Privilege escalation<br/>USB DMA + cache hijack a timer interrupt"]:::danger --> B["Option bytes locked until reset,<br/>and reset re-runs the bootloader"]
  B --> C["Write SYSCFG_UR2<br/>one-shot override of BOOT_ADD0"]
  C --> D["Stage recovery in SRAM, reset<br/>boots before the bootloader, option bytes unlocked"]
  D --> E["BOOT_ADD0 → ROM DFU,<br/>RDP 1 → 0 (mass-erases internal flash)"]:::warn
  E --> F["ROM DFU: flash the LibreCalc bootloader"]:::ok
  classDef warn stroke:#eab308,stroke-width:2px
  classDef danger stroke:#f43f5e,stroke-width:2px
  classDef ok stroke:#10b981,stroke-width:2px
```

### 26.4.2 and later: no public exploit

26.4.2 closed the USB DMA path: MPU region 8 makes the OTG core's first 32 bytes read-only to userland, and SVC 60,
which writes them instead, always clears `GAHBCFG.DMAEN`. The full list is in
[Changes by Version](/epsilon/changes).

Found something? [Report a vulnerability](/how-to/report-vulnerability).
