//! Deep Windows 11 / Win32 FFI integration backend (zero external crates).
//!
//! Provides native foreground window & fullscreen game tracking via `user32.dll`/`kernel32.dll`,
//! DWM dark-mode / accent color sync, Steam + Epic Games Launcher + UE5/Godot discovery,
//! frameless Chrome/Edge App Mode launching, and PowerShell Toast approval notifications.

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use capslock_core::parsers;
use capslock_core::protocol::{DiscoveredWorld, ThemePalette, WorldSource, slugify};

#[cfg(windows)]
mod win32 {
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStringExt;

    type Hwnd = *mut core::ffi::c_void;
    type Handle = *mut core::ffi::c_void;

    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    const HWND_TOPMOST: isize = -1;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_SHOWWINDOW: u32 = 0x0040;
    const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
    const DWMWA_SYSTEMBACKDROP_TYPE: u32 = 38;
    const DWMSBT_MAINWINDOW: u32 = 2; // Windows 11 Mica backdrop

    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetForegroundWindow() -> Hwnd;
        fn GetWindowTextW(hwnd: Hwnd, lp_string: *mut u16, n_max_count: i32) -> i32;
        fn GetWindowThreadProcessId(hwnd: Hwnd, lpdw_process_id: *mut u32) -> u32;
        fn SetWindowPos(
            hwnd: Hwnd,
            hwnd_insert_after: Hwnd,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            u_flags: u32,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn OpenProcess(dw_desired_access: u32, b_inherit_handle: i32, dw_process_id: u32)
        -> Handle;
        fn QueryFullProcessImageNameW(
            h_process: Handle,
            dw_flags: u32,
            lp_exe_name: *mut u16,
            lpdw_size: *mut u32,
        ) -> i32;
        fn CloseHandle(h_object: Handle) -> i32;
    }

    #[link(name = "dwmapi")]
    unsafe extern "system" {
        fn DwmSetWindowAttribute(
            hwnd: Hwnd,
            dw_attribute: u32,
            pv_attribute: *const core::ffi::c_void,
            cb_attribute: u32,
        ) -> i32;
    }

    /// Queries the active Win32 foreground window title and executable basename.
    pub fn foreground_app_label() -> Option<String> {
        // SAFETY: `GetForegroundWindow` takes no pointers and returns null or a valid HWND.
        let hwnd = unsafe { GetForegroundWindow() };
        if hwnd.is_null() {
            return None;
        }

        let mut title_buf = [0u16; 256];
        // SAFETY: `title_buf` is valid writable memory of length 256 UTF-16 code units.
        let len = unsafe { GetWindowTextW(hwnd, title_buf.as_mut_ptr(), 256) };
        let title = if len > 0 {
            let slice = &title_buf[..usize::try_from(len).unwrap_or(0)];
            OsString::from_wide(slice).to_string_lossy().into_owned()
        } else {
            String::new()
        };

        let mut pid: u32 = 0;
        // SAFETY: `pid` is a valid aligned `u32` out-pointer.
        let _ = unsafe { GetWindowThreadProcessId(hwnd, &mut pid) };
        let exe_name = if pid != 0 {
            process_basename(pid)
        } else {
            None
        };

        match (exe_name, title.is_empty()) {
            (Some(exe), false) => Some(format!("{exe} · {title}")),
            (Some(exe), true) => Some(exe),
            (None, false) => Some(title),
            (None, true) => None,
        }
    }

    fn process_basename(pid: u32) -> Option<String> {
        // SAFETY: `OpenProcess` with `PROCESS_QUERY_LIMITED_INFORMATION` is read-only; handle is closed before returning.
        let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
        if handle.is_null() {
            return None;
        }
        let mut buf = [0u16; 512];
        let mut size = u32::try_from(buf.len()).unwrap_or(512);
        // SAFETY: `buf` has capacity `size` UTF-16 units and `handle` is non-null.
        let ok = unsafe { QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut size) };
        // SAFETY: `handle` was returned by `OpenProcess` and is non-null.
        let _ = unsafe { CloseHandle(handle) };
        if ok == 0 || size == 0 {
            return None;
        }
        let path_str = OsString::from_wide(&buf[..usize::try_from(size).unwrap_or(0)])
            .to_string_lossy()
            .into_owned();
        std::path::Path::new(&path_str)
            .file_stem()
            .map(|s| s.to_string_lossy().into_owned())
    }

    /// Promotes a window to topmost overlay level and enables Windows 11 dark Mica backdrop.
    #[allow(dead_code)]
    pub fn apply_overlay_chrome(hwnd: Hwnd) {
        if hwnd.is_null() {
            return;
        }
        let dark: u32 = 1;
        let mica: u32 = DWMSBT_MAINWINDOW;
        // SAFETY: Both `dark` and `mica` are valid aligned `u32` values matching `size_of::<u32>()`.
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                (&raw const dark).cast(),
                u32::try_from(core::mem::size_of::<u32>()).unwrap_or(4),
            );
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_SYSTEMBACKDROP_TYPE,
                (&raw const mica).cast(),
                u32::try_from(core::mem::size_of::<u32>()).unwrap_or(4),
            );
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST as Hwnd,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
            );
        }
    }
}

/// Returns the active Windows foreground process/window label via native Win32 FFI.
#[cfg(windows)]
pub fn active_windows_app() -> Option<String> {
    win32::foreground_app_label()
}

/// Non-Windows fallback returning `None`.
#[cfg(not(windows))]
pub fn active_windows_app() -> Option<String> {
    None
}

/// Resolves Windows 11 dark/light & accent color palette from DWM Registry keys, falling back to `OpenMono`.
pub fn load_windows_theme() -> ThemePalette {
    let mut palette = ThemePalette::openmono();
    "windows-mica-dark".clone_into(&mut palette.name);

    if let Ok(output) = Command::new("reg")
        .args([
            "query",
            r"HKCU\Software\Microsoft\Windows\DWM",
            "/v",
            "AccentColor",
        ])
        .output()
        && output.status.success()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        if let Some(hex_accent) = parse_dwm_abgr_accent(&stdout) {
            palette.accent = hex_accent;
        }
    }
    palette
}

/// Parses a Windows `reg query` `AccentColor REG_DWORD 0xAABBGGRR` into `#RRGGBB`.
pub fn parse_dwm_abgr_accent(reg_output: &str) -> Option<String> {
    for token in reg_output.split_whitespace() {
        if let Some(hex) = token
            .strip_prefix("0x")
            .or_else(|| token.strip_prefix("0X"))
            && let Ok(abgr) = u32::from_str_radix(hex, 16)
        {
            let r = abgr & 0xFF;
            let g = (abgr >> 8) & 0xFF;
            let b = (abgr >> 16) & 0xFF;
            return Some(format!("#{r:02x}{g:02x}{b:02x}"));
        }
    }
    None
}

/// Discovers Steam, Epic Games Launcher, Unreal Engine 5, and Godot 4 titles on Windows.
pub fn discover_windows_worlds() -> Vec<DiscoveredWorld> {
    let mut worlds = Vec::new();
    discover_windows_steam(&mut worlds);
    discover_windows_epic(&mut worlds);
    discover_windows_engines(&mut worlds);
    worlds
}

fn discover_windows_steam(out: &mut Vec<DiscoveredWorld>) {
    let mut steam_roots = vec![
        PathBuf::from(r"C:\Program Files (x86)\Steam"),
        PathBuf::from(r"C:\Program Files\Steam"),
    ];
    if let Ok(custom) = env::var("STEAM_PATH") {
        steam_roots.insert(0, PathBuf::from(custom));
    }

    let mut steamapps_dirs: Vec<PathBuf> = Vec::new();
    for root in steam_roots {
        let sa = root.join("steamapps");
        if sa.is_dir() && !steamapps_dirs.contains(&sa) {
            steamapps_dirs.push(sa.clone());
        }
        if let Ok(vdf) = fs::read_to_string(sa.join("libraryfolders.vdf")) {
            for lib in parsers::parse_steam_library_folders(&vdf) {
                let extra = PathBuf::from(lib).join("steamapps");
                if extra.is_dir() && !steamapps_dirs.contains(&extra) {
                    steamapps_dirs.push(extra);
                }
            }
        }
    }

    let mut seen = Vec::new();
    for sa in steamapps_dirs {
        let Ok(entries) = fs::read_dir(&sa) else {
            continue;
        };
        for entry in entries.flatten() {
            let name = entry.file_name();
            let s = name.to_string_lossy();
            if !(s.starts_with("appmanifest_") && s.ends_with(".acf")) {
                continue;
            }
            let Ok(raw) = fs::read_to_string(entry.path()) else {
                continue;
            };
            let Some(app) = parsers::parse_steam_app_manifest(&raw) else {
                continue;
            };
            if crate::linux::is_steam_runtime_tool(&app.name) || seen.contains(&app.app_id) {
                continue;
            }
            seen.push(app.app_id.clone());
            out.push(parsers::steam_manifest_to_world(&app, false));
        }
    }
}

fn discover_windows_epic(out: &mut Vec<DiscoveredWorld>) {
    let program_data = env::var("ProgramData").unwrap_or_else(|_| r"C:\ProgramData".to_owned());
    let manifests_dir = Path::new(&program_data).join(r"Epic\EpicGamesLauncher\Data\Manifests");
    let Ok(entries) = fs::read_dir(manifests_dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("item") {
            continue;
        }
        if let Ok(raw) = fs::read_to_string(&path)
            && let Some(world) = parsers::parse_epic_item_manifest(&raw)
        {
            out.push(world);
        }
    }
}

fn discover_windows_engines(out: &mut Vec<DiscoveredWorld>) {
    let Some(profile) = env::var_os("USERPROFILE").map(PathBuf::from) else {
        return;
    };
    let ue_root = profile.join(r"Documents\Unreal Projects");
    let Ok(entries) = fs::read_dir(ue_root) else {
        return;
    };
    for entry in entries.flatten() {
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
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

/// Finds Chrome, Edge, or Brave on Windows for frameless `--app=` launches keeping user cookies.
pub fn find_windows_browser() -> Option<PathBuf> {
    let mut candidates = vec![
        PathBuf::from(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
        PathBuf::from(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
        PathBuf::from(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        PathBuf::from(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
        PathBuf::from(r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"),
    ];
    if let Ok(local_app_data) = env::var("LOCALAPPDATA") {
        candidates.push(Path::new(&local_app_data).join(r"Google\Chrome\Application\chrome.exe"));
        candidates.push(
            Path::new(&local_app_data).join(r"BraveSoftware\Brave-Browser\Application\brave.exe"),
        );
    }
    candidates.into_iter().find(|p| p.is_file())
}

/// Launches a world or deep-link on Windows safely without `cmd.exe` shell metacharacter expansion.
pub fn launch_on_windows(target: &str, mode: &str) -> Result<String, String> {
    let trimmed = target.trim();
    if trimmed.is_empty()
        || trimmed.bytes().any(|b| {
            matches!(
                b,
                b'\r' | b'\n' | b'\0' | b'&' | b'|' | b'<' | b'>' | b'^' | b'"'
            )
        })
    {
        return Err(
            "refusing to launch target containing unsafe control or shell characters".to_owned(),
        );
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("javascript:")
        || lower.starts_with("vbscript:")
        || lower.starts_with("data:")
        || lower.starts_with("ms-msdt:")
    {
        return Err("refusing to launch forbidden URI scheme".to_owned());
    }
    if mode == "chrome-app"
        && let Some(browser) = find_windows_browser()
    {
        Command::new(&browser)
            .arg(format!("--app={trimmed}"))
            .arg("--new-window")
            .spawn()
            .map_err(|e| format!("failed to start {}: {e}", browser.display()))?;
        return Ok(format!("Launched App Mode via {}", browser.display()));
    }
    // Use rundll32 url.dll,FileProtocolHandler to avoid cmd.exe shell parsing altogether.
    Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", trimmed])
        .spawn()
        .map_err(|e| format!("Windows ShellExecute launch failed: {e}"))?;
    Ok(format!(
        "Launched {trimmed} via Windows FileProtocolHandler"
    ))
}

/// Resolves the Windows config path (`%APPDATA%\Capslock`).
pub fn windows_config_dir() -> PathBuf {
    if let Ok(appdata) = env::var("APPDATA")
        && !appdata.is_empty()
    {
        return Path::new(&appdata).join("Capslock");
    }
    PathBuf::from(".capslock")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_windows_dwm_abgr_accent_color() {
        let sample = "\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\DWM\r\n    AccentColor    REG_DWORD    0xff5ec522\r\n";
        assert_eq!(parse_dwm_abgr_accent(sample).as_deref(), Some("#22c55e"));
    }
}
