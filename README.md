<div align="center">

<img src="Resources/AppIcon.iconset/icon_256x256.png" width="112" height="112" alt="CAPSLOCK App Icon" />

# CAPSLOCK

**One key for every game, 3D world, friend, and AI agent.**

Hit **`⇪` Caps Lock** (or any other key combo) anywhere to launch games, jump into friends' worlds, talk in encrypted party voice, and approve AI agents — without alt-tabbing, losing browser logins, or getting trapped inside one launcher.

`macOS 15+` · `Windows 11` · `Linux / SteamOS` · `Omarchy`

<br />

<img src="docs/capslock-showcase.png" width="100%" alt="CAPSLOCK Overlay, Floating HUD, Cross-Platform Friends, and Human-Gated AI Agents" />

</div>

---

## Why CAPSLOCK?

Playing and building across modern games means juggling Steam, Epic, browser tabs, Discord, Unreal Engine, and separate AI chat windows. **CAPSLOCK collapses all of it into one instant overlay.**

| Without CAPSLOCK | With CAPSLOCK |
| :--- | :--- |
| Separate launchers for Steam, Epic, Unreal, Godot, and browser games | **One search bar & key (`⇪`)** launches every native game and playable web world |
| Embedded webviews lose your Google/Chrome logins and extensions | **Frameless Chrome/Edge App Mode** keeps all your real browser cookies and sessions |
| Friends split across Discord, Steam, X, GitHub, and web worlds | **One cross-platform squad** with 1-click portal links (`capslock://`) and **E2EE Opus voice** |
| Heavy Electron overlays eat RAM and drop game frames | **Native & tiny:** Swift 6 on macOS, **~509 KB zero-dependency Rust binary** on Windows & Linux |
| AI agents can't see your live world — or make unreviewed changes | **Human-gated AI mesh:** Claude, Codex, Gemini, and world agents share context behind a **1-click Approve gate** |

---

## How It Works

```mermaid
flowchart LR
    Key["Press ⇪ Caps Lock"] --> Overlay["Instant Native Overlay"]
    Overlay --> Games["Games & 3D Worlds<br/>Steam · Epic · UE5 · Web"]
    Overlay --> Squad["Friends & Voice<br/>1-Click Join · E2EE Opus"]
    Overlay --> Agents["AI Agent Mesh<br/>1-Click Human Approval"]
    Games <--> Bridge["Local :1337 Bridge<br/>Live Sliders · HUD · Ghosts"]
    Agents --> Bridge
```

- **Works immediately with zero setup** for any installed game or browser URL (Swingverse, Spawn, Meshy Land, Clay, HexGL, itch.io, Steam, Epic, UE5, Godot, Unity).
- **Progressively upgrades** when a game adds 3 lines of JS or a `/.well-known/capslock.json` manifest — unlocking floating live-run splits, verified SHA-256 ghost leaderboards, and live parameter tuning.

---

## Native Everywhere

| Platform | Built With | Highlights |
| :--- | :--- | :--- |
| **macOS 15+** | Swift 6 / SwiftUI + AppKit | Hardware `⇪` Caps Lock trigger, floating `NSPanel` HUD, on-device voice commands, Skydive click hints, gamepad support |
| **Windows 11** | Rust + Win32 FFI | Mica dark backdrop, System Tray, PowerToys Run, Steam/Epic/UE5 discovery, zero-admin `capslock://` handler |
| **Linux / SteamOS** | Rust | Steam/Proton VDF scanner, automatic `gamemoderun` + `MangoHud` + `gamescope`, `systemd --user` service |
| **Omarchy** | Rust + Hyprland IPC | `special:capslock` scratchpad, Waybar status pill, Walker launcher, automatic Omarchy theme sync |

---

## Quick Start

**macOS**
```zsh
./scripts/bundle_app.sh release --disable-sandbox
open build/Capslock.app
```

**Omarchy (Arch + Hyprland)**
```bash
./platforms/omarchy/install-omarchy.sh && capslock doctor
```

**Linux / SteamOS**
```bash
./platforms/linux/install-linux.sh && capslock doctor
```

**Windows 11 (PowerShell)**
```powershell
.\platforms\windows\install-windows.ps1
capslock doctor
```

---

## Connect Any Web Game in 3 Lines

```js
import { createCapslockClient } from "./sdk/js/capslock-sdk.js";

const capslock = createCapslockClient({ gameId: "my-world", title: "My World" });
capslock.registerTunables([{ key: "gravity", label: "Gravity", value: 9.8, min: 1, max: 25 }]);
capslock.sendTelemetry({ score: 1240, elapsedMs: 41820 });
```

Native engine starters for **Unreal Engine 5**, **Godot 4**, and **Unity** live in `spec/adapters/`, and the interactive local tester is at `spec/playground.html`.

---

## Repository Map

| Folder | What's Inside |
| :--- | :--- |
| `Sources/ShiftOverlay/` | Native macOS Swift 6 app (`Capslock.app`) |
| `crates/` | Zero-dependency Rust core, OS backends, and `:1337` bridge (`capslock`) |
| `platforms/` | Deep install packs for Omarchy, Linux/SteamOS, and Windows 11 |
| `party-relay/` | Cloudflare Durable Objects E2EE party chat & WebRTC Opus voice relay |
| `sdk/js/` & `spec/` | `capslock/0.1` protocol spec, JSON schemas, JS/TS SDK, engine adapters |
| `Tests/` & `tear-tests/` | Swift, Rust, SDK, relay, and model-based/property-based test suites |

<details>
<summary><strong>Run Tests</strong></summary>

```zsh
cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
swift test --disable-sandbox
cd sdk/js && bun test
cd party-relay && bun test
```

</details>

---

*Private repository — All rights reserved.*
