# Manage Python Scripts

Send, read, run and delete scripts in LibreCalc's Python app. Open the Python app on the calculator first, and
stay on its script list or shell.

## In the browser

Open the [Python Flasher](/flasher/python) in a Chromium-based browser and connect.

## With lcpy.py

`lcpy.py` is in the SDK and in `tools/` of a LibreCalc checkout. It needs pyusb and libusb.

```sh
python3 tools/lcpy.py list
python3 tools/lcpy.py push snake.py           # optional second argument: name on the calculator
python3 tools/lcpy.py pull snake.py           # optional second argument: local file
python3 tools/lcpy.py run snake.py            # sends it first if snake.py exists here
python3 tools/lcpy.py delete snake.py
```

Scripts must be UTF-8 text. Add `--emulator` to talk to the [emulator](/how-to/emulator#talk-to-it-over-usb)
instead.

Errors such as "storage is full" come from the calculator; the full list is in
[LCPY status codes](/reference/librecalc/lcap-protocol#lcpy-commands).
