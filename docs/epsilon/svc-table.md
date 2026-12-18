# SVC Table

The 61 entries of the Epsilon 26.4.2 kernel's SVC table, as userland calls them with `svc #n`. Addresses are the
handlers in slot A; slot B's are the same plus `0x400000`. How dispatch works:
[Kernel → SVC dispatch](/epsilon/kernel#svc-dispatch).

Names follow Ion, Epsilon's hardware abstraction (`Ion::Display::pushRect` is `display_push_rect`).

| No. | Call | Group | Address | Notes |
|---|---|---|---|---|
| 0 | `authentication_clearance_level` | Security | `0x9000111c` |  |
| 1 | `backlight_brightness` | Backlight | `0x900004f8` |  |
| 2 | `backlight_set_brightness` | Backlight | `0x900010a0` |  |
| 3 | `battery_is_charging` | Battery | `0x9000069c` |  |
| 4 | `battery_level` | Battery | `0x90001164` |  |
| 5 | `battery_voltage` | Battery | `0x9000059c` |  |
| 6 | `board_update_clearance_level_for_external_apps` | Security | `0x90004d10` | Raises clearance to 1 |
| 7 | `board_update_clearance_level_for_unauthenticated_userland` | Security | `0x90004d50` | Raises clearance to 2 |
| 8 | `circuit_breaker_has_checkpoint` | Circuit breaker | `0x90001510` |  |
| 9 | `circuit_breaker_load_checkpoint` | Circuit breaker | `0x9000217c` |  |
| 10 | `circuit_breaker_lock` | Circuit breaker | `0x900014e8` |  |
| 11 | `circuit_breaker_set_checkpoint` | Circuit breaker | `0x9000151c` |  |
| 12 | `circuit_breaker_status` | Circuit breaker | `0x90001484` |  |
| 13 | `circuit_breaker_unlock` | Circuit breaker | `0x90002610` |  |
| 14 | `circuit_breaker_unset_checkpoint` | Circuit breaker | `0x9000149c` |  |
| 15 | `crc32_byte` | CRC | `0x90001540` |  |
| 16 | `crc32_word` | CRC | `0x9000156e` |  |
| 17 | `display_post_push_multicolor` | Display | `0x900009ac` |  |
| 18 | `display_pull_rect` | Display | `0x90003904` |  |
| 19 | `display_push_rect` | Display | `0x90001604` |  |
| 20 | `display_push_rect_uniform` | Display | `0x900008a4` |  |
| 21 | `display_wait_for_v_blank` | Display | `0x90001590` |  |
| 22 | `events_copy_text` | Events | `0x90001648` |  |
| 23 | `events_get_event` | Events | `0x9000455c` |  |
| 24 | `events_is_defined` | Events | `0x90001684` |  |
| 25 | — | | | Empty |
| 26 | `events_set_shift_alpha_status` | Events | `0x9000030c` |  |
| 27 | `events_set_spinner` | Events | `0x9000178c` |  |
| 28 | `events_shift_alpha_status` | Events | `0x90000300` |  |
| 29 | `fcc_id` | Device | `0x9000179c` |  |
| 30 | `flash_erase_sector_with_interruptions` | Flash | `0x90002a90` |  |
| 31 | `flash_mass_erase_with_interruptions` | Flash | `0x90002a58` |  |
| 32 | `flash_write_memory_with_interruptions` | Flash | `0x90002ae4` |  |
| 33 | `keyboard_pop_state` | Keyboard | `0x9000180c` |  |
| 34 | `keyboard_scan` | Keyboard | `0x90001840` |  |
| 35 | `led_get_color` | LED | `0x90000d2c` |  |
| 36 | `led_set_blinking` | LED | `0x90003938` | Refused above clearance 0 |
| 37 | `led_set_color` | LED | `0x90002d58` | Refused above clearance 0 |
| 38 | `led_update_color_with_plug_and_charge` | LED | `0x90002d80` | Refused above clearance 0 |
| 39 | `pcb_version` | Device | `0x900006dc` |  |
| 40 | — | | | Empty |
| 41 | — | | | Empty |
| 42 | `power_select_standby_mode` | Power | `0x900018dc` |  |
| 43 | `power_standby` | Power | `0x90002fc4` |  |
| 44 | `power_suspend` | Power | `0x90003f14` |  |
| 45 | `random` | Device | `0x90000f24` |  |
| 46 | `reset_core` | Power | `0x9000100c` |  |
| 47 | `serial_number_copy` | Device | `0x900018f4` |  |
| 48 | `timing_millis` | Timing | `0x90001584` |  |
| 49 | `timing_msleep` | Timing | `0x9000210c` |  |
| 50 | `timing_usleep` | Timing | `0x9000102e` |  |
| 51 | `usb_did_execute_dfu` | USB | `0x900027fa` |  |
| 52 | `usb_is_plugged` | USB | `0x90002910` |  |
| 53 | `usb_should_interrupt` | USB | `0x90002594` |  |
| 54 | `usb_will_execute_dfu` | USB | `0x90002270` |  |
| 55 | `events_long_press_counter` | Events | `0x90000318` |  |
| 56 | `compilation_flags` | Device | `0x9000153c` |  |
| 57 | `bootloader_crc32` | CRC | `0x90001574` |  |
| 58 | `led_set_lock` | LED | `0x90000d38` | Refused above clearance 0; freezes the colour |
| 59 | `reset_last_reset_type` | Power | `0x900018e8` |  |
| 60 | `usb_write_register` | USB | `0x900010e8` | New in 26.4.2. Always clears <code>GAHBCFG.DMAEN</code> |
