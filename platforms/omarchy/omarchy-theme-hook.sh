#!/usr/bin/env bash
# Omarchy theme-set hook: install to ~/.config/omarchy/hooks/theme-set.d/50-capslock
# Automatically syncs Omarchy's active colors.toml to CAPSLOCK CSS & refreshes Waybar.
set -euo pipefail

mkdir -p "${XDG_CONFIG_HOME:-$HOME/.config}/capslock"
if command -v capslock >/dev/null 2>&1; then
  capslock theme --css > "${XDG_CONFIG_HOME:-$HOME/.config}/capslock/theme.css"
fi
pkill -RTMIN+9 waybar 2>/dev/null || true
