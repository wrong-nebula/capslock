//! CAPSLOCK cross-platform native daemon, overlay launcher, Waybar/Walker/PowerToys bridge, and CLI.

use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::io::{self, BufRead, Read, Write};
use std::net::TcpStream;
use std::process::ExitCode;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use capslock_core::bridge::{
    BridgeServer, BridgeState, build_spec_response_bytes, handle_raw_http_bytes, iso8601_now,
    route_request,
};
use capslock_core::json::{self, JsonValue};
use capslock_core::parsers;
use capslock_core::protocol::{
    BRIDGE_PORTS, DEFAULT_BRIDGE_PORT, GhostReceipt, PortalUri, SPEC_VERSION, ThemePalette, builtin_web_worlds,
    validate_manifest_json,
};
use capslock_platform::{
    DesktopKind, active_app_title, append_timeline_event, config_dir, detect_desktop,
    discover_all_worlds, launch_world, linux, omarchy, open_overlay, resolve_theme, windows,
};

fn main() -> ExitCode {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.is_empty() || matches!(args[0].as_str(), "-h" | "--help" | "help") {
        print_help();
        return ExitCode::SUCCESS;
    }

    let desktop = detect_desktop();
    let result = match args[0].as_str() {
        "daemon" => cmd_daemon(desktop, &args[1..]),
        "overlay" => cmd_open_ui(desktop, &args[1..], false),
        "hud" => cmd_open_ui(desktop, &args[1..], true),
        "status" => {
            cmd_status(desktop, &args[1..]);
            Ok(())
        }
        "discover" => {
            cmd_discover(desktop, &args[1..]);
            Ok(())
        }
        "launch" => cmd_launch(desktop, &args[1..]),
        "portal" => cmd_portal(desktop, &args[1..]),
        "approve" => cmd_approval_decision(desktop, &args[1..], true),
        "reject" => cmd_approval_decision(desktop, &args[1..], false),
        "mic-toggle" => cmd_mic_toggle(),
        "theme" => {
            cmd_theme(desktop, &args[1..]);
            Ok(())
        }
        "validate" => cmd_validate(&args[1..]),
        "receipt" => cmd_receipt(&args[1..]),
        "verify" => cmd_verify(&args[1..]),
        "stdio-bridge" => {
            cmd_stdio_bridge();
            Ok(())
        }
        "doctor" => {
            cmd_doctor(desktop);
            Ok(())
        }
        other => Err(format!(
            "unknown subcommand '{other}'. Run `capslock --help`."
        )),
    };

    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(msg) => {
            eprintln!("capslock: {msg}");
            ExitCode::FAILURE
        }
    }
}

fn print_help() {
    println!(
        "CAPSLOCK Cross-Platform Overlay & Open Standard ({SPEC_VERSION})
Native client for Omarchy, Linux, Windows, and macOS.

USAGE:
  capslock <COMMAND> [OPTIONS]

COMMANDS:
  daemon [--port 1337]         Run the local bridge (1337, or 4820 if taken) + live OS/theme watcher
  overlay [--port 1337]        Open or toggle the translucent CAPSLOCK Command Overlay
  hud [--port 1337]            Open or toggle the compact floating in-game HUD strip
  status [--json|--waybar|--walker] [--port 1337]
                               Query live bridge state (Waybar & Walker native feeds)
  discover [--json]            Scan Steam/Proton, Epic/Heroic, UE5, Godot, and web worlds
  launch <id-or-url>           Launch a world via Chrome App Mode, Steam, GameMode, or shell
  portal <capslock://...>      Handle a capslock:// universal portal URI
  approve <id> | reject <id>   Decide an AI agent proposal in the Human Approval Gate
  mic-toggle                   Toggle PipeWire party microphone mute
  theme [--css|--json]         Print resolved Omarchy / Windows DWM / OpenMono theme
  validate <manifest.json>     Validate a /.well-known/capslock.json manifest
  receipt <game> <seed> <player> <score> <ms> [cp1,cp2]
                               Generate an offline-verifiable SHA-256 Ghost Receipt
  verify <json-or-file>        Verify a SHA-256 Ghost Receipt
  doctor                       Run deep OS, Hyprland/Omarchy, Windows, and bridge diagnostics"
    );
}

/// The port given with `--port`, if any.
fn explicit_port(args: &[String]) -> Option<u16> {
    let mut i = 0;
    while i < args.len() {
        if args[i] == "--port"
            && let Some(val) = args.get(i + 1)
            && let Ok(port) = val.parse::<u16>()
        {
            return Some(port);
        }
        i += 1;
    }
    None
}

/// Where the running CAPSLOCK bridge is: `--port` if given, else the first known port that answers
/// as CAPSLOCK. Another program on 1337 is never mistaken for it.
fn client_port(args: &[String]) -> u16 {
    explicit_port(args).unwrap_or_else(|| running_bridge_port().unwrap_or(DEFAULT_BRIDGE_PORT))
}

fn running_bridge_port() -> Option<u16> {
    BRIDGE_PORTS.into_iter().find(|&port| {
        http_local_get(port, "/v1/spec").is_ok_and(|body| {
            json::parse(&body).is_ok_and(|spec| {
                spec.str_field("spec")
                    .is_some_and(|version| version.starts_with("capslock/"))
            })
        })
    })
}

fn cmd_daemon(desktop: DesktopKind, args: &[String]) -> Result<(), String> {
    let explicit = explicit_port(args);
    let ports = explicit.map_or_else(|| BRIDGE_PORTS.to_vec(), |port| vec![port]);
    let theme = resolve_theme(desktop);
    let catalog = discover_all_worlds(desktop);
    let world_count = catalog.len();

    let state = Arc::new(Mutex::new(BridgeState::new(
        desktop.client_name(),
        desktop.target_key(),
        ports[0],
        theme,
        catalog,
    )));

    let server = match explicit {
        Some(port) => BridgeServer::start(Arc::clone(&state), port),
        None => BridgeServer::start_on_first_free(&state, &ports),
    }
    .map_err(|e| format!("failed to start the local bridge on {ports:?}: {e}"))?;
    let bound = server.addr();

    eprintln!(
        "CAPSLOCK daemon ({}) listening on http://{bound} · {} worlds discovered",
        desktop.label(),
        world_count
    );

    let watcher_state = Arc::clone(&state);
    let _watcher = thread::Builder::new()
        .name("capslock-platform-watcher".to_owned())
        .spawn(move || {
            let mut last_approvals = 0usize;
            let mut tick = 0u64;
            loop {
                if let Some(app) = active_app_title(desktop) {
                    let mut guard = watcher_state.lock().expect("state lock poisoned");
                    if guard.frontmost_app != app {
                        guard.frontmost_app = app;
                    }
                }
                // Periodically refresh Omarchy / Windows theme tokens every 5s.
                if tick % 5 == 0 {
                    let latest_theme = resolve_theme(desktop);
                    let mut guard = watcher_state.lock().expect("state lock poisoned");
                    if guard.theme != latest_theme {
                        guard.theme = latest_theme;
                        if desktop == DesktopKind::OmarchyHyprland {
                            omarchy::signal_waybar_refresh();
                        }
                    }
                }
                let pending = watcher_state
                    .lock()
                    .expect("state lock poisoned")
                    .pending_approval_count();
                if pending != last_approvals {
                    if pending > last_approvals
                        && matches!(
                            desktop,
                            DesktopKind::OmarchyHyprland
                                | DesktopKind::Hyprland
                                | DesktopKind::Sway
                                | DesktopKind::LinuxWayland
                                | DesktopKind::LinuxX11
                        )
                    {
                        linux::send_desktop_notification(
                            "CAPSLOCK Human Approval Gate",
                            &format!("{pending} AI agent proposal(s) awaiting approval"),
                        );
                    }
                    if desktop == DesktopKind::OmarchyHyprland {
                        omarchy::signal_waybar_refresh();
                    }
                    last_approvals = pending;
                }
                tick = tick.wrapping_add(1);
                thread::sleep(Duration::from_secs(1));
            }
        });

    // Keep daemon alive until terminated by SIGINT/SIGTERM.
    loop {
        thread::sleep(Duration::from_secs(3600));
        let _ = server.requests_handled();
    }
}

fn cmd_open_ui(desktop: DesktopKind, args: &[String], compact_hud: bool) -> Result<(), String> {
    let port = client_port(args);
    let msg = open_overlay(desktop, port, compact_hud)?;
    println!("{msg}");
    Ok(())
}

fn cmd_status(desktop: DesktopKind, args: &[String]) {
    let port = client_port(args);
    let waybar = args.iter().any(|a| a == "--waybar");
    let walker = args.iter().any(|a| a == "--walker");
    let as_json = args.iter().any(|a| a == "--json");

    if waybar {
        if let Ok(body) = http_local_get(port, "/v1/waybar") {
            println!("{body}");
            return;
        }
        // Never crash Waybar when capslockd is stopped.
        println!(
            r#"{{"text":"⇪","tooltip":"CAPSLOCK daemon offline — click to start","class":"offline","percentage":0}}"#
        );
        return;
    }

    if walker {
        if let Ok(body) = http_local_get(port, "/v1/walker") {
            println!("{body}");
            return;
        }
        let worlds = discover_all_worlds(desktop);
        let state = BridgeState::new(
            desktop.client_name(),
            desktop.target_key(),
            port,
            resolve_theme(desktop),
            worlds,
        );
        println!("{}", state.walker_json());
        return;
    }

    if let Ok(body) = http_local_get(port, "/v1/state") {
        if as_json {
            println!("{body}");
        } else if let Ok(v) = json::parse(&body) {
            println!(
                "CAPSLOCK ({}) · Bridge 127.0.0.1:{port} ONLINE\nApp: {}\nTheme: {}\nParty: {}\nPending Approvals: {}",
                v.str_field("client").unwrap_or(desktop.client_name()),
                v.str_field("frontmostApp").unwrap_or("Desktop"),
                v.str_field("theme").unwrap_or("openmono"),
                v.str_field("partySummary").unwrap_or("Solo"),
                v.i64_field("pendingApprovals").unwrap_or(0)
            );
        } else {
            println!("{body}");
        }
    } else if as_json {
        println!(
            r#"{{"ok":false,"online":false,"client":"{}","port":{port}}}"#,
            desktop.client_name()
        );
    } else {
        println!(
            "CAPSLOCK ({}) · Bridge 127.0.0.1:{port} OFFLINE (start with `capslock daemon`)",
            desktop.label()
        );
    }
}

fn cmd_discover(desktop: DesktopKind, args: &[String]) {
    let as_json = args.iter().any(|a| a == "--json");
    let worlds = discover_all_worlds(desktop);
    if as_json {
        let mut root = BTreeMap::new();
        root.insert("ok".to_owned(), JsonValue::Bool(true));
        root.insert(
            "platform".to_owned(),
            JsonValue::String(desktop.label().to_owned()),
        );
        root.insert(
            "worlds".to_owned(),
            JsonValue::Array(
                worlds
                    .iter()
                    .map(capslock_core::DiscoveredWorld::to_json_value)
                    .collect(),
            ),
        );
        println!("{}", JsonValue::Object(root).to_compact_string());
        return;
    }
    println!("Discovered {} worlds on {}:", worlds.len(), desktop.label());
    for w in &worlds {
        println!(
            "  [{:<5}] {:<24} {} ({})",
            w.source.as_str(),
            w.id,
            w.name,
            w.detail
        );
    }
}

fn cmd_launch(desktop: DesktopKind, args: &[String]) -> Result<(), String> {
    let query = args
        .first()
        .ok_or_else(|| "usage: capslock launch <world-id-or-url>".to_owned())?;

    let worlds = discover_all_worlds(desktop);
    let (target, mode, label) = if let Some(w) = worlds
        .iter()
        .find(|w| w.id == *query || w.name.eq_ignore_ascii_case(query))
    {
        (
            w.launch_target.clone(),
            w.launch_mode.clone(),
            w.name.clone(),
        )
    } else if query.starts_with("https://") || query.starts_with("http://") {
        (query.clone(), "chrome-app".to_owned(), query.clone())
    } else {
        (query.clone(), "native".to_owned(), query.clone())
    };

    let msg = launch_world(desktop, &target, &mode)?;
    let mut evt = BTreeMap::new();
    evt.insert(
        "spec".to_owned(),
        JsonValue::String(SPEC_VERSION.to_owned()),
    );
    evt.insert("event".to_owned(), JsonValue::String("launch".to_owned()));
    evt.insert("target".to_owned(), JsonValue::String(label));
    evt.insert(
        "platform".to_owned(),
        JsonValue::String(desktop.client_name().to_owned()),
    );
    evt.insert("ts".to_owned(), JsonValue::String(iso8601_now()));
    let _ = append_timeline_event(desktop, &JsonValue::Object(evt).to_compact_string());
    println!("{msg}");
    Ok(())
}

fn cmd_portal(desktop: DesktopKind, args: &[String]) -> Result<(), String> {
    let raw = args
        .first()
        .ok_or_else(|| "usage: capslock portal <capslock://...>".to_owned())?;
    let uri = PortalUri::parse(raw).map_err(|e| e.to_string())?;
    match uri {
        PortalUri::Launch { world_id } => cmd_launch(desktop, &[world_id]),
        PortalUri::Join {
            world_id,
            room_id,
            seed,
            relay,
        } => {
            println!(
                "Joining world '{world_id}' room '{room_id}' (seed={seed:?}, relay={relay:?})"
            );
            cmd_launch(desktop, &[world_id])
        }
        PortalUri::Ghost {
            world_id,
            ghost_hash,
            seed,
        } => {
            println!("Launching ghost race for '{world_id}' against {ghost_hash} (seed={seed:?})");
            cmd_launch(desktop, &[world_id])
        }
        PortalUri::Agent {
            handle,
            agent_name,
            task,
        } => {
            let body = format!(
                r#"{{"from":"@{}","to":"@{handle}/{agent_name}","message":{}}}"#,
                "portal",
                json::quote_str(task.as_deref().unwrap_or("Portal agent handoff"))
            );
            let resp = http_local_post(client_port(&[]), "/v1/relay", &body)?;
            println!("{resp}");
            Ok(())
        }
    }
}

fn cmd_approval_decision(
    desktop: DesktopKind,
    args: &[String],
    approve: bool,
) -> Result<(), String> {
    let id = args
        .first()
        .ok_or_else(|| "usage: capslock approve|reject <approval-id>".to_owned())?;
    let port = client_port(args);
    let path = if approve {
        "/v1/approvals/approve"
    } else {
        "/v1/approvals/reject"
    };
    let payload = format!(r#"{{"id":{}}}"#, json::quote_str(id));
    let resp = http_local_post(port, path, &payload)?;
    if desktop == DesktopKind::OmarchyHyprland {
        omarchy::signal_waybar_refresh();
    }
    println!("{resp}");
    Ok(())
}

fn cmd_mic_toggle() -> Result<(), String> {
    if linux::toggle_pipewire_mic_mute() {
        println!("Toggled PipeWire microphone mute");
        Ok(())
    } else {
        Err("wpctl (PipeWire) not available on this host".to_owned())
    }
}

fn cmd_theme(desktop: DesktopKind, args: &[String]) {
    let palette = resolve_theme(desktop);
    if args.iter().any(|a| a == "--css") {
        print!("{}", palette.to_css());
    } else if args.iter().any(|a| a == "--json") {
        println!("{}", palette.to_json_value().to_compact_string());
    } else {
        println!(
            "Theme: {}\n  bg:      {}\n  surface: {}\n  fg:      {}\n  accent:  {}\n  warning: {}",
            palette.name,
            palette.background,
            palette.surface,
            palette.foreground,
            palette.accent,
            palette.warning
        );
    }
}

fn cmd_validate(args: &[String]) -> Result<(), String> {
    let path = args
        .first()
        .ok_or_else(|| "usage: capslock validate <manifest.json>".to_owned())?;
    let raw = fs::read_to_string(path).map_err(|e| format!("failed to read {path}: {e}"))?;
    let manifest = validate_manifest_json(&raw).map_err(|e| e.to_string())?;
    println!(
        "VALID {SPEC_VERSION} manifest: {} ({}) · mode={} · capabilities={} · actions={}",
        manifest.id,
        manifest.name,
        manifest.launch_mode,
        manifest.capabilities.len(),
        manifest.actions.len()
    );
    Ok(())
}

fn cmd_receipt(args: &[String]) -> Result<(), String> {
    if args.len() < 5 {
        return Err(
            "usage: capslock receipt <gameId> <seed> <player> <score> <elapsedMs> [cp1,cp2,...]"
                .to_owned(),
        );
    }
    let score: i64 = args[3]
        .parse()
        .map_err(|_| "invalid score integer".to_owned())?;
    let elapsed_ms: u64 = args[4]
        .parse()
        .map_err(|_| "invalid elapsedMs integer".to_owned())?;
    let checkpoints = args
        .get(5)
        .map(|s| {
            s.split(',')
                .filter(|p| !p.is_empty())
                .filter_map(|p| p.trim().parse::<u64>().ok())
                .collect()
        })
        .unwrap_or_default();
    let receipt = GhostReceipt::create(
        &args[0],
        &args[1],
        &args[2],
        score,
        elapsed_ms,
        checkpoints,
        iso8601_now(),
    );
    println!("{}", receipt.to_json_value().to_compact_string());
    Ok(())
}

fn cmd_verify(args: &[String]) -> Result<(), String> {
    let input = args
        .first()
        .ok_or_else(|| "usage: capslock verify <receipt-json-or-file>".to_owned())?;
    let raw = if input.trim_start().starts_with('{') {
        input.clone()
    } else {
        fs::read_to_string(input).map_err(|e| format!("failed to read {input}: {e}"))?
    };
    let parsed = json::parse(&raw).map_err(|e| e.to_string())?;
    let receipt = GhostReceipt::from_json(&parsed)
        .ok_or_else(|| "JSON missing required capslock/0.1 GhostReceipt fields".to_owned())?;
    if receipt.verify() {
        println!(
            "VERIFIED GhostReceipt: {} · {} · score={} · {}ms · {}",
            receipt.game_id, receipt.player, receipt.score, receipt.elapsed_ms, receipt.digest
        );
        Ok(())
    } else {
        Err(format!("INVALID GhostReceipt digest: {}", receipt.digest))
    }
}

fn cmd_doctor(desktop: DesktopKind) {
    let theme = resolve_theme(desktop);
    let worlds = discover_all_worlds(desktop);
    let bridge_port = running_bridge_port();

    println!("CAPSLOCK Doctor ({SPEC_VERSION})");
    println!("  Desktop:        {}", desktop.label());
    println!("  Client ID:      {}", desktop.client_name());
    println!("  Config Dir:     {}", config_dir(desktop).display());
    println!("  Active Theme:   {} (accent {})", theme.name, theme.accent);
    println!(
        "  Bridge:         {}",
        bridge_port.map_or_else(|| "OFFLINE".to_owned(), |port| format!("ONLINE on :{port}"))
    );
    println!("  Worlds Found:   {}", worlds.len());

    if desktop == DesktopKind::Windows {
        println!(
            "  App-Mode Browser: {}",
            windows::find_windows_browser()
                .map_or_else(|| "not found".to_owned(), |p| p.display().to_string())
        );
        println!(
            "  Foreground Win32: {}",
            windows::active_windows_app().unwrap_or_else(|| "unavailable".to_owned())
        );
    } else {
        let stack = linux::detect_gaming_stack();
        println!(
            "  Omarchy Theme:  {}",
            omarchy::current_theme_dir()
                .map_or_else(|| "not detected".to_owned(), |p| p.display().to_string())
        );
        println!(
            "  Hyprland IPC:   {}",
            omarchy::hyprland_socket_path()
                .map_or_else(|| "not running".to_owned(), |p| p.display().to_string())
        );
        println!(
            "  Gaming Stack:   gamemode={} mangohud={} gamescope={} pipewire={} notify-send={}",
            stack.gamemode, stack.mangohud, stack.gamescope, stack.pipewire, stack.notify_send
        );
        println!(
            "  App-Mode Browser: {}",
            linux::find_chromium_browser()
                .map_or_else(|| "not found".to_owned(), |p| p.display().to_string())
        );
        let tools = omarchy::detect_omarchy_tools();
        let summary: Vec<String> = tools
            .into_iter()
            .map(|(k, v)| format!("{k}={}", if v { "ok" } else { "missing" }))
            .collect();
        println!("  Omarchy Tools:  {}", summary.join(" "));
    }
}

/// Persistent NDJSON stdin/stdout harness for model-based and property-based testing (Tear).
fn cmd_stdio_bridge() {
    let mut state = Mutex::new(BridgeState::new(
        "capslock-omarchy",
        "linux",
        DEFAULT_BRIDGE_PORT,
        ThemePalette::openmono(),
        builtin_web_worlds(),
    ));
    let mut spec_bytes = build_spec_response_bytes(&state.lock().expect("lock poisoned"));
    let stdin = io::stdin();
    let mut stdout = io::stdout().lock();

    for line in stdin.lock().lines().map_while(Result::ok) {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let response = match json::parse(trimmed) {
            Ok(req) => eval_stdio_op(&req, &mut state, &mut spec_bytes),
            Err(e) => format!(
                r#"{{"ok":false,"error":{}}}"#,
                json::quote_str(&e.to_string())
            ),
        };
        if writeln!(stdout, "{response}").is_err() || stdout.flush().is_err() {
            break;
        }
    }
}

#[expect(
    clippy::too_many_lines,
    reason = "flat NDJSON test-harness op dispatch table"
)]
fn eval_stdio_op(
    req: &JsonValue,
    state: &mut Mutex<BridgeState>,
    spec_bytes: &mut Vec<u8>,
) -> String {
    match req.str_field("op").unwrap_or_default() {
        "reset" => {
            *state = Mutex::new(BridgeState::new(
                "capslock-omarchy",
                "linux",
                DEFAULT_BRIDGE_PORT,
                ThemePalette::openmono(),
                builtin_web_worlds(),
            ));
            *spec_bytes = build_spec_response_bytes(state.get_mut().expect("lock poisoned"));
            r#"{"ok":true}"#.to_owned()
        }
        "http" => {
            let method = req.str_field("method").unwrap_or("GET");
            let target = req.str_field("target").unwrap_or("/v1/spec");
            let body = req.str_field("body").unwrap_or("");
            let raw = route_request(method, target, body, state, spec_bytes);
            let text = String::from_utf8_lossy(&raw);
            let (head, resp_body) = text.split_once("\r\n\r\n").unwrap_or((&text, ""));
            let status = head
                .lines()
                .next()
                .and_then(|l| l.split_whitespace().nth(1))
                .and_then(|s| s.parse::<u16>().ok())
                .unwrap_or(500);
            let mut m = BTreeMap::new();
            m.insert("ok".to_owned(), JsonValue::Bool(true));
            m.insert("status".to_owned(), JsonValue::Number(f64::from(status)));
            m.insert("body".to_owned(), JsonValue::String(resp_body.to_owned()));
            JsonValue::Object(m).to_compact_string()
        }
        "validate_manifest" => {
            let raw = req.str_field("raw").unwrap_or("");
            let mut m = BTreeMap::new();
            match validate_manifest_json(raw) {
                Ok(manifest) => {
                    m.insert("ok".to_owned(), JsonValue::Bool(true));
                    m.insert("id".to_owned(), JsonValue::String(manifest.id));
                }
                Err(e) => {
                    m.insert("ok".to_owned(), JsonValue::Bool(false));
                    m.insert("error".to_owned(), JsonValue::String(e.to_string()));
                }
            }
            JsonValue::Object(m).to_compact_string()
        }
        "parse_portal" => {
            let raw = req.str_field("uri").unwrap_or("");
            let mut m = BTreeMap::new();
            match PortalUri::parse(raw) {
                Ok(_) => m.insert("ok".to_owned(), JsonValue::Bool(true)),
                Err(e) => {
                    m.insert("ok".to_owned(), JsonValue::Bool(false));
                    m.insert("error".to_owned(), JsonValue::String(e.to_string()))
                }
            };
            JsonValue::Object(m).to_compact_string()
        }
        "parse_omarchy_toml" => {
            let name = req.str_field("name").unwrap_or("test");
            let raw = req.str_field("raw").unwrap_or("");
            let palette = parsers::parse_omarchy_colors_toml(name, raw);
            if req.bool_field("css").unwrap_or(false) {
                let mut m = BTreeMap::new();
                m.insert("css".to_owned(), JsonValue::String(palette.to_css()));
                JsonValue::Object(m).to_compact_string()
            } else {
                palette.to_json_value().to_compact_string()
            }
        }
        "parse_steam_vdf" => {
            let raw = req.str_field("raw").unwrap_or("");
            let libs = parsers::parse_steam_library_folders(raw);
            let mut m = BTreeMap::new();
            m.insert(
                "paths".to_owned(),
                JsonValue::Array(libs.into_iter().map(JsonValue::String).collect()),
            );
            JsonValue::Object(m).to_compact_string()
        }
        "raw_http" => {
            let raw_req = req.str_field("raw").unwrap_or("");
            let raw_resp = handle_raw_http_bytes(raw_req.as_bytes(), state, spec_bytes);
            let text = String::from_utf8_lossy(&raw_resp);
            let (head, resp_body) = text.split_once("\r\n\r\n").unwrap_or((&text, ""));
            let status = head
                .lines()
                .next()
                .and_then(|l| l.split_whitespace().nth(1))
                .and_then(|s| s.parse::<u16>().ok())
                .unwrap_or(500);
            let mut m = BTreeMap::new();
            m.insert("ok".to_owned(), JsonValue::Bool(true));
            m.insert("status".to_owned(), JsonValue::Number(f64::from(status)));
            m.insert("headers".to_owned(), JsonValue::String(head.to_owned()));
            m.insert("body".to_owned(), JsonValue::String(resp_body.to_owned()));
            JsonValue::Object(m).to_compact_string()
        }
        "parse_steam_acf" => {
            let raw = req.str_field("raw").unwrap_or("");
            let ok = parsers::parse_steam_app_manifest(raw).is_some();
            format!(r#"{{"ok":{ok}}}"#)
        }
        "parse_epic_item" => {
            let raw = req.str_field("raw").unwrap_or("");
            let ok = parsers::parse_epic_item_manifest(raw).is_some();
            format!(r#"{{"ok":{ok}}}"#)
        }
        "parse_heroic" => {
            let raw = req.str_field("raw").unwrap_or("");
            let count = parsers::parse_heroic_installed_json(raw).len();
            format!(r#"{{"count":{count}}}"#)
        }
        "verify_receipt" => {
            let valid = req
                .field("receipt")
                .and_then(GhostReceipt::from_json)
                .is_some_and(|r| r.verify());
            format!(r#"{{"ok":{valid}}}"#)
        }
        "json_roundtrip" => {
            let raw = req.str_field("raw").unwrap_or("");
            let mut m = BTreeMap::new();
            match json::parse(raw) {
                Ok(val) => {
                    let encoded = val.to_compact_string();
                    let reparsed = json::parse(&encoded).ok();
                    m.insert(
                        "ok".to_owned(),
                        JsonValue::Bool(reparsed.as_ref() == Some(&val)),
                    );
                    m.insert("encoded".to_owned(), JsonValue::String(encoded));
                }
                Err(e) => {
                    m.insert("ok".to_owned(), JsonValue::Bool(false));
                    m.insert("error".to_owned(), JsonValue::String(e.to_string()));
                }
            }
            JsonValue::Object(m).to_compact_string()
        }
        _ => r#"{"ok":false,"error":"unknown op"}"#.to_owned(),
    }
}

fn http_local_get(port: u16, path: &str) -> Result<String, String> {
    let mut stream = TcpStream::connect(("127.0.0.1", port))
        .map_err(|e| format!("bridge 127.0.0.1:{port} unreachable: {e}"))?;
    let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));
    let req = format!("GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n");
    stream
        .write_all(req.as_bytes())
        .map_err(|e| format!("write failed: {e}"))?;
    let mut raw = String::new();
    let _ = stream.read_to_string(&mut raw);
    let (_, body) = raw
        .split_once("\r\n\r\n")
        .ok_or_else(|| "invalid HTTP response from local bridge".to_owned())?;
    Ok(body.to_owned())
}

fn http_local_post(port: u16, path: &str, body: &str) -> Result<String, String> {
    let mut stream = TcpStream::connect(("127.0.0.1", port))
        .map_err(|e| format!("bridge 127.0.0.1:{port} unreachable: {e}"))?;
    let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));
    let len = body.len();
    let req = format!(
        "POST {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nContent-Type: application/json\r\nContent-Length: {len}\r\nConnection: close\r\n\r\n{body}"
    );
    stream
        .write_all(req.as_bytes())
        .map_err(|e| format!("write failed: {e}"))?;
    let mut raw = String::new();
    let _ = stream.read_to_string(&mut raw);
    let (_, resp_body) = raw
        .split_once("\r\n\r\n")
        .ok_or_else(|| "invalid HTTP response from local bridge".to_owned())?;
    Ok(resp_body.to_owned())
}
