# My Clock

A GNOME Shell extension that puts a timer and a stopwatch in the top panel.

It's a fork of [Simple Timer](https://github.com/MajortomVR/simple-timer-extension) by MajortomVR, renamed and extended with a stopwatch mode so it can keep developing on its own without clashing with the original (different uuid, different settings schema).

## What it does

- A panel button that shows a countdown or a running clock, with Start/Pause/Stop controls in the dropdown.
- Type a time as `5m`, `1h 30m`, or `12:00` and hit enter or the play icon to start a countdown.
- A toggle button at the bottom of the dropdown, next to the settings gear, switches between Timer and Stopwatch. Stopwatch mode hides the time input and counts up from zero instead.
- Keyboard shortcut to start the timer (configurable in Preferences), a sound alert plus a system notification when the timer finishes, and a custom alert sound if you want one.

## Installing

```
git clone <this repo> ~/.local/share/gnome-shell/extensions/clock@gavin.local
glib-compile-schemas ~/.local/share/gnome-shell/extensions/clock@gavin.local/schemas
gnome-extensions enable clock@gavin.local
```

On X11 you can reload with Alt+F2, `r`, Enter. On Wayland you'll need to log out and back in the first time, then `gnome-extensions disable`/`enable` picks up later changes without a full logout.

## Layout

- `extension.js` — panel button, menu, and the glue between the UI and the Timer/Stopwatch state.
- `src/Timer.js` / `src/Stopwatch.js` — the two counters; the extension points its controls at whichever one is active.
- `src/misc.js` — time parsing and formatting.
- `prefs.js` — the Preferences window (hotkey, custom alert sound).
- `schemas/` — the gsettings schema backing those preferences.

## License

GPLv2, same as the extension it's forked from.
