# EdgeHop

Automatic multi-computer device switching for Linux and macOS. When you push
the mouse cursor into the left or right edge of the screen, EdgeHop sends the
HID++ `Change Host` (0x1814) command to your wireless mouse and keyboard so
they hop to the Easy-Switch channel of your other computer.

> EdgeHop is an independent project, not affiliated with, endorsed by, or
> sponsored by Logitech. "Logitech", "Logi", "Flow", and device names are
> trademarks of Logitech, mentioned only to describe compatibility.

Devices handled (see `config.json`):

- **M720 Triathlon** (via Unifying receiver, pid `405e`)
- **MX Keys Mini** (via Bluetooth, pid `b369`)

## Setup

```bash
npm install
./install.sh                                # installs udev rule (asks for sudo) + systemd user service
systemctl --user enable --now edgehop     # start it and run at login
```

Or run it in the foreground for testing:

```bash
npm start
```

## Usage

- Push the cursor against the **right edge** and hold for ~250 ms → devices
  switch to the **next** Easy-Switch channel.
- Push against the **left edge** → devices switch to the **previous** channel.
- Switching **back** to this machine has to be initiated from the other
  machine (Logitech Flow there, this tool, or the Easy-Switch button on the
  device) — once the mouse has left, this machine can no longer command it.

## Configuration (`config.json`)

| Key | Meaning |
|---|---|
| `edges.left` / `edges.right` | global default target: `"next"`, `"prev"`, a 1-based channel number (e.g. `2`), or `null` to disable that edge |
| `devices[].edges` | per-device override of the global targets — needed when the same computer sits on different Easy-Switch channels per device (here: the Mac is channel 1 on the mouse but channel 2 on the keyboard) |
| `dwellMs` | how long the cursor must be held at the edge before switching |
| `cooldownMs` | minimum time between switches |
| `devices[].enabled` | set `false` to stop a device from following (e.g. keep the keyboard here) |

## Commands

| Command | What it does |
|---|---|
| `npm start` | run the watcher in the foreground |
| `npm run status` | show connected devices and which channel they are on |
| `npm run typecheck` | type-check the sources |

## Notes

- Edge detection uses invisible 1px GTK4 layer-shell strips on the screen
  edges (`helper/edge-windows.py`) — `xdotool` reports a fake cursor position
  on this Wayland session, so polling does not work. Requires the
  `gir1.2-gtk4layershell-1.0` package (installed by `install.sh`).
- Requires the udev rule from `udev/60-edgehop.rules`; without it the
  hidraw nodes are root-only.
