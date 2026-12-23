# Browse the Web

LibreCalc's **Browser** app displays web pages rendered by Chromium on another computer. It sends your
keyboard and mouse input to Chromium and receives images for the calculator's 320 × 216 page area.

There are two ways to connect the calculator:

| | Laptop over USB | ESP32-S3 over Wi-Fi |
|---|---|---|
| Hardware | A computer and USB data cable | An ESP32-S3 with native USB host support, two cables and a power source |
| Rendering | Chromium installed on the computer, or a remote server | A reachable Chromium server such as Browserless |
| Network | The computer's Internet connection | The ESP32's Wi-Fi connection |
| Best for | Browsing next to a computer | Browsing away from a computer over Wi-Fi |

The local USB bridge avoids the additional Wi-Fi and remote-server round trips of the ESP32 setup.
It has shown noticeably lower latency in practical use. Actual performance depends on the website,
connection and image quality.

## Before you start

Install LibreCalc with the Browser app and update it to a build that includes the
[USB bridge and image quality changes](https://github.com/LibreCalc-org/OS/pull/16).
See [Flash Firmware](/how-to/flash-firmware) and [Build & Emulate LibreCalc](/tutorials/build-and-emulate)
if you need to update or build it.

The host tools and ESP32 firmware are in the [OS repository](https://github.com/LibreCalc-org/OS):

```sh
git clone https://github.com/LibreCalc-org/OS LibreCalc
cd LibreCalc
```

If you already have a checkout, use the version matching your calculator firmware.

## Option A: connect a laptop over USB

The Python bridge launches installed Chromium in headless mode when the calculator opens a local
browser session. There is no ESP32 or Docker requirement.

### 1. Install the requirements

You need Python 3, PyUSB, a libusb backend, and Chromium or Google Chrome. The physical USB setup
has been tested on Linux. Windows and macOS require a suitable libusb backend and have not been
tested with the calculator.

On Debian or Ubuntu, install the available Chromium package (or use an existing Google Chrome
installation) and the Python and USB dependencies:

```sh
sudo apt install chromium libusb-1.0-0 python3 python3-venv
python3 -m venv .venv
. .venv/bin/activate
python -m pip install pyusb
```

On macOS, install Python, Chrome or Chromium, and libusb (for example `brew install libusb` with
Homebrew), then create and activate the virtual environment using the last three commands above.

On Windows, install Python and Chrome or Chromium. Download the matching Windows build of [libusb](https://github.com/libusb/libusb/releases)
and make its `libusb-1.0.dll` available on PATH for Python. The calculator's bulk interface needs the WinUSB driver; see
[Fix USB Connection Problems](/how-to/usb-troubleshooting#windows). In PowerShell, run:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install pyusb
```

### 2. Allow USB access

On Linux, follow the [udev instructions](/how-to/usb-troubleshooting#linux) for device
`0483:a291`, then unplug and reconnect the calculator. Use a USB data cable.

### 3. Start the bridge

From the OS checkout on Linux or macOS, with your virtual environment activated:

```sh
python tools/lcnet.py
```

On Windows:

```powershell
.\.venv\Scripts\python.exe tools/lcnet.py
```

If the bridge cannot locate Chromium, provide the full executable path using
`--chromium PATH`. For example, on macOS:

```sh
python tools/lcnet.py --chromium "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
```

The bridge waits for the calculator in normal LibreCalc mode and ignores the bootloader's DFU
interface. It reconnects when the cable or application changes.

### 4. Configure Browser

1. Plug the calculator into your computer and open **Browser**.
2. Choose **Server** (press **Toolbox** first if a page is open).
3. Set **Host** to `ws://127.0.0.1:9222/`.
4. Leave **User** and **Password** empty, save, and choose **Connect**.

The loopback URL is handled specially by the USB bridge. It starts Chromium and forwards to its
actual DevTools WebSocket. The **Wi-Fi** menu may show **Laptop** as the network name. On the
original bridge, Chromium uses a fresh temporary profile for each session.

You can also enter a remote Browserless URL instead of the loopback address, using the settings
in Option B. The bridge then relays DNS and TCP/TLS through the computer's network.

Press Ctrl+C in the terminal to stop the bridge. Stop it before using the web flasher or other USB
tools so they can claim the interface.

## Option B: connect an ESP32-S3 Wi-Fi adapter

The ESP32-S3 acts as a USB host for the calculator and provides networking. Chromium still runs
on a separate machine.

### 1. Flash and wire the adapter

Install [PlatformIO](https://platformio.org/install). The
[adapter firmware](https://github.com/LibreCalc-org/OS/tree/main/tools/esp32-net) uses ESP-IDF
and defaults to an ESP32-S3 DevKitC-1 with 16 MB flash. Adjust the board configuration if yours
differs. The board needs a native USB host port.

Connect the board's **COM/UART** port to your computer, then run from the OS checkout:

```sh
cd tools/esp32-net
pio run -t upload
pio device monitor
```

The UART log runs at 115200 baud. Stop the monitor when finished.

- Power the ESP32 using its **COM/UART** port.
- Connect its **native USB** port to the calculator with a USB data cable. A UART-only connection
  cannot communicate with the calculator.
- The calculator normally runs on its own battery. Boards with a USB-OTG power jumper may supply
  USB power when appropriately configured.

See the [adapter wiring notes](https://github.com/LibreCalc-org/OS/tree/main/tools/esp32-net#wiring)
for details.

### 2. Start Browserless

Use an existing CDP-compatible Chromium service, or run the
[open-source Browserless image](https://docs.browserless.io/enterprise/open-source) with Docker on
a computer reachable from the ESP32's Wi-Fi network.

For example, on a machine with a shell and OpenSSL, replace the example LAN IP with the server's
actual address and generate a token:

```sh
LAN_IP=192.168.1.100
BROWSERLESS_TOKEN=$(openssl rand -hex 16)
printf '%s\n' "$BROWSERLESS_TOKEN"
docker run --rm --name librecalc-browserless \
  -p "$LAN_IP:3000:3000" --shm-size=2g \
  -e TOKEN="$BROWSERLESS_TOKEN" -e TIMEOUT=3600000 \
  ghcr.io/browserless/chromium
```

Browser asks for a session timeout of one hour, so check that your service permits the requested
duration. Keep the token private. A server bound only to localhost cannot be reached by a separate
ESP32. Use plaintext `ws://` only on a trusted local network; use a TLS-enabled reverse proxy and
`wss://` when connecting over an untrusted network.

### 3. Join Wi-Fi and configure Browser

1. Open **Browser** with the powered adapter connected.
2. Choose **Wi-Fi**, select a network and enter its password if needed.
3. Wait for the connection. The ESP32 remembers the last network and reconnects after restart.
4. Open **Server** and enter the WebSocket endpoint, for example
   `ws://192.168.1.100:3000/chromium?token=YOUR_TOKEN`. Replace the address and token.
5. Leave **User** and **Password** empty for token-based authentication. Use these fields when
   the server or reverse proxy requires HTTP Basic authentication.
6. Save the settings and select **Connect**.

For a hosted Browserless service, use the [CDP WebSocket endpoint](https://docs.browserless.io/overview/getting-started/connect-puppeteer)
provided by your service with its token and supported [launch parameters](https://docs.browserless.io/baas/launch-options).

## Browser controls

| Key | Action |
|---|---|
| Arrows | Move the cursor; moving past an edge scrolls |
| SHIFT + arrows | Scroll horizontally or vertically |
| OK | Left-click |
| EXE | Enter in a web form |
| BACK | Go back in history |
| Backspace | Delete text |
| + / − | Zoom in or out |
| Toolbox | Open the Browser menu |
| HOME | Leave Browser |

Use the normal text input keys and the Alpha modifier to type in web forms. In the Toolbox menu,
**Address** accepts a URL, domain or search query. **Forward** and **Reload** control navigation.
**Wi-Fi**, **Server** and **Image quality** change the connection and display settings.

The page viewport is 320 × 216 pixels beneath the status bar. Zoom changes how many CSS pixels
fit horizontally (320, 480, 640, 960 or 1280). On the original browser, links targeting a new tab
open in the current tab.

## Image quality

Choose **Toolbox → Image quality**. The setting is saved and can be changed during a session.

| Mode | Encoding | Use |
|---|---|---|
| Fast | JPEG 60 | Reduced bandwidth |
| Balanced (default) | JPEG 85 | Everyday browsing |
| Sharp | JPEG 100 | Higher image detail |
| Lossless | PNG | Sharp text and graphics without JPEG artifacts |

The LCD uses RGB565 colour precision. Large PNG images may exceed the calculator's available heap;
if this happens, choose a JPEG mode and reconnect.

## Enhanced Browser (preview)

::: info Availability
The features in this section are part of [OS PR #17](https://github.com/LibreCalc-org/OS/pull/17).
Use these instructions when running a build and corresponding host tools containing the upgrades.
The merged USB bridge described above uses the original manual setup and four quality modes.
:::

For testing before the PR is merged, obtain the matching source from the
[preview branch](https://github.com/Gaphilly/OS/tree/browser/gateway-2.0) in a separate checkout:

```sh
git clone --branch browser/gateway-2.0 https://github.com/Gaphilly/OS.git LibreCalc-preview
cd LibreCalc-preview
```

Follow [Build & Emulate LibreCalc](/tutorials/build-and-emulate) to build the matching firmware.
Create a virtual environment as above, then install the additional Python dependencies:

```sh
python -m pip install -r tools/requirements-browser.txt
```

### Desktop bridge and automatic server discovery

The cross-platform desktop app uses Tkinter from your Python installation. On Debian or Ubuntu,
install it with `sudo apt install python3-tk`; on macOS and Windows, ensure your Python distribution
includes Tk support (`python -m tkinter` is a quick check).

Launch the UI from the preview checkout:

```sh
python tools/lcnet_gui.py
```

On Windows, if the virtual environment is not activated, use `.\.venv\Scripts\python.exe -m pip install -r tools/requirements-browser.txt` for dependencies and `.\.venv\Scripts\python.exe tools/lcnet_gui.py` to launch. The UI detects common Chromium installation paths. Select a different executable or a
dedicated profile folder if needed.

Click **Start bridge** and open Browser on the calculator. The default **Automatic** server mode
discovers the gateway URL through USB. If discovery is unavailable or the gateway fails, Browser
tries the saved manual server. Configure that address in **Server → Manual server**. Select
**Manual only** to force a remote or manual endpoint, or **Automatic** to restore discovery.
Manual credentials are retained separately. No credentials are sent to the discovered server.

The Activity panel shows status and connection diagnostics. Click **Stop bridge** to free USB for
the app flasher; closing the window also stops the bridge. The CLI still works with
`python tools/lcnet.py`, including `--no-discovery` and `--profile PATH`.

### Enhanced gateway over ESP32

To use the enhanced frame protocol over Wi-Fi, install Chromium and the preview Python dependencies
on a machine reachable by the ESP32. From its OS checkout, start a gateway bound to its LAN IP:

```sh
export LIBRECALC_GATEWAY_TOKEN=$(openssl rand -hex 16)
printf '%s\n' "$LIBRECALC_GATEWAY_TOKEN"
python tools/lcnet.py --gateway --listen 192.168.1.100 --port 9223
```

Replace the LAN IP and set the calculator's manual server to
`ws://192.168.1.100:9223/librecalc?token=YOUR_TOKEN`. Leave User and Password empty. A token
is required for non-loopback listening addresses. Use a trusted network or a TLS reverse proxy as
for Browserless. Each gateway accepts one active browser client and uses a dedicated profile;
use a different port and profile directory for additional clients.

The existing ESP32 firmware carries the gateway traffic over the same TCP/TLS socket operations.
Standard Browserless continues to work through either adapter. The enhanced browser has been used
on a physical N0120 with the Linux USB bridge; physical ESP32 testing of the enhanced features
remains pending.

### Enhanced controls and performance

- **Tabs** creates, switches or closes up to four tabs. Only the active tab streams images.
- **Mobile/Desktop** toggles the website layout and user agent. Mobile is the default.
- **Supersampling** selects 1× or 2× rendering; the default 2× mode renders up to 640 × 432 and
  downsamples to the physical display through the gateway.
- **Auto** image quality (default for new settings) switches between JPEG during substantial
  motion and lossless RGB565 updates when changes are small or the page settles.
- **Lossless** sends only changed RGB565 tiles through the gateway (full PNG through standard
  CDP). JPEG modes remain available. Lossless updates can be faster on text-heavy pages with small
  changes; compare modes on the sites you use.
- **Performance** displays FPS, transfer rate, frame size and peak size, transfer/decode time,
  latest input-to-frame estimate, changed area, codec and USB retransmissions. Select **Overlay**
  to show compact statistics in the status bar.

Standard Chromium/Browserless can use the tab, navigation and performance features and the original
JPEG/PNG schemes, with basic Auto adaptation. The enhanced delta stream and gateway profile features
require the enhanced gateway.

### Bookmarks, history and privacy

**Bookmarks → Bookmark page** saves the current page. Open, rename or delete saved bookmarks
from the menu. The calculator holds up to 64 bookmarks and 128 history entries; URLs longer than
400 UTF-8 bytes are skipped. Normal sessions reopen the last history URL. Private sessions do
not add history entries; explicit bookmarks are still saved.

The enhanced gateway uses a dedicated persistent Chromium profile by default, keeping cookies and
site logins between sessions. The default profile directories are:

| OS | Profile directory |
|---|---|
| Linux | `$XDG_DATA_HOME/librecalc/chromium` or `~/.local/share/librecalc/chromium` |
| macOS | `~/Library/Application Support/LibreCalc/chromium` |
| Windows | `%LOCALAPPDATA%/LibreCalc/chromium` |

Use **Private browsing** to start an isolated temporary gateway profile. **Clear browsing data**
asks for confirmation, clears calculator history and, while connected in normal gateway mode,
resets the dedicated profile. Bookmarks remain available. In standard Browserless mode the app
attempts to clear cookies and cache in the current session; profile persistence is managed by
the server.

## Troubleshooting

| Symptom | What to check |
|---|---|
| Plug in the Wi-Fi adapter | Check the laptop bridge or ESP32, cable and USB permissions |
| Not connected to Wi-Fi | ESP32: scan and join. Laptop: start the bridge and check that it sees the calculator |
| Couldn't reach the server | Check the URL, Chromium installation, LAN IP, port and firewall |
| Server refused login | Check the token or HTTP Basic credentials |
| The server isn't Chromium | Use a compatible CDP WebSocket endpoint |
| Image too large | Select Fast, Balanced or Sharp and reconnect |
| App flasher cannot claim the USB interface | Stop the laptop bridge, then retry the flasher |
| Automatic discovery fails (preview) | Use matching firmware and host tools, check dependencies and configure a manual fallback |
| Local Chromium fails to start | Check its executable and, in the preview, whether another gateway is using the same dedicated profile |

See [Fix USB Connection Problems](/how-to/usb-troubleshooting) for drivers and permissions and
[Browser & LCNT](/reference/librecalc/browser) for the networking protocol, CLI options and testing.
