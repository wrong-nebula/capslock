# CapslockBridge.gd — Drop-in Godot 4 Adapter for CAPSLOCK Open Standard (capslock/0.1)
# Attach as an Autoload singleton. Silently no-ops if no local overlay daemon is running.
extends Node

const ENDPOINT := "http://127.0.0.1:1337"
var game_id: String = "godot-world"
var _http: HTTPRequest

func _ready() -> void:
	_http = HTTPRequest.new()
	_http.timeout = 1.5
	add_child(_http)

func start_session(id: String, title: String, tunables: Array = []) -> void:
	game_id = id
	_post("/v1/live/session", {
		"gameId": game_id,
		"title": title,
		"platform": "godot4",
		"tunables": tunables,
	})

func emit_telemetry(score: int, elapsed_ms: int, delta_ms: int = 0, checkpoint: String = "", speed_kmh: float = 0.0) -> void:
	var payload := {
		"gameId": game_id,
		"score": score,
		"elapsedMs": max(0, elapsed_ms),
		"deltaMs": delta_ms,
		"state": "playing",
	}
	if checkpoint != "":
		payload["checkpoint"] = checkpoint
	if speed_kmh > 0.0:
		payload["speedKmh"] = speed_kmh
	_post("/v1/live/telemetry", payload)

func finish_run(score: int, elapsed_ms: int, ghost_hash: String = "") -> void:
	_post("/v1/live/run", {
		"gameId": game_id,
		"score": score,
		"elapsedMs": max(0, elapsed_ms),
		"ghostHash": ghost_hash,
	})

func _post(path: String, body: Dictionary) -> void:
	if _http.get_http_client_status() != HTTPClient.STATUS_DISCONNECTED:
		return
	var headers := PackedStringArray(["Content-Type: application/json"])
	_http.request(ENDPOINT + path, headers, HTTPClient.METHOD_POST, JSON.stringify(body))
