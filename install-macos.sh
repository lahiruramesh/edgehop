#!/usr/bin/env bash
# macOS setup: installs deps, compiles the edge helper, and creates a
# launchd agent so edgehop runs at login.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null; then
  echo "node not found — install it first (e.g. brew install node)" >&2
  exit 1
fi

echo "==> Installing npm dependencies"
npm install

echo "==> Compiling macOS edge helper"
clang -O2 -framework ApplicationServices -o helper/edge-macos helper/edge-macos.c

if [ ! -f config.json ]; then
  echo "==> Using macOS config (both edges -> channel 3 = the Ubuntu machine)"
  cp config.mac.json config.json
fi

# Prefer Homebrew node: stable path and identity, which macOS TCC handles
# far more reliably than version-managed symlinked binaries.
if [ -x /opt/homebrew/bin/node ]; then
  NODE_BIN=/opt/homebrew/bin/node
else
  NODE_BIN="$(command -v node)"
fi
PLIST="$HOME/Library/LaunchAgents/dev.lahiru.edgehop.plist"
mkdir -p "$HOME/Library/LaunchAgents"

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>dev.lahiru.edgehop</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE_BIN</string>
    <string>node_modules/tsx/dist/cli.mjs</string>
    <string>src/index.ts</string>
  </array>
  <key>WorkingDirectory</key><string>$(pwd)</string>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$(dirname "$NODE_BIN"):/usr/bin:/bin</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>StandardOutPath</key><string>/tmp/edgehop.log</string>
  <key>StandardErrorPath</key><string>/tmp/edgehop.log</string>
</dict>
</plist>
EOF

launchctl bootout "gui/$(id -u)/dev.lahiru.edgehop" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "==> Installed and started. Logs: tail -f /tmp/edgehop.log"
echo "    NOTE: macOS may ask for Input Monitoring permission for 'node' —"
echo "    grant it in System Settings > Privacy & Security > Input Monitoring."
