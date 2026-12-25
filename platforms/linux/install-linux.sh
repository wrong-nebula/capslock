#!/usr/bin/env bash
# Generic Linux installer (Arch, Fedora, Ubuntu/Debian, SteamOS)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BIN_DIR="${HOME}/.local/bin"
CFG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}"

echo "==> Building release capslock binary..."
(cd "$ROOT_DIR" && cargo build --release -p capslock-cli)

mkdir -p "$BIN_DIR" "$CFG_DIR/systemd/user" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/scalable/apps"
install -Dm755 "$ROOT_DIR/target/release/capslock" "$BIN_DIR/capslock"
install -Dm644 "$ROOT_DIR/Resources/capslock-icon.svg" "$HOME/.local/share/icons/hicolor/scalable/apps/capslock.svg"
install -Dm644 "$ROOT_DIR/platforms/linux/capslockd.service" "$CFG_DIR/systemd/user/capslockd.service"
install -Dm644 "$ROOT_DIR/platforms/linux/capslock-portal.desktop" "$HOME/.local/share/applications/capslock-portal.desktop"

if command -v xdg-mime >/dev/null 2>&1; then
  xdg-mime default capslock-portal.desktop x-scheme-handler/capslock || true
fi

if command -v systemctl >/dev/null 2>&1; then
  systemctl --user daemon-reload || true
  systemctl --user enable --now capslockd.service || true
fi

echo "==> CAPSLOCK installed for Linux! Run: capslock doctor"
