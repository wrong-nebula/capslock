//! Deep Linux gaming, Steam/Proton, Heroic/Lutris, `GameMode`, `MangoHud`, Gamescope, and `PipeWire` backend.

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use capslock_core::parsers;
use capslock_core::protocol::{DiscoveredWorld, WorldSource, slugify};

use crate::omarchy::{home_dir, which_exists};

/// Detected Linux gaming stack capabilities.
#[expect(
    clippy::struct_excessive_bools,
    reason = "each field represents an independent installed system tool probe"
)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LinuxGamingStack {
    /// `gamemoderun` (Feral `GameMode`) available.
    pub gamemode: bool,
    /// `mangohud` performance overlay available.
    pub mangohud: bool,
    /// `gamescope` microcompositor available.
    pub gamescope: bool,
    /// `wpctl` (`PipeWire` / `WirePlumber`) audio control available.
    pub pipewire: bool,
    /// `notify-send` desktop notifications available.
    pub notify_send: bool,
    /// Running inside `SteamOS` / Steam Deck Gamescope session.
    pub steamos: bool,
}

/// Probes installed Linux gaming stack binaries and `SteamOS` environment variables.
pub fn detect_gaming_stack() -> LinuxGamingStack {
    LinuxGamingStack {
        gamemode: which_exists("gamemoderun"),
        mangohud: which_exists("mangohud"),
        gamescope: which_exists("gamescope"),
        pipewire: which_exists("wpctl"),
        notify_send: which_exists("notify-send"),
        steamos: env::var("SteamDeck").is_ok() || env::var("GAMESCOPE_WAYLAND_DISPLAY").is_ok(),
    }
}

/// Discovers installed Steam/Proton, Heroic, Lutris, Unreal Engine 5, and Godot 4 worlds on Linux.
pub fn discover_linux_worlds() -> Vec<DiscoveredWorld> {
    let mut worlds = Vec::new();
    discover_steam_worlds(&mut worlds);
    discover_heroic_worlds(&mut worlds);
    discover_engine_projects(&mut worlds);
    worlds
}

fn discover_steam_worlds(out: &mut Vec<DiscoveredWorld>) {
    let Some(home) = home_dir() else {
        return;
    };
    let candidate_roots = [
        home.join(".local/share/Steam"),
        home.join(".steam/steam"),
        home.join(".steam/root"),
        home.join(".var/app/com.valvesoftware.Steam/data/Steam"),
    ];

    let mut steamapps_dirs: Vec<PathBuf> = Vec::new();
    for root in candidate_roots {
        let sa = root.join("steamapps");
        if sa.is_dir() && !steamapps_dirs.contains(&sa) {
            steamapps_dirs.push(sa.clone());
        }
        let vdf_path = sa.join("libraryfolders.vdf");
        if let Ok(vdf) = fs::read_to_string(&vdf_path) {
            for lib in parsers::parse_steam_library_folders(&vdf) {
                let extra_sa = PathBuf::from(lib).join("steamapps");
                if extra_sa.is_dir() && !steamapps_dirs.contains(&extra_sa) {
                    steamapps_dirs.push(extra_sa);
                }
            }
        }
    }

    let mut seen_ids = Vec::new();
    for sa in steamapps_dirs {
        let compatdata = sa.join("compatdata");
        let Ok(entries) = fs::read_dir(&sa) else {
            continue;
        };
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name_str = name.to_string_lossy();
            if !(name_str.starts_with("appmanifest_") && name_str.ends_with(".acf")) {
                continue;
            }
            let Ok(raw) = fs::read_to_string(entry.path()) else {
                continue;
            };
            let Some(app) = parsers::parse_steam_app_manifest(&raw) else {
                continue;
            };
            // Skip Steam Linux Runtime & Proton redistributables.
            if is_steam_runtime_tool(&app.name) || seen_ids.contains(&app.app_id) {
                continue;
            }
            seen_ids.push(app.app_id.clone());
            let is_proton = compatdata.join(&app.app_id).is_dir();
            out.push(parsers::steam_manifest_to_world(&app, is_proton));
        }
    }
}

fn discover_heroic_worlds(out: &mut Vec<DiscoveredWorld>) {
    let Some(home) = home_dir() else {
        return;
    };
    let candidates = [
        home.join(".config/heroic/legendaryConfig/legendary/installed.json"),
        home.join(".var/app/com.heroicgameslauncher.hgl/config/heroic/legendaryConfig/legendary/installed.json"),
    ];
    for path in candidates {
        if let Ok(raw) = fs::read_to_string(path) {
            out.extend(parsers::parse_heroic_installed_json(&raw));
        }
    }
}

fn discover_engine_projects(out: &mut Vec<DiscoveredWorld>) {
    let Some(home) = home_dir() else {
        return;
    };
    let roots = [
        home.join("Documents/Unreal Projects"),
        home.join("Projects"),
        home.join("Games"),
    ];
    for root in roots {
        let Ok(entries) = fs::read_dir(&root) else {
            continue;
        };
        for entry in entries.flatten() {
            let dir = entry.path();
            if !dir.is_dir() {
                continue;
            }
            if dir.join("project.godot").is_file() {
                let title = dir.file_name().map_or_else(
                    || "Godot Project".to_owned(),
                    |n| n.to_string_lossy().into_owned(),
                );
                out.push(DiscoveredWorld {
                    id: format!("godot-{}", slugify(&title)),
                    name: title,
                    source: WorldSource::Godot,
                    launch_target: dir.join("project.godot").display().to_string(),
                    launch_mode: "native".to_owned(),
                    detail: "Godot 4 Project".to_owned(),
                });
            }
            if let Ok(sub) = fs::read_dir(&dir) {
                for f in sub.flatten() {
                    let p = f.path();
                    if p.extension().and_then(|e| e.to_str()) == Some("uproject") {
                        let title = p.file_stem().map_or_else(
                            || "UE5 Project".to_owned(),
                            |n| n.to_string_lossy().into_owned(),
                        );
                        out.push(DiscoveredWorld {
                            id: format!("ue5-{}", slugify(&title)),
                            name: title,
                            source: WorldSource::UnrealEngine,
                            launch_target: p.display().to_string(),
                            launch_mode: "native".to_owned(),
                            detail: "Unreal Engine 5 Project".to_owned(),
                        });
                    }
                }
            }
        }
    }
}

/// Scans `/proc` on Linux for an active Steam/Proton game (`SteamAppId=`) or Unreal/Godot process.
#[cfg(target_os = "linux")]
pub fn detect_active_proc_game() -> Option<String> {
    let entries = fs::read_dir("/proc").ok()?;
    for entry in entries.flatten() {
        let fname = entry.file_name();
        let pid_str = fname.to_string_lossy();
        if !pid_str.bytes().all(|b| b.is_ascii_digit()) {
            continue;
        }
        let proc_dir = entry.path();
        if let Ok(env_bytes) = fs::read(proc_dir.join("environ")) {
            for item in env_bytes.split(|&b| b == 0) {
                if let Some(app_id) = item.strip_prefix(b"SteamAppId=") {
                    let id = String::from_utf8_lossy(app_id);
                    if !id.is_empty() && id != "0" {
                        return Some(format!("Steam App {id}"));
                    }
                }
            }
        }
        if let Ok(comm) = fs::read_to_string(proc_dir.join("comm")) {
            let trimmed = comm.trim();
            if matches!(trimmed, "UnrealEditor" | "godot4" | "godot") {
                return Some(trimmed.to_owned());
            }
        }
    }
    None
}

/// Non-Linux fallback for `/proc` scanning.
#[cfg(not(target_os = "linux"))]
pub fn detect_active_proc_game() -> Option<String> {
    None
}

/// Finds a Chromium-family browser supporting frameless `--app=` mode while preserving cookies.
pub fn find_chromium_browser() -> Option<PathBuf> {
    let candidates = [
        "chromium",
        "google-chrome-stable",
        "google-chrome",
        "brave",
        "brave-browser",
        "vivaldi-stable",
        "microsoft-edge-stable",
    ];
    let path_var = env::var_os("PATH")?;
    for bin in candidates {
        for dir in env::split_paths(&path_var) {
            let full = dir.join(bin);
            if full.is_file() {
                return Some(full);
            }
        }
    }
    None
}

/// Launches a target on Linux, automatically applying `gamemoderun` / `MANGOHUD` for native binaries
/// and frameless Chromium `--app=` mode for playable web worlds.
pub fn launch_on_linux(target: &str, mode: &str, prefer_gamemode: bool) -> Result<String, String> {
    let trimmed = target.trim();
    if trimmed.is_empty() || trimmed.bytes().any(|b| b < 0x20 || b == 0x7f) {
        return Err("refusing to launch empty or control-character target".to_owned());
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("javascript:")
        || lower.starts_with("data:")
        || lower.starts_with("vbscript:")
    {
        return Err("refusing to launch forbidden URI scheme".to_owned());
    }
    if mode == "chrome-app" {
        if !capslock_core::protocol::is_safe_http_url(trimmed) {
            return Err("chrome-app target must be https:// or loopback http://".to_owned());
        }
        if let Some(browser) = find_chromium_browser() {
            Command::new(&browser)
                .arg(format!("--app={trimmed}"))
                .arg("--new-window")
                .spawn()
                .map_err(|e| format!("failed to launch {}: {e}", browser.display()))?;
            return Ok(format!(
                "Launched Chrome App Mode via {}",
                browser.display()
            ));
        }
    }
    if trimmed.starts_with("steam://")
        || trimmed.starts_with("heroic://")
        || trimmed.starts_with("https://")
        || capslock_core::protocol::is_safe_http_url(trimmed)
    {
        Command::new("xdg-open")
            .arg("--")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("xdg-open failed: {e}"))?;
        return Ok(format!("Opened {trimmed} via xdg-open"));
    }

    if trimmed.starts_with('-') {
        return Err("refusing to execute native target starting with '-'".to_owned());
    }
    let stack = detect_gaming_stack();
    let mut cmd = if prefer_gamemode && stack.gamemode {
        let mut c = Command::new("gamemoderun");
        c.arg(trimmed);
        c
    } else {
        Command::new(trimmed)
    };
    if prefer_gamemode && stack.mangohud {
        cmd.env("MANGOHUD", "1");
    }
    cmd.spawn()
        .map_err(|e| format!("failed to execute {trimmed}: {e}"))?;
    Ok(format!("Launched native target {trimmed}"))
}

/// Toggles default `PipeWire` microphone mute state (`wpctl set-mute @DEFAULT_AUDIO_SOURCE@ toggle`).
pub fn toggle_pipewire_mic_mute() -> bool {
    Command::new("wpctl")
        .args(["set-mute", "@DEFAULT_AUDIO_SOURCE@", "toggle"])
        .status()
        .is_ok_and(|s| s.success())
}

/// Sends a freedesktop notification for an AI Agent Human Approval Gate request.
pub fn send_desktop_notification(title: &str, body: &str) {
    let _ = Command::new("notify-send")
        .args(["-a", "CAPSLOCK", "-u", "normal", title, body])
        .spawn();
}

/// Checks if a Steam manifest title is a redistributable or runtime tool rather than a playable game.
pub fn is_steam_runtime_tool(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.contains("steamworks common redistributables")
        || lower.starts_with("proton ")
        || lower.starts_with("steam linux runtime")
}

/// Resolves the Linux XDG config path for CAPSLOCK (`~/.config/capslock`).
pub fn xdg_config_dir() -> PathBuf {
    if let Ok(xdg) = env::var("XDG_CONFIG_HOME")
        && !xdg.is_empty()
    {
        return Path::new(&xdg).join("capslock");
    }
    home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(".config/capslock")
}
