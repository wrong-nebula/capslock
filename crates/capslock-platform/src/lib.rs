//! Unified cross-platform integration layer for Omarchy, Linux, Windows, and macOS.

pub mod linux;
pub mod omarchy;
pub mod windows;

use std::env;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;

use capslock_core::protocol::{DiscoveredWorld, ThemePalette, builtin_web_worlds};

/// Detected desktop environment / operating system profile.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DesktopKind {
    /// Arch Linux + Omarchy (Hyprland + Waybar + Walker + live `colors.toml` theme sync).
    OmarchyHyprland,
    /// Vanilla Hyprland Wayland compositor.
    Hyprland,
    /// Sway Wayland compositor.
    Sway,
    /// `SteamOS` / Steam Deck Gamescope session.
    SteamOsGamescope,
    /// Generic Linux Wayland desktop (GNOME / KDE / COSMIC / Niri).
    LinuxWayland,
    /// Generic Linux X11 desktop.
    LinuxX11,
    /// Windows 10 / 11 desktop with native Win32 & DWM integration.
    Windows,
    /// macOS desktop (companion to native Swift 6 `Capslock.app`).
    MacOs,
}

impl DesktopKind {
    /// Short identifier advertised in `GET /v1/spec` (`client` field).
    pub fn client_name(self) -> &'static str {
        match self {
            Self::OmarchyHyprland => "capslock-omarchy",
            Self::Hyprland => "capslock-hyprland",
            Self::Sway => "capslock-sway",
            Self::SteamOsGamescope => "capslock-steamos",
            Self::LinuxWayland | Self::LinuxX11 => "capslock-linux",
            Self::Windows => "capslock-windows",
            Self::MacOs => "capslock-macos-cli",
        }
    }

    /// Platform target key matching `launch.targets.{macos,windows,linux}`.
    pub fn target_key(self) -> &'static str {
        match self {
            Self::Windows => "windows",
            Self::MacOs => "macos",
            _ => "linux",
        }
    }

    /// Human-readable label for diagnostics.
    pub fn label(self) -> &'static str {
        match self {
            Self::OmarchyHyprland => "Omarchy (Arch Linux + Hyprland)",
            Self::Hyprland => "Linux (Hyprland)",
            Self::Sway => "Linux (Sway)",
            Self::SteamOsGamescope => "SteamOS (Gamescope)",
            Self::LinuxWayland => "Linux (Wayland)",
            Self::LinuxX11 => "Linux (X11)",
            Self::Windows => "Windows 11 / Win32",
            Self::MacOs => "macOS",
        }
    }
}

/// Detects the active operating system and desktop environment.
pub fn detect_desktop() -> DesktopKind {
    if cfg!(target_os = "windows") {
        return DesktopKind::Windows;
    }
    if cfg!(target_os = "macos") {
        return DesktopKind::MacOs;
    }
    if env::var("SteamDeck").is_ok() || env::var("GAMESCOPE_WAYLAND_DISPLAY").is_ok() {
        return DesktopKind::SteamOsGamescope;
    }
    if omarchy::is_omarchy() {
        return DesktopKind::OmarchyHyprland;
    }
    if env::var_os("HYPRLAND_INSTANCE_SIGNATURE").is_some() {
        return DesktopKind::Hyprland;
    }
    if env::var_os("SWAYSOCK").is_some() {
        return DesktopKind::Sway;
    }
    if env::var_os("WAYLAND_DISPLAY").is_some() {
        return DesktopKind::LinuxWayland;
    }
    DesktopKind::LinuxX11
}

/// Resolves the best active [`ThemePalette`] from Omarchy, Windows DWM, or `OpenMono` defaults.
pub fn resolve_theme(desktop: DesktopKind) -> ThemePalette {
    match desktop {
        DesktopKind::Windows => windows::load_windows_theme(),
        _ => omarchy::load_active_theme().unwrap_or_default(),
    }
}

/// Discovers all playable web worlds plus native Steam, Proton, Epic, Heroic, UE5, and Godot titles.
pub fn discover_all_worlds(desktop: DesktopKind) -> Vec<DiscoveredWorld> {
    let mut worlds = builtin_web_worlds();
    match desktop {
        DesktopKind::Windows => worlds.extend(windows::discover_windows_worlds()),
        DesktopKind::MacOs => {}
        _ => worlds.extend(linux::discover_linux_worlds()),
    }
    worlds
}

/// Detects the currently active application or running game across Hyprland, `/proc`, and Win32.
pub fn active_app_title(desktop: DesktopKind) -> Option<String> {
    match desktop {
        DesktopKind::OmarchyHyprland | DesktopKind::Hyprland => {
            if let Some(win) = omarchy::active_hyprland_window() {
                if !win.title.is_empty() {
                    return Some(format!("{} · {}", win.class, win.title));
                }
                return Some(win.class);
            }
            linux::detect_active_proc_game()
        }
        DesktopKind::Windows => windows::active_windows_app(),
        DesktopKind::MacOs => None,
        _ => linux::detect_active_proc_game(),
    }
}

/// Launches a world target using the optimal OS mechanism.
pub fn launch_world(desktop: DesktopKind, target: &str, mode: &str) -> Result<String, String> {
    match desktop {
        DesktopKind::Windows => windows::launch_on_windows(target, mode),
        DesktopKind::MacOs => {
            Command::new("open")
                .arg(target)
                .spawn()
                .map_err(|e| format!("macOS open failed: {e}"))?;
            Ok(format!("Opened {target} via macOS open"))
        }
        _ => linux::launch_on_linux(target, mode, true),
    }
}

/// Opens or toggles the translucent CAPSLOCK Overlay window on the current OS.
pub fn open_overlay(desktop: DesktopKind, port: u16, compact_hud: bool) -> Result<String, String> {
    let path = if compact_hud { "hud" } else { "overlay" };
    let url = format!("http://127.0.0.1:{port}/v1/{path}");
    match desktop {
        DesktopKind::OmarchyHyprland | DesktopKind::Hyprland => {
            let browser = linux::find_chromium_browser();
            if omarchy::toggle_hyprland_overlay(&url, browser.as_deref()) {
                return Ok(format!("Toggled Hyprland overlay ({url})"));
            }
            linux::launch_on_linux(&url, "chrome-app", false)
        }
        DesktopKind::Windows => windows::launch_on_windows(&url, "chrome-app"),
        DesktopKind::MacOs => {
            Command::new("open")
                .arg(&url)
                .spawn()
                .map_err(|e| format!("failed to open overlay: {e}"))?;
            Ok(format!("Opened {url}"))
        }
        _ => linux::launch_on_linux(&url, "chrome-app", false),
    }
}

/// Resolves the platform-appropriate CAPSLOCK config directory.
pub fn config_dir(desktop: DesktopKind) -> PathBuf {
    match desktop {
        DesktopKind::Windows => windows::windows_config_dir(),
        _ => linux::xdg_config_dir(),
    }
}

/// Appends a `capslock/0.1` portable JSONL timeline event to `~/.config/capslock/timeline.jsonl`
/// (or `%APPDATA%\Capslock\timeline.jsonl` on Windows).
pub fn append_timeline_event(desktop: DesktopKind, json_line: &str) -> Result<PathBuf, String> {
    let dir = config_dir(desktop);
    fs::create_dir_all(&dir).map_err(|e| format!("create config dir failed: {e}"))?;
    let path = dir.join("timeline.jsonl");
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| format!("open timeline failed: {e}"))?;
    writeln!(file, "{json_line}").map_err(|e| format!("write timeline failed: {e}"))?;
    Ok(path)
}
