//! Embedded loopback HTTP/1.1 bridge (`127.0.0.1:1337`) with full `capslock/0.1` parity.
//!
//! Includes zero-allocation static responses for `OPTIONS`, `GET /v1/spec`, telemetry ACKs,
//! and delta-only `GET /v1/live/params?sinceVersion=` polls, plus Waybar, Walker, theme CSS,
//! and embedded Overlay/HUD endpoints.

use std::collections::{BTreeMap, VecDeque};
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, Ipv6Addr, SocketAddr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crate::json::{self, JsonValue};
use crate::overlay_ui;
use crate::protocol::{
    DEFAULT_BRIDGE_PORT, DiscoveredWorld, GhostReceipt, PortalUri, SPEC_VERSION, ThemePalette,
    VALID_CAPABILITIES, parse_query,
};

const MAX_HTTP_BYTES: usize = 128 * 1024;
const MAX_QUEUED_ACTIONS_PER_GAME: usize = 32;
const MAX_GHOSTS_PER_GAME: usize = 64;
const MAX_APPROVALS: usize = 64;

const CORS_HEADERS: &str = "Access-Control-Allow-Origin: *\r\n\
Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
Access-Control-Allow-Headers: Content-Type, Authorization\r\n\
Access-Control-Allow-Private-Network: true\r\n";

const STATIC_PREFLIGHT: &[u8] = b"HTTP/1.1 204 No Content\r\n\
Access-Control-Allow-Origin: *\r\n\
Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
Access-Control-Allow-Headers: Content-Type, Authorization\r\n\
Access-Control-Allow-Private-Network: true\r\n\
Access-Control-Max-Age: 86400\r\n\
Content-Length: 0\r\n\
Connection: close\r\n\r\n";

const STATIC_OK_JSON: &[u8] = b"HTTP/1.1 200 OK\r\n\
Content-Type: application/json\r\n\
Access-Control-Allow-Origin: *\r\n\
Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
Access-Control-Allow-Headers: Content-Type, Authorization\r\n\
Access-Control-Allow-Private-Network: true\r\n\
Content-Length: 11\r\n\
Connection: close\r\n\r\n\
{\"ok\":true}";

const STATIC_UNCHANGED_JSON: &[u8] = b"HTTP/1.1 200 OK\r\n\
Content-Type: application/json\r\n\
Access-Control-Allow-Origin: *\r\n\
Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
Access-Control-Allow-Headers: Content-Type, Authorization\r\n\
Access-Control-Allow-Private-Network: true\r\n\
Content-Length: 28\r\n\
Connection: close\r\n\r\n\
{\"ok\":true,\"unchanged\":true}";

const STATIC_NOT_FOUND: &[u8] = b"HTTP/1.1 404 Not Found\r\n\
Content-Type: application/json\r\n\
Access-Control-Allow-Origin: *\r\n\
Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
Access-Control-Allow-Headers: Content-Type, Authorization\r\n\
Access-Control-Allow-Private-Network: true\r\n\
Content-Length: 36\r\n\
Connection: close\r\n\r\n\
{\"ok\":false,\"error\":\"Unknown route\"}";

const STATIC_BAD_REQUEST: &[u8] = b"HTTP/1.1 400 Bad Request\r\n\
Content-Type: application/json\r\n\
Access-Control-Allow-Origin: *\r\n\
Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
Access-Control-Allow-Headers: Content-Type, Authorization\r\n\
Access-Control-Allow-Private-Network: true\r\n\
Content-Length: 38\r\n\
Connection: close\r\n\r\n\
{\"ok\":false,\"error\":\"Invalid payload\"}";

const STATIC_FORBIDDEN: &[u8] = b"HTTP/1.1 403 Forbidden\r\n\
Content-Type: application/json\r\n\
Content-Length: 52\r\n\
Connection: close\r\n\r\n\
{\"ok\":false,\"error\":\"Cross-origin action forbidden\"}";

/// Queued declarative world action waiting for the active game to drain on delta poll.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QueuedAction {
    /// Action slug declared by the world manifest.
    pub action_id: String,
    /// Unix epoch timestamp in milliseconds.
    pub issued_at_ms: u64,
}

/// Latest live telemetry frame received from an active game.
#[derive(Debug, Clone, PartialEq)]
pub struct LiveTelemetry {
    /// World slug.
    pub game_id: String,
    /// Current score.
    pub score: i64,
    /// Elapsed milliseconds.
    pub elapsed_ms: u64,
    /// Delta versus ghost rival in milliseconds (negative = ahead).
    pub delta_ms: Option<i64>,
    /// Run state (`running`, `paused`, `finished`).
    pub state: String,
    /// Optional rival display name.
    pub rival_name: Option<String>,
    /// Optional checkpoint label.
    pub checkpoint: Option<String>,
    /// Optional speed in km/h.
    pub speed_kmh: Option<f64>,
}

/// Structured rich presence published via `POST /v1/live/presence`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RichPresence {
    /// Game slug.
    pub game_id: String,
    /// World or map name.
    pub world: String,
    /// Current activity description.
    pub activity: String,
    /// Current party size.
    pub party_size: Option<u32>,
    /// Maximum party capacity.
    pub party_max: Option<u32>,
    /// Whether friends can portal-join.
    pub joinable: bool,
    /// Optional `capslock://` portal URI.
    pub portal_uri: Option<String>,
}

/// Status of an AI agent proposal in the Human Approval Gate.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ApprovalStatus {
    /// Waiting for explicit human approval.
    Pending,
    /// Approved by the human user and applied.
    Approved,
    /// Rejected by the human user.
    Rejected,
}

impl ApprovalStatus {
    /// Lowercase wire name.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Approved => "approved",
            Self::Rejected => "rejected",
        }
    }
}

/// An AI agent proposal held in the mandatory Human Approval Gate.
#[derive(Debug, Clone, PartialEq)]
pub struct AgentApproval {
    /// Unique approval identifier.
    pub id: String,
    /// Proposing agent address (e.g. `@maya/claude`, `@you/savi`).
    pub agent: String,
    /// Target game or world slug.
    pub game_id: String,
    /// Human-readable change summary.
    pub summary: String,
    /// Optional tunable parameter patch applied upon approval.
    pub param_patch: BTreeMap<String, f64>,
    /// Current gate state.
    pub status: ApprovalStatus,
}

#[derive(Debug, Clone, Default)]
struct GameParamState {
    version: u64,
    params: BTreeMap<String, f64>,
}

/// Shared runtime state backing the `127.0.0.1:1337` bridge and OS platform monitors.
#[derive(Debug)]
pub struct BridgeState {
    /// Client identity string (e.g. `capslock-omarchy`, `capslock-linux`, `capslock-windows`).
    pub client_name: String,
    /// Platform tag (`omarchy`, `linux`, `windows`, `macos`).
    pub platform_tag: String,
    /// Listening loopback port.
    pub port: u16,
    /// Currently detected frontmost application or game.
    pub frontmost_app: String,
    /// Active overlay surface (`palette`, `hud`, `background`).
    pub active_surface: String,
    /// Active party summary text.
    pub party_summary: String,
    /// Active theme palette (synced from Omarchy / Windows DWM / `OpenMono`).
    pub theme: ThemePalette,
    /// Discovered games, engines, and playable web worlds.
    pub catalog: Vec<DiscoveredWorld>,
    /// Latest live telemetry packet.
    pub telemetry: Option<LiveTelemetry>,
    /// Latest rich presence payload.
    pub presence: Option<RichPresence>,
    /// Per-game versioned live tunable parameters.
    params_by_game: BTreeMap<String, GameParamState>,
    /// Per-game bounded action queues.
    actions_by_game: BTreeMap<String, VecDeque<QueuedAction>>,
    /// Per-game ghost run receipts.
    ghosts_by_game: BTreeMap<String, Vec<GhostReceipt>>,
    /// Human Approval Gate queue.
    pub approvals: Vec<AgentApproval>,
    next_approval_seq: u64,
}

impl BridgeState {
    /// Constructs an initialized [`BridgeState`] for the given platform client.
    pub fn new(
        client_name: impl Into<String>,
        platform_tag: impl Into<String>,
        port: u16,
        theme: ThemePalette,
        catalog: Vec<DiscoveredWorld>,
    ) -> Self {
        Self {
            client_name: client_name.into(),
            platform_tag: platform_tag.into(),
            port,
            frontmost_app: "Desktop".to_owned(),
            active_surface: "background".to_owned(),
            party_summary: "Solo · Ready for Squad".to_owned(),
            theme,
            catalog,
            telemetry: None,
            presence: None,
            params_by_game: BTreeMap::new(),
            actions_by_game: BTreeMap::new(),
            ghosts_by_game: BTreeMap::new(),
            approvals: Vec::new(),
            next_approval_seq: 1,
        }
    }

    /// Count of proposals awaiting human approval.
    pub fn pending_approval_count(&self) -> usize {
        self.approvals
            .iter()
            .filter(|a| a.status == ApprovalStatus::Pending)
            .count()
    }

    /// Enqueues a declarative world action for `game_id`.
    pub fn enqueue_action(&mut self, game_id: &str, action_id: &str) {
        let queue = self.actions_by_game.entry(game_id.to_owned()).or_default();
        if queue.len() >= MAX_QUEUED_ACTIONS_PER_GAME {
            let _ = queue.pop_front();
        }
        queue.push_back(QueuedAction {
            action_id: action_id.to_owned(),
            issued_at_ms: epoch_ms(),
        });
    }

    /// Drains queued actions for `game_id`.
    pub fn drain_actions(&mut self, game_id: &str) -> Vec<QueuedAction> {
        self.actions_by_game
            .remove(game_id)
            .map(|q| q.into_iter().collect())
            .unwrap_or_default()
    }

    /// Approves or rejects a pending agent proposal exactly once and applies any attached patch.
    pub fn decide_approval(&mut self, id: &str, approve: bool) -> bool {
        let mut transitioned = false;
        let mut applied_patch: Option<(String, BTreeMap<String, f64>)> = None;
        for item in &mut self.approvals {
            if item.id == id && item.status == ApprovalStatus::Pending {
                item.status = if approve {
                    ApprovalStatus::Approved
                } else {
                    ApprovalStatus::Rejected
                };
                transitioned = true;
                if approve && !item.param_patch.is_empty() {
                    applied_patch = Some((item.game_id.clone(), item.param_patch.clone()));
                }
                break;
            }
        }
        if let Some((game_id, patch)) = applied_patch {
            let entry = self.params_by_game.entry(game_id).or_default();
            for (k, v) in patch {
                entry.params.insert(k, v);
            }
            entry.version += 1;
        }
        transitioned
    }

    fn push_approval(
        &mut self,
        agent: String,
        game_id: String,
        summary: String,
        param_patch: BTreeMap<String, f64>,
    ) -> String {
        let id = format!("apr-{}", self.next_approval_seq);
        self.next_approval_seq += 1;
        if self.approvals.len() >= MAX_APPROVALS {
            // Prefer evicting the oldest already-decided proposal before evicting a pending gate.
            let evict_idx = self
                .approvals
                .iter()
                .position(|a| a.status != ApprovalStatus::Pending)
                .unwrap_or(0);
            self.approvals.remove(evict_idx);
        }
        self.approvals.push(AgentApproval {
            id: id.clone(),
            agent,
            game_id,
            summary,
            param_patch,
            status: ApprovalStatus::Pending,
        });
        id
    }

    /// Formats a native Omarchy / Hyprland Waybar custom module JSON object.
    pub fn waybar_json(&self) -> String {
        let pending = self.pending_approval_count();
        let (text, class) = if pending > 0 {
            (format!("⇪ {pending} gate"), "warning")
        } else if let Some(t) = &self.telemetry {
            let delta = t.delta_ms.map_or_else(
                || format!("{} pts", t.score),
                |d| {
                    let sign = if d >= 0 { "+" } else { "" };
                    #[expect(clippy::cast_precision_loss, reason = "split display in seconds")]
                    let secs = (d as f64) / 1000.0;
                    format!("{sign}{secs:.2}s")
                },
            );
            (format!("⇪ {} {delta}", t.game_id), "active")
        } else if let Some(p) = &self.presence {
            (format!("⇪ {}", p.world), "active")
        } else {
            ("⇪".to_owned(), "idle")
        };

        let tooltip = format!(
            "CAPSLOCK ({})\nApp: {}\nTheme: {}\nParty: {}\nApprovals: {pending}",
            self.client_name, self.frontmost_app, self.theme.name, self.party_summary
        );

        let mut map = BTreeMap::new();
        map.insert("text".to_owned(), JsonValue::String(text));
        map.insert("tooltip".to_owned(), JsonValue::String(tooltip));
        map.insert("class".to_owned(), JsonValue::String(class.to_owned()));
        map.insert(
            "percentage".to_owned(),
            JsonValue::Number(if pending > 0 { 100.0 } else { 0.0 }),
        );
        JsonValue::Object(map).to_compact_string()
    }

    /// Formats a Walker / Rofi / `PowerToys` Run command list JSON payload.
    pub fn walker_json(&self) -> String {
        let mut items = Vec::with_capacity(self.catalog.len() + self.approvals.len());
        for a in self
            .approvals
            .iter()
            .filter(|a| a.status == ApprovalStatus::Pending)
        {
            let mut m = BTreeMap::new();
            m.insert("kind".to_owned(), JsonValue::String("approval".to_owned()));
            m.insert(
                "label".to_owned(),
                JsonValue::String(format!("Approve {}: {}", a.agent, a.summary)),
            );
            m.insert("detail".to_owned(), JsonValue::String(a.game_id.clone()));
            m.insert("approvalId".to_owned(), JsonValue::String(a.id.clone()));
            items.push(JsonValue::Object(m));
        }
        for w in &self.catalog {
            let mut m = BTreeMap::new();
            m.insert(
                "kind".to_owned(),
                JsonValue::String(w.source.as_str().to_owned()),
            );
            m.insert("label".to_owned(), JsonValue::String(w.name.clone()));
            m.insert("detail".to_owned(), JsonValue::String(w.detail.clone()));
            m.insert("id".to_owned(), JsonValue::String(w.id.clone()));
            m.insert(
                "target".to_owned(),
                JsonValue::String(w.launch_target.clone()),
            );
            m.insert("mode".to_owned(), JsonValue::String(w.launch_mode.clone()));
            items.push(JsonValue::Object(m));
        }
        let mut root = BTreeMap::new();
        root.insert("ok".to_owned(), JsonValue::Bool(true));
        root.insert("items".to_owned(), JsonValue::Array(items));
        JsonValue::Object(root).to_compact_string()
    }
}

/// Returns `true` when something on this machine already answers on `port`, over IPv4 or IPv6.
pub fn port_in_use(port: u16) -> bool {
    let timeout = Duration::from_millis(200);
    [
        SocketAddr::from((Ipv4Addr::LOCALHOST, port)),
        SocketAddr::from((Ipv6Addr::LOCALHOST, port)),
    ]
    .iter()
    .any(|addr| TcpStream::connect_timeout(addr, timeout).is_ok())
}

/// Handle to a running `127.0.0.1:<port>` CAPSLOCK bridge server.
pub struct BridgeServer {
    addr: SocketAddr,
    state: Arc<Mutex<BridgeState>>,
    shutdown: Arc<AtomicBool>,
    requests_handled: Arc<AtomicU64>,
    thread: Option<thread::JoinHandle<()>>,
}

impl BridgeServer {
    /// Binds strictly to `127.0.0.1:<port>` (use `0` for an ephemeral test port) and starts serving.
    pub fn start(state: Arc<Mutex<BridgeState>>, port: u16) -> io::Result<Self> {
        let listener = TcpListener::bind(("127.0.0.1", port))?;
        listener.set_nonblocking(true)?;
        let addr = listener.local_addr()?;
        {
            let mut guard = state.lock().expect("bridge state lock poisoned");
            guard.port = addr.port();
        }
        let shutdown = Arc::new(AtomicBool::new(false));
        let requests_handled = Arc::new(AtomicU64::new(0));
        let cached_spec = build_spec_response(&state.lock().expect("bridge state lock poisoned"));

        let thread_state = Arc::clone(&state);
        let thread_shutdown = Arc::clone(&shutdown);
        let thread_counter = Arc::clone(&requests_handled);

        let handle = thread::Builder::new()
            .name("capslock-bridge".to_owned())
            .spawn(move || {
                while !thread_shutdown.load(Ordering::Relaxed) {
                    match listener.accept() {
                        Ok((stream, _)) => {
                            let s = Arc::clone(&thread_state);
                            let spec_bytes = Arc::clone(&cached_spec);
                            let ctr = Arc::clone(&thread_counter);
                            let _ = thread::Builder::new()
                                .name("capslock-conn".to_owned())
                                .spawn(move || {
                                    handle_connection(stream, &s, &spec_bytes);
                                    ctr.fetch_add(1, Ordering::Relaxed);
                                });
                        }
                        Err(err) if err.kind() == io::ErrorKind::WouldBlock => {
                            thread::sleep(Duration::from_millis(4));
                        }
                        Err(_) => {
                            thread::sleep(Duration::from_millis(10));
                        }
                    }
                }
            })?;

        Ok(Self {
            addr,
            state,
            shutdown,
            requests_handled,
            thread: Some(handle),
        })
    }

    /// Starts on the first of `ports` that nothing else is using.
    pub fn start_on_first_free(state: &Arc<Mutex<BridgeState>>, ports: &[u16]) -> io::Result<Self> {
        let mut last_error = io::Error::new(io::ErrorKind::AddrInUse, "no bridge port available");
        for &port in ports {
            // Some systems allow binding 127.0.0.1 while another server holds the port on every
            // interface, which would steal that server's local traffic. So ask first.
            if port_in_use(port) {
                last_error = io::Error::new(
                    io::ErrorKind::AddrInUse,
                    format!("port {port} is used by another program"),
                );
                continue;
            }
            match Self::start(Arc::clone(state), port) {
                Ok(server) => return Ok(server),
                Err(err) => last_error = err,
            }
        }
        Err(last_error)
    }

    /// Returns the bound loopback socket address.
    pub fn addr(&self) -> SocketAddr {
        self.addr
    }

    /// Returns a clone of the shared state handle.
    pub fn state(&self) -> Arc<Mutex<BridgeState>> {
        Arc::clone(&self.state)
    }

    /// Total HTTP requests served since startup.
    pub fn requests_handled(&self) -> u64 {
        self.requests_handled.load(Ordering::Relaxed)
    }

    /// Signals graceful shutdown and joins the listener thread.
    pub fn stop(mut self) {
        self.shutdown.store(true, Ordering::Relaxed);
        if let Some(handle) = self.thread.take() {
            let _ = handle.join();
        }
    }
}

impl Drop for BridgeServer {
    fn drop(&mut self) {
        self.shutdown.store(true, Ordering::Relaxed);
        if let Some(handle) = self.thread.take() {
            let _ = handle.join();
        }
    }
}

/// Directly routes a single raw HTTP/1.1 request against [`BridgeState`] (useful for fast-path tests).
#[expect(
    clippy::too_many_lines,
    reason = "single flat HTTP route match keeps every capslock/0.1 endpoint visible together"
)]
pub fn route_request(
    method: &str,
    target: &str,
    body: &str,
    state: &Mutex<BridgeState>,
    cached_spec: &[u8],
) -> Vec<u8> {
    if method == "OPTIONS" {
        return STATIC_PREFLIGHT.to_vec();
    }

    let (path, query_str) = target.split_once('?').unwrap_or((target, ""));

    match (method, path) {
        ("GET", "/v1/spec" | "/.well-known/capslock.json") => cached_spec.to_vec(),
        ("GET", "/v1/overlay") => http_response(
            "200 OK",
            "text/html; charset=utf-8",
            overlay_ui::OVERLAY_HTML,
        ),
        ("GET", "/v1/hud") => {
            http_response("200 OK", "text/html; charset=utf-8", overlay_ui::HUD_HTML)
        }
        ("GET", "/v1/theme.css") => {
            let css = state.lock().expect("state lock poisoned").theme.to_css();
            http_response("200 OK", "text/css; charset=utf-8", &css)
        }
        ("GET", "/v1/theme") => {
            let json_str = state
                .lock()
                .expect("state lock poisoned")
                .theme
                .to_json_value()
                .to_compact_string();
            http_response("200 OK", "application/json", &json_str)
        }
        ("GET", "/v1/waybar") => {
            let payload = state.lock().expect("state lock poisoned").waybar_json();
            http_response("200 OK", "application/json", &payload)
        }
        ("GET", "/v1/walker") => {
            let payload = state.lock().expect("state lock poisoned").walker_json();
            http_response("200 OK", "application/json", &payload)
        }
        ("GET", "/v1/state") => {
            let guard = state.lock().expect("state lock poisoned");
            let mut m = BTreeMap::new();
            m.insert("ok".to_owned(), JsonValue::Bool(true));
            m.insert(
                "spec".to_owned(),
                JsonValue::String(SPEC_VERSION.to_owned()),
            );
            m.insert(
                "client".to_owned(),
                JsonValue::String(guard.client_name.clone()),
            );
            m.insert(
                "platform".to_owned(),
                JsonValue::String(guard.platform_tag.clone()),
            );
            m.insert("port".to_owned(), JsonValue::Number(f64::from(guard.port)));
            m.insert(
                "activeSurface".to_owned(),
                JsonValue::String(guard.active_surface.clone()),
            );
            m.insert(
                "frontmostApp".to_owned(),
                JsonValue::String(guard.frontmost_app.clone()),
            );
            m.insert("activeAgents".to_owned(), JsonValue::Number(3.0));
            #[expect(clippy::cast_precision_loss, reason = "small bounded approval count")]
            let pending = guard.pending_approval_count() as f64;
            m.insert("pendingApprovals".to_owned(), JsonValue::Number(pending));
            m.insert(
                "partySummary".to_owned(),
                JsonValue::String(guard.party_summary.clone()),
            );
            m.insert(
                "theme".to_owned(),
                JsonValue::String(guard.theme.name.clone()),
            );
            if let Some(t) = &guard.telemetry {
                let mut tm = BTreeMap::new();
                tm.insert("gameId".to_owned(), JsonValue::String(t.game_id.clone()));
                #[expect(clippy::cast_precision_loss, reason = "JSON numeric score")]
                tm.insert("score".to_owned(), JsonValue::Number(t.score as f64));
                #[expect(clippy::cast_precision_loss, reason = "JSON numeric ms")]
                tm.insert(
                    "elapsedMs".to_owned(),
                    JsonValue::Number(t.elapsed_ms as f64),
                );
                if let Some(d) = t.delta_ms {
                    #[expect(clippy::cast_precision_loss, reason = "JSON numeric delta")]
                    tm.insert("deltaMs".to_owned(), JsonValue::Number(d as f64));
                }
                tm.insert("state".to_owned(), JsonValue::String(t.state.clone()));
                if let Some(cp) = &t.checkpoint {
                    tm.insert("checkpoint".to_owned(), JsonValue::String(cp.clone()));
                }
                if let Some(sp) = t.speed_kmh {
                    tm.insert("speedKmh".to_owned(), JsonValue::Number(sp));
                }
                m.insert("telemetry".to_owned(), JsonValue::Object(tm));
            }
            if let Some(p) = &guard.presence {
                let mut pm = BTreeMap::new();
                pm.insert("gameId".to_owned(), JsonValue::String(p.game_id.clone()));
                pm.insert("world".to_owned(), JsonValue::String(p.world.clone()));
                pm.insert("activity".to_owned(), JsonValue::String(p.activity.clone()));
                pm.insert("joinable".to_owned(), JsonValue::Bool(p.joinable));
                if let Some(uri) = &p.portal_uri {
                    pm.insert("portalURI".to_owned(), JsonValue::String(uri.clone()));
                }
                m.insert("presence".to_owned(), JsonValue::Object(pm));
            }
            http_response(
                "200 OK",
                "application/json",
                &JsonValue::Object(m).to_compact_string(),
            )
        }
        ("POST", "/v1/live/session") => {
            let Ok(v) = json::parse(body) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let Some(game_id) = v
                .str_field("gameId")
                .map(str::trim)
                .filter(|s| !s.is_empty())
            else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let mut guard = state.lock().expect("state lock poisoned");
            if let Some(title) = v.str_field("title") {
                title.clone_into(&mut guard.frontmost_app);
            }
            let entry = guard.params_by_game.entry(game_id.to_owned()).or_default();
            let mut added_any = false;
            if let Some(tunables) = v.field("tunables").and_then(JsonValue::as_array) {
                for t in tunables {
                    if let (Some(k), Some(val)) = (t.str_field("key"), t.f64_field("value"))
                        && !entry.params.contains_key(k)
                    {
                        entry.params.insert(k.to_owned(), val);
                        added_any = true;
                    }
                }
            }
            if added_any {
                entry.version += 1;
            }
            let resp = format_params_response(game_id, entry, &[]);
            http_response("200 OK", "application/json", &resp)
        }
        ("POST", "/v1/live/telemetry") => {
            let Ok(v) = json::parse(body) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let Some(game_id) = v
                .str_field("gameId")
                .map(str::trim)
                .filter(|s| !s.is_empty())
            else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let score = v.i64_field("score").unwrap_or(0);
            let elapsed_ms =
                u64::try_from(v.i64_field("elapsedMs").unwrap_or(0).max(0)).unwrap_or(0);
            let mut guard = state.lock().expect("state lock poisoned");
            guard.telemetry = Some(LiveTelemetry {
                game_id: game_id.to_owned(),
                score,
                elapsed_ms,
                delta_ms: v.i64_field("deltaMs"),
                state: v.str_field("state").unwrap_or("running").to_owned(),
                rival_name: v.str_field("rivalName").map(str::to_owned),
                checkpoint: v.str_field("checkpoint").map(str::to_owned),
                speed_kmh: v.f64_field("speedKmh"),
            });
            STATIC_OK_JSON.to_vec()
        }
        ("POST", "/v1/live/run") => {
            let Ok(v) = json::parse(body) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let Some(game_id) = v
                .str_field("gameId")
                .map(str::trim)
                .filter(|s| !s.is_empty())
            else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let seed = v.str_field("seed").unwrap_or("daily").to_owned();
            let player = v.str_field("playerName").unwrap_or("Player").to_owned();
            let score = v.i64_field("score").unwrap_or(0);
            let elapsed_ms =
                u64::try_from(v.i64_field("elapsedMs").unwrap_or(0).max(0)).unwrap_or(0);
            let checkpoints = v
                .field("checkpoints")
                .and_then(JsonValue::as_array)
                .map(|arr| {
                    arr.iter()
                        .filter_map(JsonValue::as_i64)
                        .map(|n| u64::try_from(n.max(0)).unwrap_or(0))
                        .collect()
                })
                .unwrap_or_default();
            let issued_at = iso8601_now();
            let receipt = GhostReceipt::create(
                game_id,
                seed.clone(),
                player,
                score,
                elapsed_ms,
                checkpoints,
                issued_at,
            );
            let mut guard = state.lock().expect("state lock poisoned");
            let list = guard.ghosts_by_game.entry(game_id.to_owned()).or_default();
            list.push(receipt.clone());
            list.sort_by(|a, b| {
                b.score
                    .cmp(&a.score)
                    .then_with(|| a.elapsed_ms.cmp(&b.elapsed_ms))
            });
            // Standard deterministic competition rank strictly within (gameId, seed) BEFORE truncation:
            // 1 + number of runs with strictly better (higher score, or equal score & faster time).
            let rank = list
                .iter()
                .filter(|r| {
                    r.seed == seed
                        && (r.score > receipt.score
                            || (r.score == receipt.score && r.elapsed_ms < receipt.elapsed_ms))
                })
                .count()
                + 1;
            if list.len() > MAX_GHOSTS_PER_GAME {
                list.truncate(MAX_GHOSTS_PER_GAME);
            }
            let mut resp = BTreeMap::new();
            resp.insert("ok".to_owned(), JsonValue::Bool(true));
            #[expect(clippy::cast_precision_loss, reason = "small bounded leaderboard rank")]
            resp.insert("rank".to_owned(), JsonValue::Number(rank as f64));
            resp.insert("receipt".to_owned(), receipt.to_json_value());
            http_response(
                "200 OK",
                "application/json",
                &JsonValue::Object(resp).to_compact_string(),
            )
        }
        ("GET", "/v1/live/ghosts") => {
            let query = parse_query(query_str);
            let game_id = query.get("gameId").map(String::as_str).unwrap_or_default();
            let seed = query
                .get("seed")
                .map(String::as_str)
                .filter(|s| !s.is_empty());
            let guard = state.lock().expect("state lock poisoned");
            let ghosts: Vec<JsonValue> = guard
                .ghosts_by_game
                .get(game_id)
                .map(|list| {
                    list.iter()
                        .filter(|g| seed.is_none_or(|s| g.seed == s))
                        .map(GhostReceipt::to_json_value)
                        .collect()
                })
                .unwrap_or_default();
            let mut resp = BTreeMap::new();
            resp.insert("ok".to_owned(), JsonValue::Bool(true));
            resp.insert("ghosts".to_owned(), JsonValue::Array(ghosts));
            http_response(
                "200 OK",
                "application/json",
                &JsonValue::Object(resp).to_compact_string(),
            )
        }
        ("GET", "/v1/live/params") => {
            let query = parse_query(query_str);
            let game_id = query.get("gameId").map_or("default", String::as_str);
            let since_version = query
                .get("sinceVersion")
                .and_then(|s| s.parse::<u64>().ok());
            let mut guard = state.lock().expect("state lock poisoned");
            let actions = guard.drain_actions(game_id);
            let current = guard
                .params_by_game
                .entry(game_id.to_owned())
                .or_default()
                .clone();
            if since_version == Some(current.version) && actions.is_empty() {
                return STATIC_UNCHANGED_JSON.to_vec();
            }
            let payload = format_params_response(game_id, &current, &actions);
            http_response("200 OK", "application/json", &payload)
        }
        ("POST", "/v1/live/params/push") => {
            let Ok(v) = json::parse(body) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let Some(game_id) = v
                .str_field("gameId")
                .map(str::trim)
                .filter(|s| !s.is_empty())
            else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let mut tunable_patch = BTreeMap::new();
            if let Some(obj) = v.field("patch").and_then(JsonValue::as_object) {
                for (k, pv) in obj {
                    if let Some(num) = pv.as_f64()
                        && num.is_finite()
                        && !k.trim().is_empty()
                    {
                        tunable_patch.insert(k.clone(), num);
                    }
                }
            }
            if tunable_patch.is_empty() {
                return STATIC_BAD_REQUEST.to_vec();
            }
            let proposed_by = v.str_field("proposedBy").map(str::to_owned);
            let require_approval =
                v.bool_field("requireApproval").unwrap_or(false) || proposed_by.is_some();
            let mut guard = state.lock().expect("state lock poisoned");
            if require_approval {
                let agent = proposed_by.unwrap_or_else(|| "@agent/unknown".to_owned());
                let reason = v.str_field("reason").map_or_else(
                    || format!("Proposes {} tunable change(s)", tunable_patch.len()),
                    str::to_owned,
                );
                let approval_id =
                    guard.push_approval(agent, game_id.to_owned(), reason, tunable_patch);
                let mut m = BTreeMap::new();
                m.insert("ok".to_owned(), JsonValue::Bool(true));
                m.insert(
                    "status".to_owned(),
                    JsonValue::String("awaiting_approval".to_owned()),
                );
                m.insert("approvalId".to_owned(), JsonValue::String(approval_id));
                return http_response(
                    "200 OK",
                    "application/json",
                    &JsonValue::Object(m).to_compact_string(),
                );
            }
            let entry = guard.params_by_game.entry(game_id.to_owned()).or_default();
            for (k, val) in tunable_patch {
                entry.params.insert(k, val);
            }
            entry.version += 1;
            let resp = format_params_response(game_id, entry, &[]);
            http_response("200 OK", "application/json", &resp)
        }
        ("POST", "/v1/live/action") => {
            let Ok(v) = json::parse(body) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let (Some(game_id), Some(action_id)) = (
                v.str_field("gameId")
                    .map(str::trim)
                    .filter(|s| !s.is_empty()),
                v.str_field("actionId")
                    .map(str::trim)
                    .filter(|s| !s.is_empty()),
            ) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            state
                .lock()
                .expect("state lock poisoned")
                .enqueue_action(game_id, action_id);
            STATIC_OK_JSON.to_vec()
        }
        ("POST", "/v1/live/presence") => {
            let Ok(v) = json::parse(body) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let (Some(game_id), Some(world), Some(activity)) = (
                v.str_field("gameId")
                    .map(str::trim)
                    .filter(|s| !s.is_empty()),
                v.str_field("world")
                    .map(str::trim)
                    .filter(|s| !s.is_empty()),
                v.str_field("activity")
                    .map(str::trim)
                    .filter(|s| !s.is_empty()),
            ) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let portal_uri = v.str_field("portalURI").map(str::to_owned);
            if let Some(ref uri) = portal_uri
                && PortalUri::parse(uri).is_err()
            {
                return STATIC_BAD_REQUEST.to_vec();
            }
            let mut guard = state.lock().expect("state lock poisoned");
            guard.presence = Some(RichPresence {
                game_id: game_id.to_owned(),
                world: world.to_owned(),
                activity: activity.to_owned(),
                party_size: v.i64_field("partySize").and_then(|n| u32::try_from(n).ok()),
                party_max: v.i64_field("partyMax").and_then(|n| u32::try_from(n).ok()),
                joinable: v.bool_field("joinable").unwrap_or(false),
                portal_uri,
            });
            STATIC_OK_JSON.to_vec()
        }
        ("POST", "/v1/relay") => {
            let Ok(v) = json::parse(body) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let (Some(from), Some(to), Some(message)) = (
                v.str_field("from"),
                v.str_field("to"),
                v.str_field("message"),
            ) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let mut guard = state.lock().expect("state lock poisoned");
            let id = guard.push_approval(
                from.to_owned(),
                to.to_owned(),
                message.to_owned(),
                BTreeMap::new(),
            );
            let mut m = BTreeMap::new();
            m.insert("ok".to_owned(), JsonValue::Bool(true));
            m.insert(
                "status".to_owned(),
                JsonValue::String("awaiting_approval".to_owned()),
            );
            m.insert("approvalId".to_owned(), JsonValue::String(id));
            http_response(
                "200 OK",
                "application/json",
                &JsonValue::Object(m).to_compact_string(),
            )
        }
        ("GET", "/v1/approvals") => {
            let guard = state.lock().expect("state lock poisoned");
            let arr: Vec<JsonValue> = guard
                .approvals
                .iter()
                .map(|a| {
                    let mut m = BTreeMap::new();
                    m.insert("id".to_owned(), JsonValue::String(a.id.clone()));
                    m.insert("agent".to_owned(), JsonValue::String(a.agent.clone()));
                    m.insert("gameId".to_owned(), JsonValue::String(a.game_id.clone()));
                    m.insert("summary".to_owned(), JsonValue::String(a.summary.clone()));
                    m.insert(
                        "status".to_owned(),
                        JsonValue::String(a.status.as_str().to_owned()),
                    );
                    JsonValue::Object(m)
                })
                .collect();
            let mut m = BTreeMap::new();
            m.insert("ok".to_owned(), JsonValue::Bool(true));
            m.insert("approvals".to_owned(), JsonValue::Array(arr));
            http_response_local_only(
                "200 OK",
                "application/json",
                &JsonValue::Object(m).to_compact_string(),
            )
        }
        ("POST", "/v1/approvals/approve" | "/v1/approvals/reject") => {
            let Ok(v) = json::parse(body) else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let Some(id) = v.str_field("id") else {
                return STATIC_BAD_REQUEST.to_vec();
            };
            let approve = path.ends_with("/approve");
            let updated = state
                .lock()
                .expect("state lock poisoned")
                .decide_approval(id, approve);
            let mut m = BTreeMap::new();
            m.insert("ok".to_owned(), JsonValue::Bool(updated));
            m.insert("id".to_owned(), JsonValue::String(id.to_owned()));
            http_response_local_only(
                "200 OK",
                "application/json",
                &JsonValue::Object(m).to_compact_string(),
            )
        }
        _ => STATIC_NOT_FOUND.to_vec(),
    }
}

fn handle_connection(mut stream: TcpStream, state: &Mutex<BridgeState>, cached_spec: &[u8]) {
    let _ = stream.set_read_timeout(Some(Duration::from_millis(750)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(750)));

    let mut buf = Vec::with_capacity(2048);
    let mut chunk = [0u8; 4096];
    let mut header_end = None;
    let mut content_length = 0usize;

    loop {
        match stream.read(&mut chunk) {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                if buf.len() + n > MAX_HTTP_BYTES {
                    let _ = stream.write_all(STATIC_BAD_REQUEST);
                    return;
                }
                buf.extend_from_slice(&chunk[..n]);
                if header_end.is_none()
                    && let Some(pos) = find_header_end(&buf)
                {
                    header_end = Some(pos);
                    if let Ok(head) = std::str::from_utf8(&buf[..pos]) {
                        match parse_content_length(head) {
                            Ok(len) if len <= MAX_HTTP_BYTES => content_length = len,
                            _ => {
                                let _ = stream.write_all(STATIC_BAD_REQUEST);
                                return;
                            }
                        }
                    }
                }
                if let Some(end) = header_end
                    && buf.len() >= end.saturating_add(4).saturating_add(content_length)
                {
                    break;
                }
            }
        }
    }

    let response = handle_raw_http_bytes(&buf, state, cached_spec);
    let _ = stream.write_all(&response);
}

/// Parses a raw HTTP/1.1 byte buffer and routes it through the `capslock/0.1` bridge.
pub fn handle_raw_http_bytes(
    buf: &[u8],
    state: &Mutex<BridgeState>,
    cached_spec: &[u8],
) -> Vec<u8> {
    if buf.len() > MAX_HTTP_BYTES {
        return STATIC_BAD_REQUEST.to_vec();
    }
    let Some(end) = find_header_end(buf) else {
        return STATIC_BAD_REQUEST.to_vec();
    };
    let Ok(head) = std::str::from_utf8(&buf[..end]) else {
        return STATIC_BAD_REQUEST.to_vec();
    };
    let Some(request_line) = head.lines().next() else {
        return STATIC_BAD_REQUEST.to_vec();
    };
    let mut parts = request_line.split_whitespace();
    let (Some(method), Some(target)) = (parts.next(), parts.next()) else {
        return STATIC_BAD_REQUEST.to_vec();
    };
    let req_path = target.split_once('?').map_or(target, |(p, _)| p);
    if is_privileged_local_route(req_path) {
        let port = state.lock().expect("state lock poisoned").port;
        if method == "OPTIONS" || !is_trusted_local_origin(head, port) {
            return STATIC_FORBIDDEN.to_vec();
        }
    }
    let Ok(content_length) = parse_content_length(head) else {
        return STATIC_BAD_REQUEST.to_vec();
    };
    if content_length > MAX_HTTP_BYTES {
        return STATIC_BAD_REQUEST.to_vec();
    }
    let body_start = end.saturating_add(4).min(buf.len());
    let body_end = body_start.saturating_add(content_length).min(buf.len());
    let body = std::str::from_utf8(&buf[body_start..body_end]).unwrap_or("");
    route_request(method, target, body, state, cached_spec)
}

fn is_privileged_local_route(path: &str) -> bool {
    path.starts_with("/v1/approvals")
}

fn is_trusted_local_origin(headers: &str, port: u16) -> bool {
    let mut origin: Option<&str> = None;
    let mut fetch_site: Option<&str> = None;
    for line in headers.lines().skip(1) {
        if let Some((name, val)) = line.split_once(':') {
            let trimmed_name = name.trim();
            if trimmed_name.eq_ignore_ascii_case("origin") {
                origin = Some(val.trim());
            } else if trimmed_name.eq_ignore_ascii_case("sec-fetch-site") {
                fetch_site = Some(val.trim());
            }
        }
    }
    if let Some(site) = fetch_site
        && !site.eq_ignore_ascii_case("same-origin")
        && !site.eq_ignore_ascii_case("none")
    {
        return false;
    }
    if let Some(orig) = origin {
        let allowed_ip = format!("http://127.0.0.1:{port}");
        let allowed_host = format!("http://localhost:{port}");
        return orig.eq_ignore_ascii_case(&allowed_ip) || orig.eq_ignore_ascii_case(&allowed_host);
    }
    true
}

fn http_response_local_only(status: &str, content_type: &str, body: &str) -> Vec<u8> {
    let len = body.len();
    format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {len}\r\nConnection: close\r\n\r\n{body}"
    )
    .into_bytes()
}

/// Builds the pre-rendered static HTTP/1.1 response for `GET /v1/spec`.
pub fn build_spec_response_bytes(state: &BridgeState) -> Vec<u8> {
    build_spec_response(state).to_vec()
}

fn find_header_end(buf: &[u8]) -> Option<usize> {
    buf.windows(4).position(|w| w == b"\r\n\r\n")
}

fn parse_content_length(headers: &str) -> Result<usize, ()> {
    for line in headers.lines().skip(1) {
        if let Some((name, val)) = line.split_once(':')
            && name.trim().eq_ignore_ascii_case("content-length")
        {
            return val.trim().parse::<usize>().map_err(|_| ());
        }
    }
    Ok(0)
}

fn build_spec_response(state: &BridgeState) -> Arc<[u8]> {
    let mut m = BTreeMap::new();
    m.insert("ok".to_owned(), JsonValue::Bool(true));
    m.insert(
        "spec".to_owned(),
        JsonValue::String(SPEC_VERSION.to_owned()),
    );
    m.insert(
        "client".to_owned(),
        JsonValue::String(state.client_name.clone()),
    );
    m.insert(
        "platform".to_owned(),
        JsonValue::String(state.platform_tag.clone()),
    );
    m.insert("port".to_owned(), JsonValue::Number(f64::from(state.port)));
    m.insert(
        "capabilities".to_owned(),
        JsonValue::Array(
            VALID_CAPABILITIES
                .iter()
                .map(|c| JsonValue::String((*c).to_owned()))
                .collect(),
        ),
    );
    m.insert(
        "overlayURL".to_owned(),
        JsonValue::String(format!("http://127.0.0.1:{}/v1/overlay", state.port)),
    );
    m.insert(
        "hudURL".to_owned(),
        JsonValue::String(format!("http://127.0.0.1:{}/v1/hud", state.port)),
    );
    let body = JsonValue::Object(m).to_compact_string();
    Arc::from(http_response("200 OK", "application/json", &body))
}

fn format_params_response(
    game_id: &str,
    params_state: &GameParamState,
    actions: &[QueuedAction],
) -> String {
    let mut m = BTreeMap::new();
    m.insert("ok".to_owned(), JsonValue::Bool(true));
    m.insert("gameId".to_owned(), JsonValue::String(game_id.to_owned()));
    #[expect(
        clippy::cast_precision_loss,
        reason = "monotonic param version fits cleanly in f64"
    )]
    m.insert(
        "version".to_owned(),
        JsonValue::Number(params_state.version as f64),
    );
    let mut pm = BTreeMap::new();
    for (k, &v) in &params_state.params {
        pm.insert(k.clone(), JsonValue::Number(v));
    }
    m.insert("params".to_owned(), JsonValue::Object(pm));
    if !actions.is_empty() {
        let arr = actions
            .iter()
            .map(|a| {
                let mut am = BTreeMap::new();
                am.insert(
                    "actionId".to_owned(),
                    JsonValue::String(a.action_id.clone()),
                );
                #[expect(
                    clippy::cast_precision_loss,
                    reason = "epoch ms fits in 53-bit IEEE-754 mantissa"
                )]
                am.insert(
                    "issuedAtMs".to_owned(),
                    JsonValue::Number(a.issued_at_ms as f64),
                );
                JsonValue::Object(am)
            })
            .collect();
        m.insert("actions".to_owned(), JsonValue::Array(arr));
    }
    JsonValue::Object(m).to_compact_string()
}

fn http_response(status: &str, content_type: &str, body: &str) -> Vec<u8> {
    let len = body.len();
    format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\n{CORS_HEADERS}Content-Length: {len}\r\nConnection: close\r\n\r\n{body}"
    )
    .into_bytes()
}

fn epoch_ms() -> u64 {
    let dur = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    u64::try_from(dur.as_millis()).unwrap_or(u64::MAX)
}

/// Formats current UTC timestamp as compact ISO-8601 (`YYYY-MM-DDTHH:MM:SSZ`) without external crates.
pub fn iso8601_now() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    format_unix_iso8601(secs)
}

/// Converts Unix epoch seconds to an ISO-8601 UTC string (`YYYY-MM-DDTHH:MM:SSZ`).
pub fn format_unix_iso8601(secs: u64) -> String {
    let days = secs / 86_400;
    let rem = secs % 86_400;
    let hour = rem / 3600;
    let minute = (rem % 3600) / 60;
    let second = rem % 60;

    // Howard Hinnant civil-from-days algorithm (Gregorian proleptic calendar).
    let z = days + 719_468;
    let era = z / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };

    format!("{year:04}-{m:02}-{d:02}T{hour:02}:{minute:02}:{second:02}Z")
}

/// Convenience helper returning the default `capslock/0.1` loopback port (`1337`).
pub const fn default_port() -> u16 {
    DEFAULT_BRIDGE_PORT
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::builtin_web_worlds;

    #[test]
    fn delta_polling_action_queue_and_approval_gate() {
        let state = Mutex::new(BridgeState::new(
            "capslock-omarchy",
            "omarchy",
            1337,
            ThemePalette::openmono(),
            builtin_web_worlds(),
        ));
        let spec = build_spec_response(&state.lock().expect("lock"));

        // Register session
        let r1 = route_request(
            "POST",
            "/v1/live/session",
            r#"{"gameId":"swingverse","title":"Swingverse","tunables":[{"key":"gravity","value":1.0}]}"#,
            &state,
            &spec,
        );
        let r1s = String::from_utf8(r1).expect("utf8");
        assert!(r1s.contains("\"version\":1"));

        // Unchanged delta poll returns zero-alloc static response
        let r2 = route_request(
            "GET",
            "/v1/live/params?gameId=swingverse&sinceVersion=1",
            "",
            &state,
            &spec,
        );
        assert_eq!(r2.as_slice(), STATIC_UNCHANGED_JSON);

        // Enqueue action -> delta poll delivers it immediately
        let _ = route_request(
            "POST",
            "/v1/live/action",
            r#"{"gameId":"swingverse","actionId":"restart-run"}"#,
            &state,
            &spec,
        );
        let r3 = String::from_utf8(route_request(
            "GET",
            "/v1/live/params?gameId=swingverse&sinceVersion=1",
            "",
            &state,
            &spec,
        ))
        .expect("utf8");
        assert!(r3.contains("restart-run"));

        // Agent proposal MUST queue in Human Approval Gate
        let r4 = String::from_utf8(route_request(
            "POST",
            "/v1/live/params/push",
            r#"{"gameId":"swingverse","patch":{"gravity":0.85},"proposedBy":"@maya/claude","reason":"Low-G mode"}"#,
            &state,
            &spec,
        ))
        .expect("utf8");
        assert!(r4.contains("awaiting_approval"));
        assert_eq!(state.lock().expect("lock").pending_approval_count(), 1);

        // Waybar payload reflects warning state for pending approval
        let wb =
            String::from_utf8(route_request("GET", "/v1/waybar", "", &state, &spec)).expect("utf8");
        assert!(wb.contains("\"class\":\"warning\""));

        // Approving applies tunable patch & bumps version (and re-approving returns ok=false)
        let approve1 = String::from_utf8(route_request(
            "POST",
            "/v1/approvals/approve",
            r#"{"id":"apr-1"}"#,
            &state,
            &spec,
        ))
        .expect("utf8");
        assert!(approve1.contains("\"ok\":true"));
        let approve2 = String::from_utf8(route_request(
            "POST",
            "/v1/approvals/approve",
            r#"{"id":"apr-1"}"#,
            &state,
            &spec,
        ))
        .expect("utf8");
        assert!(approve2.contains("\"ok\":false"));
        assert_eq!(state.lock().expect("lock").pending_approval_count(), 0);
        let r5 = String::from_utf8(route_request(
            "GET",
            "/v1/live/params?gameId=swingverse&sinceVersion=1",
            "",
            &state,
            &spec,
        ))
        .expect("utf8");
        assert!(r5.contains("\"version\":2"));
        assert!(r5.contains("0.85"));
    }

    #[test]
    fn taken_port_falls_back_to_the_next_one() {
        let taken = TcpListener::bind(("0.0.0.0", 0)).expect("bind occupant");
        let taken_port = taken.local_addr().expect("addr").port();
        let free_port = TcpListener::bind(("127.0.0.1", 0))
            .and_then(|l| l.local_addr())
            .expect("free port")
            .port();
        let state = Arc::new(Mutex::new(BridgeState::new(
            "capslock-linux",
            "linux",
            taken_port,
            ThemePalette::openmono(),
            builtin_web_worlds(),
        )));

        let server = BridgeServer::start_on_first_free(&state, &[taken_port, free_port])
            .expect("falls back");
        assert_eq!(server.addr().port(), free_port);
        assert_eq!(state.lock().expect("lock").port, free_port);

        assert!(BridgeServer::start_on_first_free(&state, &[taken_port]).is_err());
        assert_eq!(crate::protocol::BRIDGE_PORTS, [1337, 4820]);
    }

    #[test]
    fn live_run_emits_verifiable_ghost_receipt() {
        let state = Mutex::new(BridgeState::new(
            "capslock-windows",
            "windows",
            1337,
            ThemePalette::openmono(),
            builtin_web_worlds(),
        ));
        let spec = build_spec_response(&state.lock().expect("lock"));
        let raw = String::from_utf8(route_request(
            "POST",
            "/v1/live/run",
            r#"{"gameId":"hexgl","seed":"daily","playerName":"sam","score":12000,"elapsedMs":51200,"checkpoints":[15000,33000,51200]}"#,
            &state,
            &spec,
        ))
        .expect("utf8");
        let (_, body) = raw.split_once("\r\n\r\n").expect("http split");
        let parsed = json::parse(body).expect("valid json");
        let receipt = GhostReceipt::from_json(parsed.field("receipt").expect("receipt"))
            .expect("decode receipt");
        assert!(receipt.verify());
    }
}
