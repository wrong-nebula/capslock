#!/usr/bin/env bash
# Idempotent one-command installer for CAPSLOCK on Omarchy (Arch Linux + Hyprland + Waybar + Walker)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BIN_DIR="${HOME}/.local/bin"
CFG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}"

echo "==> Building release capslock binary..."
(cd "$ROOT_DIR" && cargo build --release -p capslock-cli)

mkdir -p "$BIN_DIR" \
  "$CFG_DIR/hypr/conf.d" \
  "$CFG_DIR/waybar" \
  "$CFG_DIR/omarchy/hooks/theme-set.d" \
  "$CFG_DIR/systemd/user" \
  "$HOME/.local/share/applications" \
  "$HOME/.local/share/icons/hicolor/scalable/apps"

install -Dm755 "$ROOT_DIR/target/release/capslock" "$BIN_DIR/capslock"
install -Dm644 "$ROOT_DIR/Resources/capslock-icon.svg" "$HOME/.local/share/icons/hicolor/scalable/apps/capslock.svg"
install -Dm755 "$ROOT_DIR/platforms/omarchy/walker-capslock.sh" "$BIN_DIR/capslock-walker"
install -Dm644 "$ROOT_DIR/platforms/omarchy/hypr-capslock.conf" "$CFG_DIR/hypr/conf.d/capslock.conf"
install -Dm644 "$ROOT_DIR/platforms/omarchy/waybar-capslock.css" "$CFG_DIR/waybar/capslock.css"
install -Dm755 "$ROOT_DIR/platforms/omarchy/omarchy-theme-hook.sh" "$CFG_DIR/omarchy/hooks/theme-set.d/50-capslock"
install -Dm644 "$ROOT_DIR/platforms/linux/capslockd.service" "$CFG_DIR/systemd/user/capslockd.service"
install -Dm644 "$ROOT_DIR/platforms/linux/capslock-portal.desktop" "$HOME/.local/share/applications/capslock-portal.desktop"

# Wire Hyprland include safely without clobbering user config
HYPR_CONF="$CFG_DIR/hypr/hyprland.conf"
if [[ -f "$HYPR_CONF" ]] && ! grep -q "conf.d/capslock.conf" "$HYPR_CONF"; then
  printf '\n# CAPSLOCK Overlay & Floating HUD\nsource = ~/.config/hypr/conf.d/capslock.conf\n' >> "$HYPR_CONF"
fi

# Register capslock:// XDG URI handler
if command -v xdg-mime >/dev/null 2>&1; then
  xdg-mime default capslock-portal.desktop x-scheme-handler/capslock || true
fi

# Enable systemd user daemon
if command -v systemctl >/dev/null 2>&1; then
  systemctl --user daemon-reload || true
  systemctl --user enable --now capslockd.service || true
fi

# Sync active Omarchy theme immediately
"$CFG_DIR/omarchy/hooks/theme-set.d/50-capslock" || true

echo "==> CAPSLOCK installed for Omarchy!"
echo "    Add \"custom/capslock\" from platforms/omarchy/waybar-capslock.jsonc to ~/.config/waybar/config.jsonc"
echo "    Run: capslock doctor"
