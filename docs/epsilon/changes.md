# Changes by Version

Security-relevant changes to the stock bootloader and kernel, newest first.

## 26.4.2

Found by matching every 26.4.0 routine against 26.4.2 with PC-relative fields masked, and diffing the rest: 167
bootloader and 174 kernel routines only moved.

| Area | Change |
|---|---|
| Rollback counter | The unary bitmap across OTP words becomes one [bank](/epsilon/authentication#rollback-counter) per level: word 0 of banks 1–15 holds `0xFFFFFFFF >> level` |
| `authorize_image` | Header levels above 2 refused. New rollback trailer (`0x0ffbea75` at +0x264/+0x2A0) supplies the level. The reset entry must point into the signed body ([checks](/epsilon/authentication#checks)) |
| Bootloader header | Version 3. Kernels [reinstall](/epsilon/authentication#bootloader-reinstall) any bootloader reporting 2 or lower, carrying the rollback level into the new format |
| USB | MPU region 8 makes the first 32 OTG bytes read-only to userland; regions 9–15 explicitly disabled. New SVC 60 `usb_write_register` always clears `GAHBCFG.DMAEN`. SVC bound raised to 60 |
| Smaller | `dsb`/`isb` fence the kernel's FLASH-key probes. `Endpoint0::flushTxFifo` sets `TXFFLSH` on the value it just wrote |

Effect: closes Librehax's USB DMA path.

## 26.4.0

| Area | Change |
|---|---|
| Bootloader | New bootloader, deployed through the kernel's reinstall |
| Option bytes | The kernel [hardware-locks](/epsilon/kernel#option-byte-lock) flash and option bytes until reset |

Effect: ends Wirehax and the Slothax-N0120 bootloader overwriter.

## 16.3.0

RDP and option-byte protection enforced. Earlier devices are unlocked.
