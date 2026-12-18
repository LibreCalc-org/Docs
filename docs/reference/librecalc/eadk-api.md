# EADK API

External apps use EADK, the C API of NumWorks external apps. LibreCalc implements it in `kernel/eadk` on top of
its [syscalls](/reference/librecalc/syscalls), and `lcnwa.py` links that runtime into every app, the way
`nwlink` links Epsilon's. The same `.nwa` runs on both.

## Headers

| Header | License | Contents |
|---|---|---|
| `include/eadk/eadk.h` | 0BSD | LibreCalc's own declaration of EADK |
| `include/librecalc.h` | 0BSD | [LibreCalc additions](#librecalc-additions) |

The headers are in the SDK's `include/` (`kernel/eadk/include` in a checkout). LibreCalc's `eadk.h` is not
NumWorks' and may lag behind it: if an app needs something missing, build with NumWorks' `eadk.h` from `nwlink` or
Epsilon. Both headers are 0BSD, so apps under any license can include them without keeping a notice.

## Display

The screen is 320 × 240, RGB565 (`eadk_color_t`).

| Function | Notes |
|---|---|
| `eadk_display_push_rect(rect, pixels)` | Draws `width × height` pixels |
| `eadk_display_push_rect_uniform(rect, color)` | Clipped to the screen |
| `eadk_display_pull_rect(rect, pixels)` | Reads pixels back |
| `eadk_display_wait_for_vblank()` | |
| `eadk_display_draw_string(text, point, large, color, background)` | ASCII only, see below |

`draw_string` has two fonts: 7 × 14, and 9 × 18 drawn on a 10-pixel advance to match Epsilon's 10 × 18. Other
characters and invalid UTF-8 draw as `?`, and `\n` starts a new line.

## Keyboard and events

| Function | Notes |
|---|---|
| `eadk_keyboard_scan()` | Held keys as a bit mask; test one with `eadk_keyboard_key_down`. Bits are the [key numbers](/reference/hardware/keypad#key-numbers) |
| `eadk_event_get(&timeout)` | Waits up to `*timeout` ms (forever if null) and lowers `*timeout` by the time spent. Returns 216 (no event) on timeout |

- **Event numbers** follow Epsilon: a key's number plus 54 per modifier page (plain, shift, alpha, shift + alpha).
  A combination Epsilon has no event for falls back to alpha, then to the plain key.
- **Repeat:** arrows (with or without shift), BACK and backspace repeat after 300 ms, then every 50 ms.
- Keys already held when the app starts are not events.
- **HOME** never reaches the app: when either function sees it, the app exits.

## Power and timing

| Function | Notes |
|---|---|
| `eadk_backlight_brightness()` | 0–255, from the saved setting |
| `eadk_backlight_set_brightness(b)` | Does nothing, since changing it would mean saving the setting |
| `eadk_battery_is_charging()` | |
| `eadk_battery_level()` | 0 for empty, then one step per 20 %, up to 5 |
| `eadk_battery_voltage()` | In volts |
| `eadk_usb_is_plugged()` | |
| `eadk_timing_usleep(us)`, `eadk_timing_msleep(ms)` | |
| `eadk_timing_millis()` | Milliseconds since boot |
| `eadk_random()` | xorshift32, seeded from the uptime |

::: warning Portability
`nwlink` 1.0.0's runtime lacks `eadk_battery_*` and `eadk_usb_is_plugged`. Apps meant for Epsilon too should not
call them.
:::

## External data

`eadk_external_data` and `eadk_external_data_size` hold the file passed as `APP.nwa=FILE`. See
[External data](/reference/librecalc/nwa-format#external-data).

## C library support

The runtime provides the system calls newlib needs:

| Call | Behavior |
|---|---|
| `_sbrk` | Grows the heap from the end of `.bss` to the end of the app's RAM; returns `-1` when full |
| `_write` | Draws the text at the top left of the screen |
| `_exit` | Ends the app |
| `_read`, `_lseek`, `_fstat`, `_isatty`, `_getpid` | Stubs |
| `_open`, `_close`, `_kill` | Fail with −1 |

To save files, use the storage helper; see [How External Apps Run](/reference/librecalc/external-apps#saving-files).

## LibreCalc additions

`librecalc.h` adds functions Epsilon lacks:

| Function | Level | Notes |
|---|---|---|
| `lc_api_level()` | 1 | The level of additions this LibreCalc offers |
| `lc_led_set(color)` | 1 | Lights the LED in an RGB565 colour; 0 turns it off. It turns off when the app exits |
| `lc_available()` | — | Inline: whether the additions exist |

They are weak symbols, so an app using them still links with `nwlink`, and on Epsilon they are null. Check
before calling:

```c
#include <eadk/eadk.h>
#include <librecalc.h>

if (lc_available()) lc_led_set(eadk_color_red);
```

Use `lc_api_level()` for additions newer than level 1.
