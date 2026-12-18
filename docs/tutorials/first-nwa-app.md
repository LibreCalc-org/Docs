# Your First NWA App

In this tutorial you write a small external app in C, build it into a `.nwa`, and run it on a calculator with
LibreCalc (or in the emulator). The same file also runs on stock Epsilon.

For a complete starting point with a GitHub Actions build, see
[NWA-demo](https://github.com/LibreCalc-org/NWA-demo).

## 1. Get the tools

Install:

- **GNU Arm Embedded Toolchain** (`arm-none-eabi-gcc`) and **GNU Make**
- **ld.lld** and **llvm-objcopy** (a Rust toolchain's `rust-lld` and `rust-objcopy` also work)
- **Python 3** with **pyusb** and **Pillow**

Then download the LibreCalc SDK into a new project folder:

```sh
mkdir hello && cd hello
mkdir sdk
curl -fsSL https://github.com/LibreCalc-org/OS/releases/latest/download/librecalc-sdk.tar.gz \
  | tar -xz --strip-components=1 -C sdk
```

`sdk/` now holds the headers (`include/`), the EADK runtime (`lib/eadk.a`) and the tools (`tools/lcnwa.py`).

## 2. Write the app

Create `main.c`:

```c
#include <eadk/eadk.h>

const char eadk_app_name[] __attribute__((section(".rodata.eadk_app_name"))) = "Hello";
const uint32_t eadk_api_level __attribute__((section(".rodata.eadk_api_level"))) = 0;

int main(int argc, char *argv[]) {
  eadk_display_push_rect_uniform(eadk_screen_rect, eadk_color_white);
  eadk_display_draw_string("Hello, LibreCalc", (eadk_point_t){12, 12}, true,
                           eadk_color_black, eadk_color_white);

  while (true) {
    int32_t timeout = 1000;
    if (eadk_event_get(&timeout) == eadk_event_back) break;
  }
  return 0;
}
```

Returning from `main` exits the app. **HOME** always exits it too, without the app seeing the key.

Draw a **55 × 56** PNG as `icon.png`. Any image editor works.

## 3. Build it

Create a `Makefile` (indent recipes with tabs):

```make
CC := arm-none-eabi-gcc
CFLAGS := -mthumb -mfloat-abi=hard -mcpu=cortex-m7 -mfpu=fpv5-sp-d16 -DPLATFORM_DEVICE=1
CFLAGS += -Isdk/include -Os -ffunction-sections -fdata-sections
LDFLAGS := -Wl,--relocatable -nostartfiles -nostdlib

app.nwa: main.o icon.o
	$(CC) $(CFLAGS) $(LDFLAGS) $^ -o $@

icon.o: icon.png
	python3 sdk/tools/lcnwa.py icon $< -o $@
```

Run `make`. You get `app.nwa`, a relocatable object. It is linked to its final address only when it is installed;
[How External Apps Run](/reference/librecalc/external-apps) explains why.

## 4. Install it

1. Open **Home** on the calculator and plug it in.
2. Run:

   ```sh
   python3 sdk/tools/lcnwa.py --eadk sdk/lib/eadk.a install app.nwa
   ```

3. The calculator asks where to put the app. Choose **slot A** and press **OK**.

A **Hello** tile appears in Home. Open it, and press **BACK** to leave.

No calculator? Run the same command with `--emulator` against the [emulator](/how-to/emulator#talk-to-it-over-usb).
Or skip the command line entirely and drop `app.nwa` into the [NWA Apps Flasher](/flasher/apps).

## Next steps

- **Input:** `eadk_event_get` gives one event per press, with SHIFT and ALPHA applied. For games that need several
  keys at once, read the whole keyboard with `eadk_keyboard_scan`.
- **Graphics:** a full frame does not fit in RAM. Draw in strips; see
  [Designing for 192 KiB](/reference/librecalc/external-apps#designing-for-192-kib).
- **Saving:** apps using [numworks-extapp-storage](https://framagit.org/Yaya.Cout/numworks-extapp-storage) work
  unchanged.
- **The LED:** `lc_led_set` from `librecalc.h` lights it on LibreCalc and is skipped safely on Epsilon; see
  [LibreCalc additions](/reference/librecalc/eadk-api#librecalc-additions).
- Everything the API offers: [EADK API](/reference/librecalc/eadk-api).
