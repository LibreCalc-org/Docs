# Browser & LCNT

LibreCalc's Browser communicates with a remote Chromium instance using the Chrome DevTools Protocol
(CDP) over WebSocket. The calculator receives compressed screenshots and translates its keys and
cursor into CDP input events.

The physical display is 320 × 240 (with a 24-pixel status bar and 320 × 216 browser viewport).
The renderer and networking run outside the calculator, which decodes images into RGB565 strips
and composites its cursor before writing to the LCD.

The [setup guide](/how-to/browse-web) covers the laptop USB bridge, ESP32-S3 adapter, server settings
and browser controls.

## Architecture

```mermaid
flowchart LR
  C["Calculator Browser"] -->|USB LCNT| L["Laptop bridge"]
  C -->|USB LCNT| E["ESP32-S3 adapter"]
  L -->|Local CDP| A["Installed Chromium"]
  L -->|TCP/TLS| R["Remote Chromium server"]
  E -->|Wi-Fi TCP/TLS| R
```

The adapter translates LCNT commands into network operations. It manages DNS, TCP and
certificate-validated TLS. A laptop can also intercept connections to `127.0.0.1:9222` to start a
local Chromium instance with a temporary profile and forward its DevTools socket.

The source is in [apps/browser](https://github.com/LibreCalc-org/OS/tree/main/apps/browser),
[tools/lcnet.py](https://github.com/LibreCalc-org/OS/blob/main/tools/lcnet.py) and
[tools/esp32-net](https://github.com/LibreCalc-org/OS/tree/main/tools/esp32-net).

## LCNT framing

LCNT is a calculator-initiated request/reply protocol over the vendor USB bulk interface
(`0483:a291`). The calculator sends one request at a time. Each request and reply carries at most
4096 data bytes. Multi-byte integers are little-endian.

<ByteLayout title="Request" :fields="[
  { name: 'magic', size: 4, value: '<code>LCNT</code>', kind: 'boot' },
  { name: 'cmd', size: 1, kind: 'brand' },
  { name: 'handle', size: 1 },
  { name: 'length', size: 4, value: 'LE' },
  { name: 'data', size: 0 },
]" />

<ByteLayout title="Reply" :fields="[
  { name: 'magic', size: 4, value: '<code>LCNT</code>', kind: 'boot' },
  { name: 'status', size: 1, kind: 'brand' },
  { name: 'length', size: 4, value: 'LE' },
  { name: 'payload', size: 0 },
  { name: 'CRC-32', size: 4, value: 'LE' },
]" />

The reply's CRC-32 is calculated over status, length and payload, using the same algorithm as zlib.
The calculator can request the last reply again with command `0x05` if its checksum fails. The
adapter releases all sockets when the calculator's USB connection resets or the app owning the bulk
channel changes.

### Commands

A handle is zero when unused. Up to eight sockets may be open at once.

| Command | Request data | Reply payload |
|---|---|---|
| `0x01` info | — | Version (1), network state (0 idle, 1 connecting, 2 connected), IPv4 (4 bytes), signed RSSI byte, network name |
| `0x02` scan | — | Per network: signed RSSI, secured (0/1), name length, name |
| `0x03` join | Name, NUL separator, password | — |
| `0x04` leave | — | — |
| `0x05` resend | — | The previous reply, including its checksum |
| `0x10` resolve | Hostname | IPv4 (4 bytes) |
| `0x11` open | Kind (0 TCP, 1 TLS), port (2 bytes), hostname | Socket handle |
| `0x12` send | Bytes; socket handle in header | — |
| `0x13` receive | Maximum bytes wanted (2 bytes); handle in header | Available bytes, possibly empty |
| `0x14` close | Handle in header | — |

The ESP32 remembers the last Wi-Fi network. The laptop bridge advertises a virtual network named
**Laptop** and uses the computer's connection. The USB transport is shared with
[LCAP and LCPY](/reference/librecalc/lcap-protocol), so the same interface cannot be used
simultaneously by the app flasher or Python transfer tools and the browser bridge.

| Status | Meaning |
|---|---|
| 0 | OK |
| 1 | Bad request |
| 2 | Network not connected |
| 3 | Host not found |
| 4 | Failed (refused, timed out, TLS error, etc.) |
| 5 | Invalid handle or no free handle |
| 6 | Socket closed and no remaining bytes |
| 7 | Request too large |

## lcnet.py

Run the bridge from the OS checkout. The requirements are Python 3, PyUSB and libusb for physical
USB, and an installed Chromium executable. See [Browse the Web](/how-to/browse-web#option-a-connect-a-laptop-over-usb).

| Option | Meaning |
|---|---|
| `--chromium PATH` | Installed Chromium or Google Chrome executable |
| `--verbose` | Additional log output |
| `--emulator` | Use the emulator's USB/IP server |
| `--host HOST` | Emulator USB/IP address (default 127.0.0.1) |
| `--port PORT` | Emulator USB/IP port (default 3240) |

Start the emulator in [USB/IP mode](/reference/librecalc/emulator-cli#usbip-serve), then run:

```sh
python tools/lcnet.py --emulator --host 127.0.0.1 --port 3240
```

On the calculator, use the usual server endpoint `ws://127.0.0.1:9222/` for local Chromium.

## Enhanced gateway and frame protocol (preview)

::: info Availability
This section describes the implementation in [OS PR #17](https://github.com/LibreCalc-org/OS/pull/17),
with both the updated calculator firmware and host tools. The original Browser uses standard CDP
screencasts. The enhanced gateway is optional and works through either transport.
:::

The same USB LCNT framing is used, with an optional command `0x06` for automatic server discovery.
The calculator sends a zero handle and empty payload; a supporting laptop bridge returns an
advertised WebSocket URL as UTF-8. If unsupported, malformed or unreachable, Browser falls back to
the stored manual server. The address is limited to 256 bytes and must use `ws://` or `wss://`.

The gateway acts as a CDP proxy. It answers `LibreCalc.getCapabilities` with protocol version 1
and feature flags, and passes ordinary CDP messages through to Chromium. Standard CDP servers can
reject the capability request; the calculator falls back to standard screencasts.

| Gateway method | Purpose |
|---|---|
| `LibreCalc.getCapabilities` | Discover protocol version and supported features |
| `LibreCalc.openSession` | Select persistent or temporary private profile |
| `LibreCalc.configureStream` | Set the active CDP session, quality mode, supersampling and frame epoch |
| `LibreCalc.pauseStream` | Pause while a menu is displayed |
| `LibreCalc.requestKeyframe` | Recover from an invalid baseline |
| `LibreCalc.ackFrame` | Acknowledge an applied frame using epoch and sequence |
| `LibreCalc.clearProfile` | End the session and clear the persistent profile in normal mode |

### Binary frame format

An enhanced frame is one binary WebSocket message. Integers are little-endian.

<ByteLayout title="LCF1 frame header" :fields="[
  { name: 'magic', size: 4, value: '<code>LCF1</code>', kind: 'boot' },
  { name: 'epoch', size: 4 },
  { name: 'sequence', size: 4 },
  { name: 'baseline', size: 4 },
  { name: 'patches', size: 2 },
]" />

The baseline sequence is zero for a keyframe. Each patch follows the header:

| Field | Type |
|---|---|
| x, y, width, height | 4 × u16 in page-area pixels |
| Codec | u8 (0 raw RGB565, 1 zlib RGB565, 2 full JPEG) |
| Payload size | u32 |
| Payload | Encoded patch bytes |

The 320 × 216 image is divided into ninety 32 × 24 tiles. A lossless keyframe covers all tiles;
a delta carries at most one changed bounding rectangle per tile. JPEG frames cover the full image.
The calculator validates bounds and paints decoded regions directly to the LCD, using two
1,536-byte working buffers plus inflater state. The maximum message size is 192 KiB.

The gateway waits for the previous frame to be acknowledged and retains the latest source image
during a slow transfer. If the frame epoch or baseline is invalid, the calculator asks for a new
keyframe. Only the active tab is streamed. Auto quality uses JPEG 60 during substantial motion,
lossless tiles during smaller changes, and a lossless refresh after approximately 250 ms of
inactivity.

### Additional host options

| Option | Meaning |
|---|---|
| `--no-discovery` | Disable server URL advertising |
| `--profile PATH` | Dedicated persistent Chromium profile |
| `--gateway` | Start a standalone Chromium gateway reachable by an ESP32 |
| `--listen ADDRESS` | Gateway bind address (default 127.0.0.1) |
| `--port PORT` | Gateway port (default 9223), or USB/IP port if using the emulator |

The gateway needs a token in the `LIBRECALC_GATEWAY_TOKEN` environment variable when listening
beyond loopback. The desktop UI (`tools/lcnet_gui.py`) controls the USB bridge with the same
backend.

## Testing

From the matching OS checkout, install the Python requirements and build the firmware as described
in [Build & Emulate LibreCalc](/tutorials/build-and-emulate).

```sh
python -m unittest discover -s tools -p test_lcnet.py -v
make test
```

The bridge tests exercise the framing, reply retransmission, DNS/socket operations, verified TLS,
USB/IP resets, and real Chromium screencasting and input where Chromium is installed. The enhanced
implementation also tests server discovery, delta reconstruction, profile handling and USB release.

For the preview's headless smoke test, build the N120 emulator in `OS/N120-Emulator` or provide
`--emulator /path/to/numworks-linux`. The script uses an isolated external-flash fixture and profile,
verifies the emulator's LCD output, and applies timeouts. Run these tests serially:

```sh
python tools/test_browser_emulator.py --interactive --output /tmp/lc-browser-test
python tools/test_browser_emulator.py --direct --interactive --output /tmp/lc-browser-direct
python tools/test_browser_emulator.py --menus --output /tmp/lc-browser-menus
```

The first test uses automatic discovery with no saved server. The second tests standard CDP with
discovery disabled and a saved server. Interactive mode exercises mouse input, typing, opening and
switching tabs and scrolling. The menu test captures bookmarks, history and the performance overlay
for inspection.

### Performance benchmark (preview)

```sh
python tools/benchmark_browser.py --live
```

One deterministic 60-frame localized-motion fixture measured a mean 6,731-byte full PNG image
and a mean 201-byte enhanced delta (about 97% less data). A separate real-Chromium/LCNT loopback
run measured median payloads of 52,116 bytes for standard base64 PNG and 143 bytes for enhanced
frames. Median input-to-frame times were 15.9 ms and 15.8 ms respectively.

These are controlled host-side measurements; they exclude physical USB transfer and calculator
LCD decoding. Real-device FPS and input latency depend on the page, codec, host and connection.
The laptop bridge has been used on a physical N0120 under Linux, with enhanced and standard
CDP verified in the emulator. Physical ESP32 testing of the enhanced gateway and USB testing on
Windows and macOS remain pending.
