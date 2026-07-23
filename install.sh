#!/usr/bin/env bash
# Installs the udev rule (needs sudo) and a systemd user service for edgehop.
set -euo pipefail
cd "$(dirname "$0")"

echo "==> Installing GTK4 layer-shell Python bindings (for Wayland edge detection)"
sudo apt-get install -y gir1.2-gtk4layershell-1.0

echo "==> Installing udev rule (grants your user access to Logitech hidraw devices)"
sudo cp udev/60-edgehop.rules /etc/udev/rules.d/
sudo udevadm control --reload-rules
sudo udevadm trigger --subsystem-match=hidraw

NODE_BIN="$(command -v node)"
NPX_BIN="$(command -v npx)"
UNIT_DIR="$HOME/.config/systemd/user"
mkdir -p "$UNIT_DIR"

cat > "$UNIT_DIR/edgehop.service" <<EOF
[Unit]
Description=EdgeHop — screen-edge device switching for Logitech mice and keyboards
After=graphical-session.target

[Service]
WorkingDirectory=$(pwd)
ExecStart=$NPX_BIN tsx src/index.ts
Environment=PATH=$(dirname "$NODE_BIN"):/usr/bin:/bin
Restart=on-failure
RestartSec=3

[Install]
WantedBy=graphical-session.target
EOF

systemctl --user daemon-reload
echo "==> Installed. Start now with:   systemctl --user enable --now edgehop"
echo "    Watch logs with:            journalctl --user -u edgehop -f"
