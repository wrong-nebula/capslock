//! Native configuration & launcher manifest parsers (Valve VDF/ACF, Epic `.item`, Heroic, Omarchy `colors.toml`).

use std::collections::BTreeMap;

use crate::json;
use crate::protocol::{DiscoveredWorld, ThemePalette, WorldSource, slugify};

/// Parsed Steam `appmanifest_<appid>.acf` entry.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SteamAppManifest {
    /// Steam numeric `AppID` (e.g. `553850` for Helldivers 2).
    pub app_id: String,
    /// Display title.
    pub name: String,
    /// Relative install directory inside `steamapps/common/`.
    pub install_dir: String,
    /// Steam `StateFlags` bitmask (4 = fully installed).
    pub state_flags: u32,
}

/// Extracts all Steam library root paths from a Valve `libraryfolders.vdf` file.
pub fn parse_steam_library_folders(vdf: &str) -> Vec<String> {
    let mut paths = Vec::new();
    for line in vdf.lines() {
        let tokens = extract_quoted_tokens(line);
        if tokens.len() >= 2 && tokens[0].eq_ignore_ascii_case("path") {
            let unescaped = tokens[1].replace("\\\\", "\\");
            if !unescaped.is_empty() && !paths.contains(&unescaped) {
                paths.push(unescaped);
            }
        }
    }
    paths
}

/// Parses a Steam `appmanifest_<id>.acf` file into a [`SteamAppManifest`].
pub fn parse_steam_app_manifest(acf: &str) -> Option<SteamAppManifest> {
    let mut app_id = String::new();
    let mut name = String::new();
    let mut install_dir = String::new();
    let mut state_flags = 0u32;

    for line in acf.lines() {
        let tokens = extract_quoted_tokens(line);
        if tokens.len() < 2 {
            continue;
        }
        match tokens[0].to_ascii_lowercase().as_str() {
            "appid" => app_id.clone_from(&tokens[1]),
            "name" => name.clone_from(&tokens[1]),
            "installdir" => install_dir.clone_from(&tokens[1]),
            "stateflags" => {
                state_flags = tokens[1].parse().unwrap_or(0);
            }
            _ => {}
        }
    }

    if app_id.is_empty()
        || app_id.len() > 16
        || !app_id.bytes().all(|b| b.is_ascii_digit())
        || name.trim().is_empty()
    {
        return None;
    }
    Some(SteamAppManifest {
        app_id,
        name,
        install_dir,
        state_flags,
    })
}

/// Converts a [`SteamAppManifest`] into a unified [`DiscoveredWorld`].
pub fn steam_manifest_to_world(manifest: &SteamAppManifest, proton_hint: bool) -> DiscoveredWorld {
    let detail = if proton_hint {
        format!("Steam AppID {} · Proton/Linux", manifest.app_id)
    } else {
        format!("Steam AppID {}", manifest.app_id)
    };
    DiscoveredWorld {
        id: format!("steam-{}", manifest.app_id),
        name: manifest.name.clone(),
        source: WorldSource::Steam,
        launch_target: format!("steam://rungameid/{}", manifest.app_id),
        launch_mode: "deeplink".to_owned(),
        detail,
    }
}

/// Parses a Windows Epic Games Launcher `.item` manifest JSON into a [`DiscoveredWorld`].
pub fn parse_epic_item_manifest(raw: &str) -> Option<DiscoveredWorld> {
    let root = json::parse(raw).ok()?;
    let display_name = root.str_field("DisplayName")?.trim();
    let app_name = root.str_field("AppName")?.trim();
    if display_name.is_empty() || !is_safe_uri_token(app_name) {
        return None;
    }
    let catalog_ns = root
        .str_field("CatalogNamespace")
        .unwrap_or("default")
        .trim();
    let catalog_id = root.str_field("CatalogItemId").unwrap_or(app_name).trim();
    if !is_safe_uri_token(catalog_ns) || !is_safe_uri_token(catalog_id) {
        return None;
    }
    let uri = format!(
        "com.epicgames.launcher://apps/{catalog_ns}%3A{catalog_id}%3A{app_name}?action=launch&silent=true"
    );
    Some(DiscoveredWorld {
        id: format!("epic-{}", slugify(app_name)),
        name: display_name.to_owned(),
        source: WorldSource::Epic,
        launch_target: uri,
        launch_mode: "deeplink".to_owned(),
        detail: format!("Epic Games · {app_name}"),
    })
}

/// Parses Linux Heroic Games Launcher (`legendary/installed.json`) into [`DiscoveredWorld`] items.
pub fn parse_heroic_installed_json(raw: &str) -> Vec<DiscoveredWorld> {
    let Ok(root) = json::parse(raw) else {
        return Vec::new();
    };
    let Some(obj) = root.as_object() else {
        return Vec::new();
    };
    let mut worlds = Vec::new();
    for (app_name, entry) in obj {
        if !is_safe_uri_token(app_name) {
            continue;
        }
        let Some(title) = entry
            .str_field("title")
            .map(str::trim)
            .filter(|s| !s.is_empty())
        else {
            continue;
        };
        worlds.push(DiscoveredWorld {
            id: format!("heroic-{}", slugify(app_name)),
            name: title.to_owned(),
            source: WorldSource::Epic,
            launch_target: format!("heroic://launch/legendary/{app_name}"),
            launch_mode: "deeplink".to_owned(),
            detail: format!("Heroic / Legendary · {app_name}"),
        });
    }
    worlds
}

fn is_safe_uri_token(token: &str) -> bool {
    !token.is_empty()
        && token.len() <= 96
        && token != "."
        && token != ".."
        && !token.contains("..")
        && token
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'))
}

/// Parses an Omarchy theme `colors.toml` (e.g. `~/.config/omarchy/current/theme/colors.toml`)
/// into a CAPSLOCK [`ThemePalette`].
pub fn parse_omarchy_colors_toml(theme_name: &str, toml: &str) -> ThemePalette {
    let mut kv: BTreeMap<String, String> = BTreeMap::new();
    for raw_line in toml.lines() {
        let trimmed = raw_line.trim_start();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let Some((key_raw, val_raw)) = trimmed.split_once('=') else {
            continue;
        };
        let key = key_raw.trim().to_ascii_lowercase();
        if key.is_empty() || key.contains('#') {
            continue;
        }
        if let Some(hex) = parse_toml_color_value(val_raw.trim_start()) {
            kv.insert(key, hex);
        }
    }

    let mut palette = ThemePalette::openmono();
    palette.name = format!("omarchy/{theme_name}");

    if let Some(bg) = kv.get("background").or_else(|| kv.get("color0")) {
        palette.background.clone_from(bg);
    }
    if let Some(surface) = kv.get("selection_background").or_else(|| kv.get("color8")) {
        palette.surface.clone_from(surface);
    }
    if let Some(fg) = kv.get("foreground").or_else(|| kv.get("color7")) {
        palette.foreground.clone_from(fg);
    }
    if let Some(muted) = kv.get("color8").or_else(|| kv.get("cursor")) {
        palette.muted.clone_from(muted);
    }
    if let Some(accent) = kv
        .get("accent")
        .or_else(|| kv.get("color2"))
        .or_else(|| kv.get("color4"))
        .or_else(|| kv.get("cursor"))
    {
        palette.accent.clone_from(accent);
    }
    if let Some(warning) = kv.get("color3").or_else(|| kv.get("color11")) {
        palette.warning.clone_from(warning);
    }
    if let Some(border) = kv.get("color8").or_else(|| kv.get("accent")) {
        palette.border.clone_from(border);
    }

    palette
}

fn parse_toml_color_value(val: &str) -> Option<String> {
    let first = val.as_bytes().first().copied()?;
    let candidate = if first == b'"' || first == b'\'' {
        let quote = first as char;
        let rest = &val[1..];
        let end = rest.find(quote)?;
        rest[..end].trim()
    } else {
        // Bare unquoted value: stop before whitespace or trailing comment
        val.split_whitespace().next().unwrap_or("")
    };
    if is_hex_color(candidate) {
        Some(candidate.to_owned())
    } else {
        None
    }
}

fn extract_quoted_tokens(line: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut chars = line.chars().peekable();
    while let Some(ch) = chars.next() {
        if ch == '"' {
            let mut buf = String::new();
            let mut closed = false;
            while let Some(c) = chars.next() {
                if c == '\\' {
                    if let Some(next) = chars.next() {
                        buf.push(next);
                    }
                } else if c == '"' {
                    closed = true;
                    break;
                } else {
                    buf.push(c);
                }
            }
            if closed {
                tokens.push(buf);
            }
        }
    }
    tokens
}

fn is_hex_color(s: &str) -> bool {
    let bytes = s.as_bytes();
    bytes.len() == 7 && bytes[0] == b'#' && bytes[1..].iter().all(u8::is_ascii_hexdigit)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_steam_vdf_and_acf() {
        let vdf = r#"
        "libraryfolders"
        {
            "0"
            {
                "path"      "/home/player/.local/share/Steam"
            }
            "1"
            {
                "path"      "D:\\SteamLibrary"
            }
        }
        "#;
        let libs = parse_steam_library_folders(vdf);
        assert_eq!(
            libs,
            vec!["/home/player/.local/share/Steam", r"D:\SteamLibrary"]
        );

        let acf = r#"
        "AppState"
        {
            "appid"       "553850"
            "name"        "HELLDIVERS 2"
            "StateFlags"  "4"
            "installdir"  "Helldivers 2"
        }
        "#;
        let app = parse_steam_app_manifest(acf).expect("parse acf");
        assert_eq!(app.app_id, "553850");
        assert_eq!(app.name, "HELLDIVERS 2");
        assert_eq!(app.state_flags, 4);
    }

    #[test]
    fn parses_omarchy_colors_toml() {
        let toml = r##"
accent = "#7aa2f7"
cursor = "#c0caf5"
foreground = "#c0caf5"
background = "#1a1b26"
selection_background = "#283457"
color2 = "#9ece6a"
color3 = "#e0af68"
color8 = "#414868"
"##;
        let palette = parse_omarchy_colors_toml("tokyo-night", toml);
        assert_eq!(palette.name, "omarchy/tokyo-night");
        assert_eq!(palette.background, "#1a1b26");
        assert_eq!(palette.accent, "#7aa2f7");
        assert_eq!(palette.warning, "#e0af68");
    }

    #[test]
    fn parses_epic_and_heroic_manifests() {
        let epic = r#"{
            "DisplayName": "Fortnite",
            "AppName": "Fortnite",
            "CatalogNamespace": "fn",
            "CatalogItemId": "4fe75bbc5a674f4f9b356b5c90567da5"
        }"#;
        let world = parse_epic_item_manifest(epic).expect("epic world");
        assert_eq!(world.id, "epic-fortnite");
        assert!(
            world
                .launch_target
                .starts_with("com.epicgames.launcher://apps/")
        );

        let heroic = r#"{
            "Sugar": {"title": "Rocket League"}
        }"#;
        let h_worlds = parse_heroic_installed_json(heroic);
        assert_eq!(h_worlds.len(), 1);
        assert_eq!(h_worlds[0].name, "Rocket League");
    }
}
