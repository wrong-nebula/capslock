# CAPSLOCK — Cross-Platform Overlay & Open Standard (`capslock/0.1`)

**One open key for every game, 3D world, friend, and AI agent — across macOS, Omarchy, Linux, and Windows.**

CAPSLOCK combines ultra-lean native clients (Swift 6 `Capslock.app` on macOS + zero-dependency Rust `capslock` daemon/CLI on **Omarchy, Linux, SteamOS, and Windows 11**) with the **CAPSLOCK Open Overlay & Presence Protocol (`capslock/0.1`)**—so any playable web game (`swingverse.app`, `hexgl.bkcore.com`, `meshy.land`, `spawn.co`, `clay.now`) or native engine (Steam/Proton, Epic/Heroic, Unreal Engine 5, Godot 4, Unity) plugs in with zero lock-in.

---

## Native Platform Editions & Deep Integrations

| Platform | Implementation | Deep OS Integrations |
| :--- | :--- | :--- |
| **macOS 15+** | Swift 6 / SwiftUI + AppKit (`Sources/ShiftOverlay/`) | Hardware `⇪` Caps Lock trigger, `NSPanel` floating HUD, 6-tier ANE Voice PTT, Skydive AX click badges, DualSense/Xbox gamepad, Chrome App Mode keeping cookies. |
| **Omarchy (Arch + Hyprland)** | Rust (`crates/`) + `platforms/omarchy/` | Native Hyprland Unix socket IPC (`j/activewindow`, `special:capslock` scratchpad), live Omarchy `colors.toml` theme sync + `theme-set.d` hook, Waybar custom JSON module (`RTMIN+9`), Walker launcher provider, PipeWire `wpctl` mic toggle, Arch `PKGBUILD`. |
| **Linux / SteamOS** | Rust (`crates/`) + `platforms/linux/` | Valve VDF/ACF Steam + Proton library scanner, `/proc/<pid>/environ` (`SteamAppId=`) active game tracker, Heroic/UE5/Godot discovery, automatic `gamemoderun` + `MANGOHUD=1` + `gamescope`, freedesktop notifications, `systemd --user` unit, `capslock://` XDG URI handler. |
| **Windows 11** | Rust (`crates/`) + `platforms/windows/` | Zero-dep Win32 FFI (`user32`, `kernel32`, `dwmapi` Mica/Dark backdrop), foreground DX/Vulkan game tracking, DWM Registry accent sync, Steam VDF + Epic `.item` + UE5 discovery, Chrome/Edge App Mode, zero-admin `HKCU` `capslock://` protocol handler, Win32 System Tray + PowerToys Run + Winget manifest. |

---

## CAPSLOCK Open Standard (`capslock/0.1`)

| Surface | Location | Purpose |
| :--- | :--- | :--- |
| **Formal RFC Spec** | `spec/CAPSLOCK-SPEC.md` | 5-layer open protocol: `/.well-known/capslock.json`, `capslock://` URIs, `:4820` bridge, federated E2EE/Opus relay, human-gated AI agent mesh, SHA-256 Ghost Receipts. |
| **JSON Schemas** | `spec/schemas/*.schema.json` | Draft 2020-12 schemas for world manifests, telemetry events, agent proposals, and SHA-256 ghost receipts. |
| **Reference Manifests** | `spec/examples/*.capslock.json` | Ready-to-use manifests for Swingverse, Spawn (Tokyo Rain Loft), HexGL, and UE5 NeonAlley. |
| **Zero-Dep JS/TS SDK** | `sdk/js/capslock-sdk.js` | Drop-in browser client (`window.capslock`) with 120fps coalescing, visibility-aware delta polling, actions, rich presence, and WebCrypto SHA-256 receipts. |
| **Cross-Platform Rust Core** | `crates/{capslock-core,capslock-platform,capslock-cli}/` | Zero-dependency native `:4820` bridge, OS backends, Waybar/Walker/PowerToys feeds, and embedded theme-reactive Overlay/HUD UI. |
| **Interactive Playground** | `spec/playground.html` | Live browser validator & local `:4820` bridge tester. |
| **Native Engine Adapters** | `spec/adapters/{godot4,unity,unreal}/` | Drop-in starters for Godot 4 GDScript, Unity C#, and Unreal Engine 5 C++. |

---

## Quick Install & Build

### Omarchy (Arch Linux + Hyprland)
```bash
./platforms/omarchy/install-omarchy.sh
capslock doctor
```

### Linux (Arch / Fedora / Ubuntu / SteamOS)
```bash
./platforms/linux/install-linux.sh
capslock doctor
```

### Windows 11 (PowerShell)
```powershell
.\platforms\windows\install-windows.ps1
capslock doctor
```

### macOS (`Capslock.app`)
```zsh
./scripts/bundle_app.sh release --disable-sandbox
open build/Capslock.app
```

### Run All Conformance Tests
```zsh
# Rust cross-platform core, platform & loopback bridge conformance suite
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test

# Swift 6 native macOS suite
swift test --disable-sandbox

# @capslock/sdk + CLI suite
cd sdk/js && bun test

# Cloudflare Durable Objects E2EE party & voice relay suite
cd party-relay && bun test
```
