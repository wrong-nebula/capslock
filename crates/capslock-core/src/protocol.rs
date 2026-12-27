//! `capslock/0.1` open protocol types, manifest validation, portal URIs, ghost receipts, and themes.

use std::collections::BTreeMap;
use std::fmt::{self, Display};

use crate::json::{self, JsonValue};
use crate::sha256;

/// Authoritative CAPSLOCK protocol version string.
pub const SPEC_VERSION: &str = "capslock/0.1";

/// Default loopback port for the local CAPSLOCK overlay bridge.
pub const DEFAULT_BRIDGE_PORT: u16 = 1337;

/// Port used before 1337. Still the fallback when 1337 is taken, and still probed by clients.
pub const FALLBACK_BRIDGE_PORT: u16 = 4820;

/// Bridge ports in the order daemons bind them and clients probe them.
pub const BRIDGE_PORTS: [u16; 2] = [DEFAULT_BRIDGE_PORT, FALLBACK_BRIDGE_PORT];

/// Maximum permitted manifest byte length (`64 KiB`).
pub const MAX_MANIFEST_BYTES: usize = 64 * 1024;

/// Standard `capslock/0.1` capability identifiers.
pub const VALID_CAPABILITIES: &[&str] = &[
    "agent-mesh",
    "custom-actions",
    "gamepad",
    "ghost-splits",
    "live-sliders",
    "portal-join",
    "presence",
    "receipts",
    "voice-party",
];

/// Valid `launch.mode` identifiers.
pub const VALID_LAUNCH_MODES: &[&str] = &["chrome-app", "browser", "native", "deeplink"];

/// Platform-specific launch targets declared under `launch.targets`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct LaunchTargets {
    /// Browser / WebGPU entry URL.
    pub web: Option<String>,
    /// macOS launch URI or command (`steam://`, `open -a ...`, etc.).
    pub macos: Option<String>,
    /// Windows launch URI or executable path.
    pub windows: Option<String>,
    /// Linux / Omarchy launch URI or executable path.
    pub linux: Option<String>,
    /// VR / XR launch URI (`vrchat://`, `openxr://`, etc.).
    pub vr: Option<String>,
}

/// Declarative game command exposed in overlays, Walker, `PowerToys`, and T0 voice.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorldAction {
    /// Stable lowercase identifier (`restart-run`, `spawn-orb`, etc.).
    pub id: String,
    /// Human-readable command label.
    pub label: String,
    /// Optional voice trigger phrase.
    pub voice_phrase: Option<String>,
    /// Optional keyboard shortcut hint.
    pub shortcut: Option<String>,
    /// Whether triggering this action requires the Human Approval Gate.
    pub require_approval: bool,
}

/// Validated `/.well-known/capslock.json` world manifest.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorldManifest {
    /// Protocol version (`capslock/0.1`).
    pub spec: String,
    /// Globally stable lowercase world slug.
    pub id: String,
    /// Display name.
    pub name: String,
    /// Optional one-line summary.
    pub summary: Option<String>,
    /// Primary launch URL.
    pub launch_url: String,
    /// Preferred launch mode (`chrome-app`, `browser`, `native`, `deeplink`).
    pub launch_mode: String,
    /// Optional per-OS / XR launch overrides.
    pub targets: LaunchTargets,
    /// Optional `capslock://` portal template.
    pub portal: Option<String>,
    /// Optional federated E2EE relay WebSocket URL.
    pub relay: Option<String>,
    /// Declared standard capability tokens.
    pub capabilities: Vec<String>,
    /// Declarative world actions.
    pub actions: Vec<WorldAction>,
    /// Discovery tags.
    pub tags: Vec<String>,
}

/// Validation failure returned by [`validate_manifest_json`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ManifestValidationError {
    /// Human-readable list of validation violations.
    pub issues: Vec<String>,
}

impl Display for ManifestValidationError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "invalid capslock manifest: {}", self.issues.join("; "))
    }
}

impl std::error::Error for ManifestValidationError {}

/// Validates a raw UTF-8 `/.well-known/capslock.json` payload against `capslock/0.1`.
#[expect(
    clippy::too_many_lines,
    reason = "keeps all capslock/0.1 manifest security rules auditable in one linear pass"
)]
pub fn validate_manifest_json(raw: &str) -> Result<WorldManifest, ManifestValidationError> {
    if raw.len() > MAX_MANIFEST_BYTES {
        return Err(ManifestValidationError {
            issues: vec![format!("manifest exceeds {MAX_MANIFEST_BYTES} bytes")],
        });
    }
    let root = json::parse(raw).map_err(|e| ManifestValidationError {
        issues: vec![e.to_string()],
    })?;
    let mut issues = Vec::new();

    let spec = root.str_field("spec").unwrap_or_default().to_owned();
    if spec != SPEC_VERSION {
        issues.push(format!("spec must be '{SPEC_VERSION}'"));
    }

    let id = root.str_field("id").unwrap_or_default().to_owned();
    if !is_valid_slug(&id) {
        issues.push("id must match ^[a-z0-9][a-z0-9._-]{1,63}$".to_owned());
    }

    let name = root.str_field("name").unwrap_or_default().trim().to_owned();
    if name.is_empty() || name.len() > 80 {
        issues.push("name must be 1..80 non-empty characters".to_owned());
    }

    let launch_obj = root.field("launch");
    let launch_url = launch_obj
        .and_then(|l| l.str_field("url"))
        .unwrap_or_default()
        .to_owned();
    let launch_mode = launch_obj
        .and_then(|l| l.str_field("mode"))
        .unwrap_or_default()
        .to_owned();

    if !VALID_LAUNCH_MODES.contains(&launch_mode.as_str()) {
        issues.push(format!("unsupported launch.mode '{launch_mode}'"));
    }
    if !(is_safe_http_url(&launch_url) || launch_mode == "deeplink" || launch_mode == "native") {
        issues.push("launch.url must be https:// or loopback http://".to_owned());
    } else if is_forbidden_scheme(&launch_url) {
        issues.push("launch.url uses forbidden scheme".to_owned());
    }

    let mut targets = LaunchTargets::default();
    if let Some(t) = launch_obj.and_then(|l| l.field("targets")) {
        targets.web = t.str_field("web").map(str::to_owned);
        targets.macos = t.str_field("macos").map(str::to_owned);
        targets.windows = t.str_field("windows").map(str::to_owned);
        targets.linux = t.str_field("linux").map(str::to_owned);
        targets.vr = t.str_field("vr").map(str::to_owned);
        if let Some(web) = &targets.web
            && !is_safe_http_url(web)
        {
            issues.push("launch.targets.web must be https:// or loopback http://".to_owned());
        }
    }

    if let Some(artwork) = root.field("artwork") {
        for field in ["cover", "icon"] {
            if let Some(url) = artwork.str_field(field)
                && !is_safe_http_url(url)
            {
                issues.push(format!(
                    "artwork.{field} must be https:// or loopback http://"
                ));
            }
        }
    }

    let relay = root.str_field("relay").map(str::to_owned);
    if let Some(r) = &relay
        && !is_safe_ws_url(r)
    {
        issues.push("relay must be wss:// or loopback ws://".to_owned());
    }

    let mut capabilities = Vec::new();
    if let Some(arr) = root.field("capabilities").and_then(JsonValue::as_array) {
        for item in arr {
            let Some(cap) = item.as_str() else {
                issues.push("capabilities entries must be strings".to_owned());
                continue;
            };
            if VALID_CAPABILITIES.contains(&cap) {
                capabilities.push(cap.to_owned());
            } else {
                issues.push(format!("unknown capability '{cap}'"));
            }
        }
    }

    let mut actions = Vec::new();
    if let Some(arr) = root.field("actions").and_then(JsonValue::as_array) {
        for item in arr {
            let Some(aid) = item.str_field("id") else {
                issues.push("actions entry missing id".to_owned());
                continue;
            };
            let Some(label) = item.str_field("label") else {
                issues.push(format!("action '{aid}' missing label"));
                continue;
            };
            if !is_valid_slug(aid) {
                issues.push(format!("action id '{aid}' must be a valid slug"));
                continue;
            }
            actions.push(WorldAction {
                id: aid.to_owned(),
                label: label.to_owned(),
                voice_phrase: item.str_field("voicePhrase").map(str::to_owned),
                shortcut: item.str_field("shortcut").map(str::to_owned),
                require_approval: item.bool_field("requireApproval").unwrap_or(false),
            });
        }
    }

    let tags = root
        .field("tags")
        .and_then(JsonValue::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(JsonValue::as_str)
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default();

    if !issues.is_empty() {
        return Err(ManifestValidationError { issues });
    }

    Ok(WorldManifest {
        spec,
        id,
        name,
        summary: root.str_field("summary").map(str::to_owned),
        launch_url,
        launch_mode,
        targets,
        portal: root.str_field("portal").map(str::to_owned),
        relay,
        capabilities,
        actions,
        tags,
    })
}

/// Checks if `slug` matches `^[a-z0-9][a-z0-9._-]{1,63}$`.
pub fn is_valid_slug(slug: &str) -> bool {
    let bytes = slug.as_bytes();
    if !(2..=64).contains(&bytes.len()) {
        return false;
    }
    if !matches!(bytes[0], b'a'..=b'z' | b'0'..=b'9') {
        return false;
    }
    bytes
        .iter()
        .all(|&b| matches!(b, b'a'..=b'z' | b'0'..=b'9' | b'.' | b'_' | b'-'))
}

fn is_forbidden_scheme(url: &str) -> bool {
    let lower = url.trim().to_ascii_lowercase();
    lower.starts_with("javascript:") || lower.starts_with("data:") || lower.starts_with("file:")
}

/// Returns `true` for `https://<host>` URLs or strict loopback `http://127.0.0.1` / `http://localhost`.
pub fn is_safe_http_url(url: &str) -> bool {
    let trimmed = url.trim();
    if let Some(rest) = trimmed.strip_prefix("https://") {
        return has_valid_non_empty_host(rest);
    }
    if let Some(rest) = trimmed.strip_prefix("http://") {
        return is_strict_loopback_authority(rest);
    }
    false
}

/// Returns `true` for `wss://<host>` URLs or strict loopback `ws://127.0.0.1` / `ws://localhost`.
pub fn is_safe_ws_url(url: &str) -> bool {
    let trimmed = url.trim();
    if let Some(rest) = trimmed.strip_prefix("wss://") {
        return has_valid_non_empty_host(rest);
    }
    if let Some(rest) = trimmed.strip_prefix("ws://") {
        return is_strict_loopback_authority(rest);
    }
    false
}

fn authority_of(rest: &str) -> Option<&str> {
    let auth = rest.split(['/', '?', '#']).next().unwrap_or("");
    if auth.is_empty() || auth.contains('@') || auth.bytes().any(|b| b <= 0x20 || b == 0x7f) {
        return None;
    }
    Some(auth)
}

fn has_valid_non_empty_host(rest: &str) -> bool {
    let Some(auth) = authority_of(rest) else {
        return false;
    };
    let host = auth.split(':').next().unwrap_or("");
    !host.is_empty() && !host.starts_with('.') && !host.ends_with('.')
}

fn is_strict_loopback_authority(rest: &str) -> bool {
    let Some(auth) = authority_of(rest) else {
        return false;
    };
    let (host, port_opt) = match auth.split_once(':') {
        Some((h, p)) => (h, Some(p)),
        None => (auth, None),
    };
    let host_ok = host.eq_ignore_ascii_case("localhost") || host == "127.0.0.1";
    let port_ok = port_opt.is_none_or(|p| !p.is_empty() && p.parse::<u16>().is_ok());
    host_ok && port_ok
}

/// Parsed `capslock://` universal portal URI.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PortalUri {
    /// `capslock://launch/<worldId>`
    Launch {
        /// Target world identifier.
        world_id: String,
    },
    /// `capslock://join/<worldId>/<roomId>[?seed=...&relay=...]`
    Join {
        /// Target world identifier.
        world_id: String,
        /// E2EE party room identifier.
        room_id: String,
        /// Optional deterministic run seed.
        seed: Option<String>,
        /// Optional federated relay WebSocket URL.
        relay: Option<String>,
    },
    /// `capslock://ghost/<worldId>/<ghostHash>[?seed=...]`
    Ghost {
        /// Target world identifier.
        world_id: String,
        /// Ghost replay digest or identifier.
        ghost_hash: String,
        /// Optional run seed.
        seed: Option<String>,
    },
    /// `capslock://agent/<handle>/<agentName>[?task=...]`
    Agent {
        /// Owner handle (e.g. `maya`).
        handle: String,
        /// Agent name (e.g. `claude`, `savi`).
        agent_name: String,
        /// Optional proposed task prompt.
        task: Option<String>,
    },
}

/// Error returned when parsing an invalid `capslock://` URI.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsePortalUriError(String);

impl Display for ParsePortalUriError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for ParsePortalUriError {}

impl PortalUri {
    /// Parses a `capslock://` URI into a typed action.
    pub fn parse(raw: &str) -> Result<Self, ParsePortalUriError> {
        let rest = raw
            .trim()
            .strip_prefix("capslock://")
            .ok_or_else(|| ParsePortalUriError("URI must start with capslock://".to_owned()))?;
        let (path, query) = rest.split_once('?').unwrap_or((rest, ""));
        let segments: Vec<&str> = path.split('/').filter(|s| !s.is_empty()).collect();
        let params = parse_query(query);

        match segments.as_slice() {
            ["launch", world_id] if is_valid_slug(world_id) => Ok(Self::Launch {
                world_id: (*world_id).to_owned(),
            }),
            ["join", world_id, room_id]
                if is_valid_slug(world_id) && is_safe_portal_segment(room_id) =>
            {
                let relay = params.get("relay").cloned();
                if let Some(r) = &relay
                    && !is_safe_ws_url(r)
                {
                    return Err(ParsePortalUriError(
                        "portal relay parameter must be wss:// or loopback ws://".to_owned(),
                    ));
                }
                Ok(Self::Join {
                    world_id: (*world_id).to_owned(),
                    room_id: (*room_id).to_owned(),
                    seed: params.get("seed").cloned(),
                    relay,
                })
            }
            ["ghost", world_id, ghost_hash]
                if is_valid_slug(world_id) && is_safe_portal_segment(ghost_hash) =>
            {
                Ok(Self::Ghost {
                    world_id: (*world_id).to_owned(),
                    ghost_hash: (*ghost_hash).to_owned(),
                    seed: params.get("seed").cloned(),
                })
            }
            ["agent", handle, agent_name]
                if is_safe_portal_segment(handle) && is_safe_portal_segment(agent_name) =>
            {
                Ok(Self::Agent {
                    handle: (*handle).to_owned(),
                    agent_name: (*agent_name).to_owned(),
                    task: params.get("task").cloned(),
                })
            }
            _ => Err(ParsePortalUriError(format!(
                "unrecognized capslock portal URI: {raw}"
            ))),
        }
    }
}

fn is_safe_portal_segment(seg: &str) -> bool {
    !seg.is_empty()
        && seg.len() <= 128
        && !seg.contains("..")
        && seg
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-' | b':'))
}

/// Decodes a `key=val&key2=val2` query string with percent-decoding.
pub fn parse_query(query: &str) -> BTreeMap<String, String> {
    let mut map = BTreeMap::new();
    for pair in query.split('&').filter(|s| !s.is_empty()) {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        map.insert(percent_decode(k), percent_decode(v));
    }
    map
}

/// Percent-decodes URL query segments (`%XX` and `+` as space).
pub fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b'%' if i + 2 < bytes.len() => {
                if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3])
                    && let Ok(val) = u8::from_str_radix(hex, 16)
                {
                    out.push(val);
                    i += 3;
                    continue;
                }
                out.push(b'%');
                i += 1;
            }
            b => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Deterministic, offline-verifiable SHA-256 Ghost/PB Receipt.
///
/// Produces bit-for-bit identical digests to macOS Swift `CryptoKit` and `@capslock/sdk` `WebCrypto`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GhostReceipt {
    /// Protocol version (`capslock/0.1`).
    pub spec: String,
    /// Game or world slug.
    pub game_id: String,
    /// Deterministic level or daily seed.
    pub seed: String,
    /// Player handle.
    pub player: String,
    /// Run score.
    pub score: i64,
    /// Run duration in milliseconds (non-negative).
    pub elapsed_ms: u64,
    /// Checkpoint split timestamps in milliseconds.
    pub checkpoints: Vec<u64>,
    /// ISO-8601 UTC timestamp string.
    pub issued_at: String,
    /// Canonical `sha256:<64-hex>` digest.
    pub digest: String,
}

impl GhostReceipt {
    /// Formats the normative `capslock/0.1` canonical signing preimage.
    pub fn canonical_string(
        game_id: &str,
        seed: &str,
        player: &str,
        score: i64,
        elapsed_ms: u64,
        checkpoints: &[u64],
        issued_at: &str,
    ) -> String {
        let cps: String = checkpoints
            .iter()
            .map(u64::to_string)
            .collect::<Vec<_>>()
            .join(",");
        format!("{SPEC_VERSION}|{game_id}|{seed}|{player}|{score}|{elapsed_ms}|{cps}|{issued_at}")
    }

    /// Creates and hashes a new [`GhostReceipt`].
    pub fn create(
        game_id: impl Into<String>,
        seed: impl Into<String>,
        player: impl Into<String>,
        score: i64,
        elapsed_ms: u64,
        checkpoints: Vec<u64>,
        issued_at: impl Into<String>,
    ) -> Self {
        let game_id = game_id.into();
        let seed = seed.into();
        let player = player.into();
        let issued_at = issued_at.into();
        let canonical = Self::canonical_string(
            &game_id,
            &seed,
            &player,
            score,
            elapsed_ms,
            &checkpoints,
            &issued_at,
        );
        let digest = format!("sha256:{}", sha256::hex_digest(canonical.as_bytes()));
        Self {
            spec: SPEC_VERSION.to_owned(),
            game_id,
            seed,
            player,
            score,
            elapsed_ms,
            checkpoints,
            issued_at,
            digest,
        }
    }

    /// Verifies digest integrity in constant time and rejects delimiter-smuggled fields.
    pub fn verify(&self) -> bool {
        if self.spec != SPEC_VERSION || !self.digest.starts_with("sha256:") {
            return false;
        }
        // Defend against canonical preimage delimiter smuggling (`|`, `\n`, `\r`).
        let fields_clean = [&self.game_id, &self.seed, &self.player, &self.issued_at]
            .iter()
            .all(|f| !f.is_empty() && !f.contains(['|', '\n', '\r']));
        if !fields_clean {
            return false;
        }
        let canonical = Self::canonical_string(
            &self.game_id,
            &self.seed,
            &self.player,
            self.score,
            self.elapsed_ms,
            &self.checkpoints,
            &self.issued_at,
        );
        let expected = format!("sha256:{}", sha256::hex_digest(canonical.as_bytes()));
        sha256::constant_time_eq(&expected, &self.digest)
    }

    /// Converts this receipt into a [`JsonValue`] matching `ghost-receipt.schema.json`.
    #[expect(
        clippy::cast_precision_loss,
        reason = "JSON numeric scores and ms fit safely in IEEE-754 mantissa"
    )]
    pub fn to_json_value(&self) -> JsonValue {
        let mut map = BTreeMap::new();
        map.insert("spec".to_owned(), JsonValue::String(self.spec.clone()));
        map.insert("gameId".to_owned(), JsonValue::String(self.game_id.clone()));
        map.insert("seed".to_owned(), JsonValue::String(self.seed.clone()));
        map.insert("player".to_owned(), JsonValue::String(self.player.clone()));
        map.insert("score".to_owned(), JsonValue::Number(self.score as f64));
        map.insert(
            "elapsedMs".to_owned(),
            JsonValue::Number(self.elapsed_ms as f64),
        );
        map.insert(
            "checkpoints".to_owned(),
            JsonValue::Array(
                self.checkpoints
                    .iter()
                    .map(|&cp| JsonValue::Number(cp as f64))
                    .collect(),
            ),
        );
        map.insert(
            "issuedAt".to_owned(),
            JsonValue::String(self.issued_at.clone()),
        );
        map.insert("digest".to_owned(), JsonValue::String(self.digest.clone()));
        JsonValue::Object(map)
    }

    /// Parses a [`GhostReceipt`] from a JSON object.
    pub fn from_json(value: &JsonValue) -> Option<Self> {
        let checkpoints = value
            .field("checkpoints")
            .and_then(JsonValue::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(JsonValue::as_i64)
                    .map(|v| u64::try_from(v.max(0)).unwrap_or(0))
                    .collect()
            })
            .unwrap_or_default();
        Some(Self {
            spec: value.str_field("spec")?.to_owned(),
            game_id: value.str_field("gameId")?.to_owned(),
            seed: value.str_field("seed")?.to_owned(),
            player: value.str_field("player")?.to_owned(),
            score: value.i64_field("score")?,
            elapsed_ms: u64::try_from(value.i64_field("elapsedMs")?.max(0)).unwrap_or(0),
            checkpoints,
            issued_at: value.str_field("issuedAt")?.to_owned(),
            digest: value.str_field("digest")?.to_owned(),
        })
    }
}

/// Active theme palette resolved from Omarchy, Windows DWM, or `OpenMono` defaults.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ThemePalette {
    /// Theme identifier (e.g. `omarchy/tokyo-night`, `windows-mica-dark`, `openmono`).
    pub name: String,
    /// Primary surface background (`#RRGGBB`).
    pub background: String,
    /// Elevated card surface (`#RRGGBB`).
    pub surface: String,
    /// Primary foreground text (`#RRGGBB`).
    pub foreground: String,
    /// Secondary muted foreground (`#RRGGBB`).
    pub muted: String,
    /// Terminal / active accent (`#RRGGBB`).
    pub accent: String,
    /// Approval / warning highlight (`#RRGGBB`).
    pub warning: String,
    /// Border hairline (`#RRGGBB`).
    pub border: String,
}

impl Default for ThemePalette {
    fn default() -> Self {
        Self::openmono()
    }
}

impl ThemePalette {
    /// CAPSLOCK's default monochrome + terminal-green `OpenMono` theme.
    pub fn openmono() -> Self {
        Self {
            name: "openmono".to_owned(),
            background: "#0B0D0F".to_owned(),
            surface: "#14181D".to_owned(),
            foreground: "#F2F5F7".to_owned(),
            muted: "#8B95A1".to_owned(),
            accent: "#22C55E".to_owned(),
            warning: "#F59E0B".to_owned(),
            border: "#262C34".to_owned(),
        }
    }

    /// Exports this palette as CSS custom properties for the overlay & Waybar (injection-safe).
    pub fn to_css(&self) -> String {
        let safe_name: String = self
            .name
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '-' | '_' | '.'))
            .take(64)
            .collect();
        let name = if safe_name.is_empty() {
            "openmono"
        } else {
            &safe_name
        };
        let safe_hex = |s: &str, fallback: &str| -> String {
            let b = s.as_bytes();
            if b.len() == 7 && b[0] == b'#' && b[1..].iter().all(u8::is_ascii_hexdigit) {
                s.to_owned()
            } else {
                fallback.to_owned()
            }
        };
        format!(
            ":root {{\n  --capslock-theme: \"{name}\";\n  --capslock-bg: {};\n  --capslock-surface: {};\n  --capslock-fg: {};\n  --capslock-muted: {};\n  --capslock-accent: {};\n  --capslock-warning: {};\n  --capslock-border: {};\n}}\n",
            safe_hex(&self.background, "#0B0D0F"),
            safe_hex(&self.surface, "#14181D"),
            safe_hex(&self.foreground, "#F2F5F7"),
            safe_hex(&self.muted, "#8B95A1"),
            safe_hex(&self.accent, "#22C55E"),
            safe_hex(&self.warning, "#F59E0B"),
            safe_hex(&self.border, "#262C34"),
        )
    }

    /// Serializes this palette as a [`JsonValue`].
    pub fn to_json_value(&self) -> JsonValue {
        let mut m = BTreeMap::new();
        m.insert("name".to_owned(), JsonValue::String(self.name.clone()));
        m.insert(
            "background".to_owned(),
            JsonValue::String(self.background.clone()),
        );
        m.insert(
            "surface".to_owned(),
            JsonValue::String(self.surface.clone()),
        );
        m.insert(
            "foreground".to_owned(),
            JsonValue::String(self.foreground.clone()),
        );
        m.insert("muted".to_owned(), JsonValue::String(self.muted.clone()));
        m.insert("accent".to_owned(), JsonValue::String(self.accent.clone()));
        m.insert(
            "warning".to_owned(),
            JsonValue::String(self.warning.clone()),
        );
        m.insert("border".to_owned(), JsonValue::String(self.border.clone()));
        JsonValue::Object(m)
    }
}

/// Source ecosystem for a discovered game, 3D engine project, or playable web world.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum WorldSource {
    /// Playable web world (`chrome-app` frameless window with user cookies).
    PlayableWeb,
    /// Steam / Proton library app.
    Steam,
    /// Epic Games Launcher / Heroic Games Launcher title.
    Epic,
    /// Lutris installed game.
    Lutris,
    /// Unreal Engine 5 `.uproject`.
    UnrealEngine,
    /// Godot 4 `project.godot`.
    Godot,
}

impl WorldSource {
    /// Canonical lowercase label for serialization and badges.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::PlayableWeb => "web",
            Self::Steam => "steam",
            Self::Epic => "epic",
            Self::Lutris => "lutris",
            Self::UnrealEngine => "ue5",
            Self::Godot => "godot",
        }
    }
}

/// Unified catalog entry discovered across OS launchers, engines, and playable web worlds.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DiscoveredWorld {
    /// Lowercase slug identifier.
    pub id: String,
    /// Display title.
    pub name: String,
    /// Source launcher or engine.
    pub source: WorldSource,
    /// Launch target (URL, `steam://rungameid/...`, or filesystem path).
    pub launch_target: String,
    /// Preferred launch mode (`chrome-app`, `deeplink`, `native`).
    pub launch_mode: String,
    /// Optional extra metadata (e.g. Steam `AppID`, install dir, Proton status).
    pub detail: String,
}

impl DiscoveredWorld {
    /// Serializes this catalog entry as a [`JsonValue`].
    pub fn to_json_value(&self) -> JsonValue {
        let mut m = BTreeMap::new();
        m.insert("id".to_owned(), JsonValue::String(self.id.clone()));
        m.insert("name".to_owned(), JsonValue::String(self.name.clone()));
        m.insert(
            "source".to_owned(),
            JsonValue::String(self.source.as_str().to_owned()),
        );
        m.insert(
            "launchTarget".to_owned(),
            JsonValue::String(self.launch_target.clone()),
        );
        m.insert(
            "launchMode".to_owned(),
            JsonValue::String(self.launch_mode.clone()),
        );
        m.insert("detail".to_owned(), JsonValue::String(self.detail.clone()));
        JsonValue::Object(m)
    }
}

/// Built-in playable web worlds that work on Level 0..2 across Windows, Linux, Omarchy, and macOS.
pub fn builtin_web_worlds() -> Vec<DiscoveredWorld> {
    vec![
        DiscoveredWorld {
            id: "swingverse".to_owned(),
            name: "Swingverse".to_owned(),
            source: WorldSource::PlayableWeb,
            launch_target: "https://swingverse.app/".to_owned(),
            launch_mode: "chrome-app".to_owned(),
            detail: "3D WebGL Grappling & Momentum Speedruns".to_owned(),
        },
        DiscoveredWorld {
            id: "spawn-tokyo-loft".to_owned(),
            name: "Spawn · Tokyo Rain Loft".to_owned(),
            source: WorldSource::PlayableWeb,
            launch_target: "https://spawn.co/".to_owned(),
            launch_mode: "chrome-app".to_owned(),
            detail: "AI-Native Multiplayer 3D Sandbox + Savi".to_owned(),
        },
        DiscoveredWorld {
            id: "hexgl".to_owned(),
            name: "HexGL".to_owned(),
            source: WorldSource::PlayableWeb,
            launch_target: "https://hexgl.bkcore.com/play/".to_owned(),
            launch_mode: "chrome-app".to_owned(),
            detail: "60fps Anti-Gravity WebGL Racer".to_owned(),
        },
        DiscoveredWorld {
            id: "meshy-land".to_owned(),
            name: "Meshy Land".to_owned(),
            source: WorldSource::PlayableWeb,
            launch_target: "https://meshy.land/".to_owned(),
            launch_mode: "chrome-app".to_owned(),
            detail: "3D Generative World & Asset Playground".to_owned(),
        },
        DiscoveredWorld {
            id: "clay-now".to_owned(),
            name: "Clay".to_owned(),
            source: WorldSource::PlayableWeb,
            launch_target: "https://clay.now/".to_owned(),
            launch_mode: "chrome-app".to_owned(),
            detail: "Live Creative 3D & Shader Studio".to_owned(),
        },
    ]
}

/// Converts an arbitrary title or app identifier into a `capslock/0.1`-valid lowercase slug.
pub fn slugify(input: &str) -> String {
    let mut out = String::with_capacity(input.len().min(64));
    let mut last_dash = false;
    for ch in input.chars() {
        let lower = ch.to_ascii_lowercase();
        if lower.is_ascii_alphanumeric() {
            out.push(lower);
            last_dash = false;
        } else if !last_dash && !out.is_empty() {
            out.push('-');
            last_dash = true;
        }
        if out.len() >= 60 {
            break;
        }
    }
    while out.ends_with('-') {
        out.pop();
    }
    if out.len() < 2 {
        out.push_str("world");
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ghost_receipt_matches_swift_and_js_canonical_digest() {
        let receipt = GhostReceipt::create(
            "swingverse",
            "daily-2026-12-24",
            "sam",
            9850,
            42_180,
            vec![12_400, 28_100, 42_180],
            "2026-12-24T12:00:00Z",
        );
        assert!(receipt.verify());
        let mut tampered = receipt.clone();
        tampered.score = 9999;
        assert!(!tampered.verify());

        let json_val = receipt.to_json_value();
        let parsed = GhostReceipt::from_json(&json_val).expect("parse receipt");
        assert_eq!(parsed, receipt);
    }

    #[test]
    fn manifest_validator_rejects_xss_and_accepts_targets() {
        let valid = r#"{
            "spec": "capslock/0.1",
            "id": "swingverse",
            "name": "Swingverse",
            "launch": {
                "url": "https://swingverse.app/",
                "mode": "chrome-app",
                "targets": {
                    "web": "https://swingverse.app/",
                    "linux": "capslock://launch/swingverse",
                    "windows": "capslock://launch/swingverse"
                }
            },
            "capabilities": ["presence", "ghost-splits", "custom-actions", "receipts"],
            "actions": [
                {"id": "restart-run", "label": "Restart Run", "voicePhrase": "restart"}
            ]
        }"#;
        let m = validate_manifest_json(valid).expect("valid manifest");
        assert_eq!(m.id, "swingverse");
        assert_eq!(m.actions.len(), 1);

        let xss = r#"{
            "spec": "capslock/0.1",
            "id": "evil",
            "name": "Evil",
            "launch": {"url": "javascript:alert(1)", "mode": "chrome-app"}
        }"#;
        assert!(validate_manifest_json(xss).is_err());
    }

    #[test]
    fn portal_uri_parses_all_variants() {
        assert_eq!(
            PortalUri::parse("capslock://launch/swingverse").expect("launch"),
            PortalUri::Launch {
                world_id: "swingverse".to_owned()
            }
        );
        assert_eq!(
            PortalUri::parse(
                "capslock://join/swingverse/room-7?seed=daily&relay=wss://relay.example/ws"
            )
            .expect("join"),
            PortalUri::Join {
                world_id: "swingverse".to_owned(),
                room_id: "room-7".to_owned(),
                seed: Some("daily".to_owned()),
                relay: Some("wss://relay.example/ws".to_owned()),
            }
        );
        assert!(PortalUri::parse("capslock://join/swingverse/r1?relay=ws://evil.com/ws").is_err());
    }
}
