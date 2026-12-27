//! Zero-dependency `capslock/0.1` open protocol core library.
//!
//! Provides RFC 6234 SHA-256 ghost receipts, strict RFC 8259 JSON parsing, `capslock/0.1`
//! manifest and `capslock://` portal URI validation, Valve VDF/ACF, Epic `.item`, Heroic,
//! and Omarchy `colors.toml` parsers, and the `127.0.0.1:1337` local overlay bridge.

pub mod bridge;
pub mod json;
pub mod overlay_ui;
pub mod parsers;
pub mod protocol;
pub mod sha256;

pub use bridge::{
    AgentApproval, ApprovalStatus, BridgeServer, BridgeState, LiveTelemetry, RichPresence,
};
pub use json::{JsonValue, ParseJsonError};
pub use protocol::{
    BRIDGE_PORTS, DEFAULT_BRIDGE_PORT, DiscoveredWorld, FALLBACK_BRIDGE_PORT, GhostReceipt, LaunchTargets, ManifestValidationError,
    ParsePortalUriError, PortalUri, SPEC_VERSION, ThemePalette, WorldAction, WorldManifest,
    WorldSource, builtin_web_worlds, validate_manifest_json,
};
