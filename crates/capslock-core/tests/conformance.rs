//! End-to-end HTTP/1.1 framing and `capslock/0.1` cross-language conformance tests.

use std::fs;
use std::path::Path;
use std::sync::Mutex;

use capslock_core::bridge::{BridgeState, build_spec_response_bytes, handle_raw_http_bytes};
use capslock_core::json;
use capslock_core::protocol::{
    GhostReceipt, ThemePalette, builtin_web_worlds, validate_manifest_json,
};

fn send_raw_http(state: &Mutex<BridgeState>, cached_spec: &[u8], raw_req: &str) -> String {
    let bytes = handle_raw_http_bytes(raw_req.as_bytes(), state, cached_spec);
    String::from_utf8(bytes).expect("valid UTF-8 HTTP response")
}

#[test]
fn http_bridge_conformance_end_to_end() {
    let state = Mutex::new(BridgeState::new(
        "capslock-omarchy",
        "linux",
        1337,
        ThemePalette::openmono(),
        builtin_web_worlds(),
    ));
    let spec_bytes = build_spec_response_bytes(&state.lock().expect("lock"));

    // 1. OPTIONS preflight carries Private Network Access header
    let opt = send_raw_http(
        &state,
        &spec_bytes,
        "OPTIONS /v1/spec HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
    );
    assert!(opt.starts_with("HTTP/1.1 204 No Content"));
    assert!(opt.contains("Access-Control-Allow-Private-Network: true"));

    // 2. GET /v1/spec
    let spec = send_raw_http(
        &state,
        &spec_bytes,
        "GET /v1/spec HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
    );
    assert!(spec.contains("\"spec\":\"capslock/0.1\""));
    assert!(spec.contains("\"client\":\"capslock-omarchy\""));

    // 3. GET /v1/overlay, /v1/hud, /v1/theme.css, /v1/waybar, /v1/walker
    let overlay = send_raw_http(
        &state,
        &spec_bytes,
        "GET /v1/overlay HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
    );
    assert!(overlay.contains("CAPSLOCK Overlay"));
    let hud = send_raw_http(
        &state,
        &spec_bytes,
        "GET /v1/hud HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
    );
    assert!(hud.contains("CAPSLOCK HUD"));
    let waybar = send_raw_http(
        &state,
        &spec_bytes,
        "GET /v1/waybar HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
    );
    assert!(waybar.contains("\"class\":\"idle\""));
    let walker = send_raw_http(
        &state,
        &spec_bytes,
        "GET /v1/walker HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
    );
    assert!(walker.contains("Swingverse"));

    // 4. Register session + delta unchanged poll
    let session_body = r#"{"gameId":"swingverse","title":"Swingverse","tunables":[{"key":"gravity","value":1.0}]}"#;
    let session_req = format!(
        "POST /v1/live/session HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        session_body.len(),
        session_body
    );
    let sess = send_raw_http(&state, &spec_bytes, &session_req);
    assert!(sess.contains("\"version\":1"));

    let unchanged = send_raw_http(
        &state,
        &spec_bytes,
        "GET /v1/live/params?gameId=swingverse&sinceVersion=1 HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
    );
    assert!(unchanged.contains("{\"ok\":true,\"unchanged\":true}"));

    // 5. Finish run & verify SHA-256 GhostReceipt
    let run_body = r#"{"gameId":"swingverse","seed":"daily-2026","playerName":"alex","score":9850,"elapsedMs":41200,"checkpoints":[12000,25000,41200]}"#;
    let run_req = format!(
        "POST /v1/live/run HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        run_body.len(),
        run_body
    );
    let run_resp = send_raw_http(&state, &spec_bytes, &run_req);
    let (_, body) = run_resp.split_once("\r\n\r\n").expect("split http");
    let parsed = json::parse(body).expect("parse run response");
    let receipt =
        GhostReceipt::from_json(parsed.field("receipt").expect("receipt")).expect("receipt");
    assert!(receipt.verify());
}

#[test]
fn validates_all_spec_example_manifests() {
    let examples_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../spec/examples");
    let entries = fs::read_dir(&examples_dir).expect("read spec/examples");
    let mut validated = 0usize;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) == Some("json") {
            let raw = fs::read_to_string(&path).expect("read manifest");
            let manifest = validate_manifest_json(&raw)
                .unwrap_or_else(|e| panic!("manifest {} failed validation: {e}", path.display()));
            assert_eq!(manifest.spec, "capslock/0.1");
            validated += 1;
        }
    }
    assert!(
        validated >= 4,
        "expected at least 4 reference manifests, found {validated}"
    );
}

#[test]
fn overlay_html_includes_wai_aria_combobox_and_action_panel() {
    let html = capslock_core::overlay_ui::OVERLAY_HTML;
    assert!(html.contains(r#"role="combobox""#));
    assert!(html.contains("aria-activedescendant"));
    assert!(html.contains(r#"role="listbox""#));
    assert!(html.contains(r#"role="option""#));
    assert!(html.contains("scrollIntoView({ block: 'nearest' })"));
    assert!(html.contains("id=\"action-panel\""));
    assert!(html.contains("e.key === 'Home'"));
    assert!(html.contains("e.key === 'End'"));
}
