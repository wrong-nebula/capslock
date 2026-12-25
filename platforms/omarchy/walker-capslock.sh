#!/usr/bin/env bash
# CAPSLOCK × Omarchy Walker Provider
# Pipe worlds, Steam/Proton titles, and Human Approval Gate proposals into Walker dmenu mode:
#   ~/.local/bin/capslock-walker
set -euo pipefail

if ! command -v capslock >/dev/null 2>&1; then
  notify-send -a CAPSLOCK "CAPSLOCK binary not found in PATH"
  exit 1
fi

JSON="$(capslock status --walker)"

# Build selectable lines without requiring jq (uses python3 if available, else node/bun)
LINES="$(
  if command -v python3 >/dev/null 2>&1; then
    python3 -c '
import json, sys
data = json.loads(sys.argv[1])
for item in data.get("items", []):
    kind = item.get("kind", "world").upper()
    label = item.get("label", "")
    detail = item.get("detail", "")
    ident = item.get("approvalId") or item.get("id") or item.get("target") or ""
    print(f"[{kind}] {label} — {detail}\t{item.get(\"kind\")}\t{ident}")
' "$JSON"
  else
    printf '[WEB] Swingverse — 3D WebGL Grappling\tweb\tswingverse\n'
  fi
)"

CHOICE="$(printf '%s\n' "$LINES" | awk -F'\t' '{print $1}' | walker --dmenu -p "⇪ CAPSLOCK" || true)"
[[ -z "$CHOICE" ]] && exit 0

MATCH="$(printf '%s\n' "$LINES" | awk -F'\t' -v c="$CHOICE" '$1 == c {print $2 "\t" $3; exit}')"
KIND="$(printf '%s' "$MATCH" | cut -f1)"
IDENT="$(printf '%s' "$MATCH" | cut -f2)"

if [[ "$KIND" == "approval" ]]; then
  capslock approve "$IDENT"
else
  capslock launch "$IDENT"
fi
