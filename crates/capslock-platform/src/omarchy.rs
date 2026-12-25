//! Deep Omarchy (Arch Linux + Hyprland + Waybar + Walker) integration backend.
//!
//! Reads Omarchy's live theme (`colors.toml`), speaks Hyprland's native Unix socket IPC
//! (`$XDG_RUNTIME_DIR/hypr/$HYPRLAND_INSTANCE_SIGNATURE/.socket.sock`), and integrates
//! directly with Waybar, Walker, and `PipeWire`.

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use capslock_core::json;
use capslock_core::parsers;
use capslock_core::protocol::ThemePalette;

/// Active window metadata returned by Hyprland's `j/activewindow` IPC command.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HyprActiveWindow {
    /// Wayland `app_id` / `XWayland` class (e.g. `steam_app_553850`, `chrome-swingverse.app__-Default`).
    pub class: String,
    /// Window title.
    pub title: String,
    /// Whether the window is currently fullscreen.
    pub fullscreen: bool,
}

/// Returns `true` if the current environment appears to be an Omarchy installation.
pub fn is_omarchy() -> bool {
    if env::var_os("OMARCHY_PATH").is_some() {
        return true;
    }
    let Some(home) = home_dir() else {
        return false;
    };
    home.join(".config/omarchy").exists()
        || home.join(".local/share/omarchy").exists()
        || home.join(".local/state/omarchy").exists()
}

/// Resolves the active Omarchy theme directory (`~/.config/omarchy/current/theme` or
/// `~/.local/state/omarchy/current/theme`).
pub fn current_theme_dir() -> Option<PathBuf> {
    let home = home_dir()?;
    let candidates = [
        home.join(".config/omarchy/current/theme"),
        home.join(".local/state/omarchy/current/theme"),
    ];
    candidates.into_iter().find(|p| p.exists())
}

/// Loads and parses Omarchy's live `colors.toml` into a [`ThemePalette`].
pub fn load_active_theme() -> Option<ThemePalette> {
    let dir = current_theme_dir()?;
    let colors_path = dir.join("colors.toml");
    let raw = fs::read_to_string(&colors_path).ok()?;
    let resolved_name = fs::canonicalize(&dir)
        .ok()
        .and_then(|p| p.file_name().map(|n| n.to_string_lossy().into_owned()))
        .unwrap_or_else(|| "current".to_owned());
    Some(parsers::parse_omarchy_colors_toml(&resolved_name, &raw))
}

/// Resolves the active Hyprland control socket path (`.socket.sock`), if Hyprland is running.
pub fn hyprland_socket_path() -> Option<PathBuf> {
    let sig = env::var("HYPRLAND_INSTANCE_SIGNATURE").ok()?;
    if sig.is_empty() {
        return None;
    }
    let runtime_dir =
        env::var("XDG_RUNTIME_DIR").map_or_else(|_| PathBuf::from("/tmp"), PathBuf::from);
    let modern = runtime_dir.join("hypr").join(&sig).join(".socket.sock");
    if modern.exists() {
        return Some(modern);
    }
    let legacy = PathBuf::from("/tmp/hypr").join(&sig).join(".socket.sock");
    if legacy.exists() {
        return Some(legacy);
    }
    None
}

/// Sends a raw command over Hyprland's native Unix domain socket with zero subprocess overhead.
#[cfg(unix)]
pub fn hyprland_ipc(command: &str) -> Option<String> {
    use std::io::{Read, Write};
    use std::os::unix::net::UnixStream;
    use std::time::Duration;

    let path = hyprland_socket_path()?;
    let mut stream = UnixStream::connect(path).ok()?;
    let _ = stream.set_read_timeout(Some(Duration::from_millis(250)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(250)));
    stream.write_all(command.as_bytes()).ok()?;
    let mut response = String::new();
    let _ = stream.read_to_string(&mut response);
    Some(response)
}

/// Stub Hyprland IPC on non-Unix platforms (always returns `None`).
#[cfg(not(unix))]
pub fn hyprland_ipc(_command: &str) -> Option<String> {
    None
}

/// Queries the currently focused Hyprland window via `j/activewindow`.
pub fn active_hyprland_window() -> Option<HyprActiveWindow> {
    let raw = hyprland_ipc("j/activewindow")?;
    let parsed = json::parse(&raw).ok()?;
    let class = parsed.str_field("class").unwrap_or_default().to_owned();
    let title = parsed.str_field("title").unwrap_or_default().to_owned();
    if class.is_empty() && title.is_empty() {
        return None;
    }
    let fullscreen = parsed
        .i64_field("fullscreen")
        .map(|n| n > 0)
        .or_else(|| parsed.bool_field("fullscreen"))
        .unwrap_or(false);
    Some(HyprActiveWindow {
        class,
        title,
        fullscreen,
    })
}

/// Toggles the `special:capslock` Hyprland scratchpad workspace, or launches the overlay if absent.
pub fn toggle_hyprland_overlay(overlay_url: &str, browser_bin: Option<&Path>) -> bool {
    if hyprland_socket_path().is_none() {
        return false;
    }
    // Check if a capslock-overlay client already exists in Hyprland.
    if let Some(clients_raw) = hyprland_ipc("j/clients")
        && (clients_raw.contains("capslock-overlay")
            || clients_raw.contains("127.0.0.1__v1_overlay"))
    {
        return hyprland_ipc("dispatch togglespecialworkspace capslock").is_some();
    }
    let Some(browser) = browser_bin else {
        return false;
    };
    // Strictly validate overlay_url and single-quote browser path before handing to Hyprland exec.
    let url_safe = overlay_url.starts_with("http://127.0.0.1:")
        && overlay_url
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b':' | b'/' | b'.' | b'_' | b'-'));
    if !url_safe {
        return false;
    }
    let quoted_browser = shell_single_quote(&browser.to_string_lossy());
    let cmd = format!(
        "dispatch exec [float;pin;size 920 560;center] {quoted_browser} --app={overlay_url} --class=capslock-overlay"
    );
    hyprland_ipc(&cmd).is_some()
}

fn shell_single_quote(input: &str) -> String {
    format!("'{}'", input.replace('\'', "'\\''"))
}

/// Signals Waybar (`pkill -RTMIN+9 waybar`) to refresh the custom CAPSLOCK module immediately.
pub fn signal_waybar_refresh() {
    let _ = Command::new("pkill").args(["-RTMIN+9", "waybar"]).status();
}

/// Checks whether Omarchy's core companion tools (`hyprctl`, `waybar`, `walker`) exist in `PATH`.
pub fn detect_omarchy_tools() -> Vec<(&'static str, bool)> {
    [
        "hyprctl",
        "waybar",
        "walker",
        "omarchy-theme-set",
        "wpctl",
        "notify-send",
    ]
    .into_iter()
    .map(|bin| (bin, which_exists(bin)))
    .collect()
}

pub(crate) fn which_exists(bin: &str) -> bool {
    let Some(path_var) = env::var_os("PATH") else {
        return false;
    };
    env::split_paths(&path_var).any(|dir| {
        let candidate = dir.join(bin);
        candidate.is_file()
    })
}

pub(crate) fn home_dir() -> Option<PathBuf> {
    env::var_os("HOME")
        .map(PathBuf::from)
        .or_else(|| env::var_os("USERPROFILE").map(PathBuf::from))
}
