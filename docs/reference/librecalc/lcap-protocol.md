# LCAP & LCPY Protocols

Two request/reply protocols run over the calculator's USB bulk endpoint (`0483:a291`):

- **LCAP** lets Home install, list and delete [external apps](/reference/librecalc/nwa-format).
  `tools/lcnwa.py` and the [NWA Apps flasher](/flasher/apps) use it.
- **LCPY** lets the Python app transfer and run scripts. `tools/lcpy.py` and the [Python flasher](/flasher/python)
  use it.

Both use the same framing (`apps/python/src/transfer.rs`) and differ only in the magic.

## Framing

<ByteLayout title="Request" :fields="[
  { name: 'magic', size: 4, value: '<code>LCAP</code> / <code>LCPY</code>', kind: 'boot' },
  { name: 'cmd', size: 1, kind: 'brand' },
  { name: 'name len', size: 1 },
  { name: 'data length', size: 4, value: 'LE' },
  { name: 'name', size: 0 },
  { name: 'data', size: 0 },
]" />

<ByteLayout title="Reply" :fields="[
  { name: 'magic', size: 4, kind: 'boot' },
  { name: 'status', size: 1, kind: 'brand' },
  { name: 'payload length', size: 4, value: 'LE' },
  { name: 'payload', size: 0 },
]" />

The calculator only answers while the right screen is open: **Home** for LCAP, and the Python app's script list
or shell for LCPY.

## LCAP commands

| Cmd | Request | Reply |
|---|---|---|
| `L` | — | One `address size name` line per app, address in hex |
| `I` | Name. Data: the 32-byte header, then a slot byte (0 any, 1 A, 2 B) | The install address, once the user picked a region and it is erased |
| `W` | The next part of the app from byte 32, at most 4 KiB | — |
| `F` | — | — (the app appears) |
| `D` | The app's address (4 bytes, LE) | — once the user confirmed and the app is erased |

An install, step by step:

```mermaid
sequenceDiagram
  participant C as lcnwa.py
  participant H as Home
  C->>H: I (name, header, slot)
  H->>H: User picks a region
  alt no room
    H-->>C: status 4
  else
    H->>H: Erase the first fitting gap, 64 KiB at a time
    H-->>C: status 0, install address
    C->>C: Link or relocate to that address
    loop each 4 KiB part
      C->>H: W (part)
      H-->>C: programmed and verified
    end
    C->>H: F
    H-->>C: header written, app appears
  end
```

A delete erases every sector of the app. It fails with status 7 while the app is running or paused.

| Status | Meaning |
|---|---|
| 0 | OK |
| 1 | Bad request |
| 2 | No such app |
| 3 | Cancelled on the calculator |
| 4 | Not enough space |
| 5 | Request too large |
| 6 | The calculator could not install it (the payload says why) |
| 7 | The app is open |

## LCPY commands

| Cmd | Name | Data | Reply payload |
|---|---|---|---|
| `L` | — | — | Script names, one per line |
| `P` | Script | UTF-8 source | — (saves it) |
| `G` | Script | — | The source |
| `D` | Script | — | — (deletes it) |
| `R` | Script | — | — (runs it) |

| Status | Meaning |
|---|---|
| 0 | OK |
| 1 | Bad request (the payload may say why) |
| 2 | Invalid script name |
| 3 | No such script |
| 4 | Storage is full |
| 5 | Script is too large |
