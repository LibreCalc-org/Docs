# Syscalls

LibreCalc's kernel ABI, version `2.2.0`, defined in `kernel/abi/src/syscalls.rs`. Built-in apps call it through
the `librecalc-abi` crate. External apps never call it directly: the [EADK runtime](/reference/librecalc/eadk-api)
does.

## Calling convention

<ByteLayout title="svc 0" :offsets="false" :fields="[
  { name: 'r12', size: 4, value: 'syscall number', kind: 'boot' },
  { name: 'r0', size: 4, value: 'argument 0 → status', kind: 'brand' },
  { name: 'r1', size: 4, value: 'argument 1 → result low', kind: 'brand' },
  { name: 'r2', size: 4, value: 'argument 2 → result high', kind: 'brand' },
  { name: 'r3', size: 4, value: 'argument 3', kind: 'brand' },
]" />

- **Arguments** take one register each, except slices (address, length), `u64` (low, high) and `Rect`
  (`x | y << 16`, `width | height << 16`), which take two. The kernel checks that every slice lies in memory
  the caller owns, and that mutable slices are writable.
- **Results** come back as a 64-bit value in `r1:r2` when `r0` is 0. Strings and byte slices returned "in place"
  point into flash and stay valid until the next store write.
- **Errors** are a negative `r0`. An unknown number returns `ENOSYS`.

## System

| No. | Call | Returns |
|---|---|---|
| `0x00` | `os_version(buf)` | LibreCalc's version string |
| `0x01` | `abi_version(buf)` | `"2.2.0"` |
| `0x02` | `reset()` | — |
| `0x03` | `power_off()` | — |

## Processes and memory

| No. | Call | Notes |
|---|---|---|
| `0x10` | `exit(code)` | Ends the caller |
| `0x11` | `launch(app)` | `app` is a header address from `apps` |
| `0x12` | `apps(headers)` | Fills built-in app header addresses; returns the count |
| `0x13` | `pid()` | |
| `0x14` | `pause()` | Returns to the app that launched the caller, keeping its state |
| `0x1A` | `alloc(size)` | Address of new pages, mapped into the caller |
| `0x1B` | `free(address)` | `address` must come from `alloc` |

Up to 8 processes exist at once, each with a 32 KiB stack.

## External apps

Only the boot app (Home) may install, delete or erase. Others get `EACCES`. The
[LCAP protocol](/reference/librecalc/lcap-protocol) drives these calls from a computer.

| No. | Call | Notes |
|---|---|---|
| `0x15` | `external_apps(headers)` | Header addresses of installed apps; returns the count |
| `0x16` | `external_app_space(region)` | Largest gap: 0 = slot A, 1 = slot B |
| `0x17` | `slot_b_firmware(buf)` | `"Epsilon 26.4.2"` etc., or empty. Home warns before erasing it |
| `0x18` | `external_app_install(region, header)` | Picks the first gap that fits, queues its erase, returns the address |
| `0x19` | `external_app_write(data)` | Programs and verifies the next part |
| `0x1C` | `external_app_finish()` | Writes the header last, so the app appears |
| `0x1D` | `external_app_delete(address)` | Queues the erase of an app that is not running |
| `0x1E` | `external_app_erase()` | Erases one queued 64 KiB sector; returns how many are left |

## Display

| No. | Call | Notes |
|---|---|---|
| `0x20` | `display_push_rect(rect, pixels)` | RGB565, `width × height` pixels |
| `0x21` | `display_fill_rect(rect, color)` | |
| `0x22` | `display_wait_for_vblank()` | `ETIMEDOUT` after 50 ms |
| `0x23` | `display_pull_rect(rect, pixels)` | |

## Input, time and power

| No. | Call | Notes |
|---|---|---|
| `0x31` | `wait_event(keys, timeout_us)` | Waits until the key state differs from `keys` or the timeout passes; returns the new state ([key bits](/reference/hardware/keypad)) |
| `0x40` | `uptime()` | Microseconds since boot (`u64`) |
| `0x41` | `sleep_us(us)` | |
| `0x50` | `led_set(color)` | RGB565 |
| `0x60` | `battery()` | Percentage in bits 0–7, charging in bit 8 |
| `0x61` | `battery_millivolts()` | |
| `0x63` | `get_time()` | `hours << 16 \| minutes << 8 \| seconds` |
| `0x64` | `set_time(h, m, s)` | Also saved to storage |

## USB, storage and clipboard

| No. | Call | Notes |
|---|---|---|
| `0x70` | `usb_read(buf)` | Bulk data from the host, in blocks of up to 2048 bytes. `EPIPE` when disconnected |
| `0x71` | `usb_write(buf)` | |
| `0x80` | `store_get(key)` | The value, in place in flash. `ENOENT` if missing |
| `0x81` | `store_set(key, value)` | Keys 1–64 bytes, values up to 32 KiB. `ENOSPC` when full |
| `0x82` | `store_del(key)` | |
| `0x83` | `store_keys(prefix, index)` | The `index`th key starting with `prefix`, in place |
| `0x90` | `clipboard_read(buf)` | Copies the text; returns its full length |
| `0x91` | `clipboard_write(data)` | Up to 1024 bytes, else `EMSGSIZE`. Lost on restart |

Every app sees every key in the store.

## Error codes

| Code | Name | | Code | Name | | Code | Name |
|---|---|---|---|---|---|---|---|
| −1 | `ENOSYS` | | −10 | `EAGAIN` | | −19 | `ENOTDIR` |
| −2 | `EINVAL` | | −11 | `ETIMEDOUT` | | −20 | `EISDIR` |
| −3 | `EFAULT` | | −12 | `EBUSY` | | −21 | `ENOTEMPTY` |
| −4 | `EACCES` | | −13 | `EIO` | | −22 | `EROFS` |
| −5 | `ENOENT` | | −14 | `EINTR` | | −23 | `EOVERFLOW` |
| −6 | `EEXIST` | | −15 | `ENOTSUP` | | −24 | `EABI` |
| −7 | `ENOMEM` | | −16 | `EMSGSIZE` | | −25 | `ELIMIT` |
| −8 | `ENOSPC` | | −17 | `EPIPE` | | | |
| −9 | `EBADF` | | −18 | `ESTALE` | | | |
