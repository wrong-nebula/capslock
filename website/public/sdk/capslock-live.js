/**
 * capslock-live.js — Drop-in Cross-Platform Live-Ops, Ghost Racing & Platform SDK Bridge
 *
 * Works natively in any Three.js/WebGPU/Canvas game OR injected on-the-fly via bookmarklet:
 *   javascript:(s=>{s.src='http://127.0.0.1:1337/v1/sdk/capslock-live.js?auto=1';document.head.appendChild(s)})(document.createElement('script'))
 *
 * Auto-detects host SDKs & UI controls across:
 *   - Clay (clay.now / window.clay + exposed sliders)
 *   - Spawn (spawn.co multiplayer worlds)
 *   - OpenGame (opengame.io / @opengamehq/sdk)
 *   - Astrocade (astrocade.com)
 *   - Remix (remix.gg / @remix-gg/sdk / window.FarcadeSDK)
 *   - Any generic web game (Universal DOM <input type="range"> live slider bridge!)
 */
(function (global) {
  const DEFAULT_ENDPOINT = "http://127.0.0.1:1337";
  // CAPSLOCK uses 1337, or 4820 when another program has 1337. Older versions only use 4820.
  const ENDPOINTS = [DEFAULT_ENDPOINT, "http://127.0.0.1:4820"];
  // When the app itself served this file, that address is the right one.
  const SERVED_FROM = (() => {
    const src = (typeof document !== "undefined" && document.currentScript && document.currentScript.src) || "";
    const match = /^http:\/\/127\.0\.0\.1:\d+(?=\/v1\/sdk\/)/.exec(src);
    return match ? match[0] : "";
  })();

  const ShiftLive = {
    endpoint: DEFAULT_ENDPOINT,
    gameId: "",
    platform: "local",
    seed: "",
    connected: false,
    paramsVersion: -1,
    params: {},
    adapterName: "native",
    _domSliders: {},
    _pollTimer: null,
    _lastTelemetryAt: -Infinity,
    _onParams: null,
    _onConnection: null,

    async init(opts = {}) {
      this.endpoint = opts.endpoint || SERVED_FROM || (await this._findEndpoint());
      this.gameId = opts.gameId || this._slugFromLocation();
      this.platform = opts.platform || this.detectPlatform();
      this.seed = opts.seed || this._seedFromLocation() || new Date().toISOString().slice(0, 10);
      this._onParams = typeof opts.onParams === "function" ? opts.onParams : null;
      this._onConnection = typeof opts.onConnection === "function" ? opts.onConnection : null;

      let tunables = Array.isArray(opts.tunables) ? opts.tunables : [];
      if (tunables.length === 0) {
        const clayTunables = this.discoverClayControls();
        const domTunables = opts.discoverDOMSliders !== false ? this.discoverDOMSliders() : [];
        tunables = clayTunables.length > 0 ? clayTunables : domTunables;
      }
      tunables.forEach((t) => {
        this.params[t.key] = t.value;
      });

      try {
        const res = await this._post("/v1/live/session", {
          gameId: this.gameId,
          title: opts.title || document.title || this.gameId,
          platform: this.platform,
          url: location.href,
          seed: this.seed,
          tunables,
        });
        if (res && res.ok) {
          this._setConnected(true);
          this._applyParamResponse(res);
        }
      } catch (_) {
        this._setConnected(false);
      }

      this._startParamPolling(opts.pollMs || 300);
      return this.connected;
    },

    /** Finds the port CAPSLOCK is on, and makes sure it is CAPSLOCK before anything is sent to it. */
    async _findEndpoint() {
      for (const endpoint of ENDPOINTS) {
        try {
          const r = await fetch(`${endpoint}/v1/spec`);
          const spec = r.ok ? await r.json() : null;
          if (spec && String(spec.spec).startsWith("capslock/")) return endpoint;
        } catch (_) {}
      }
      return DEFAULT_ENDPOINT;
    },

    /**
     * Zero-config auto-attach for clay.now, spawn.co, opengame.io, astrocade.com, remix.gg, or any page.
     * Bridges detected host SDK score/gameOver events and live DOM sliders straight to Shift.app.
     */
    async autoAttach() {
      const platform = this.detectPlatform();
      const clayTunables = this.discoverClayControls();
      const tunables = clayTunables.length > 0 ? clayTunables : this.discoverDOMSliders();

      await this.init({
        gameId: this._slugFromLocation(),
        title: (document.title || platform).slice(0, 64),
        platform: `${platform} · auto-bridge`,
        tunables,
        onParams: (updated) => {
          this.applyToClayControls(updated);
          this.applyToDOMSliders(updated);
        },
      });

      // Attach host-specific adapters when globals exist
      if (platform === "clay" || global.clay || global.__CAPSLOCK_CLAY_BRIDGE__ || global.__CREATIVE_CONTROLS__) {
        this._bridgeClaySDK();
      } else if (platform === "remix" || global.FarcadeSDK) {
        this._bridgeRemixSDK();
      } else if (platform === "opengame" || global.OpenGameSDK) {
        this._bridgeOpenGameSDK();
      } else if (platform === "spawn") {
        this.adapterName = "spawn-world";
      } else if (platform === "astrocade") {
        this.adapterName = "astrocade-arcade";
      } else if (platform === "meshy") {
        this.adapterName = "meshy-threert";
      } else if (platform === "swingverse") {
        this.adapterName = "swingverse-threejs";
      } else if (platform === "hexgl") {
        this.adapterName = "hexgl-webgl";
      }

      console.log(`[CapslockLive] Attached (${this.adapterName}) → ${this.endpoint} · ${tunables.length} DOM sliders bridged`);
      return this;
    },

    detectPlatform() {
      const host = (location.hostname || "").toLowerCase();
      if (host.includes("clay.now") || host.includes("clay.wrong.systems") || global.clay || global.__CAPSLOCK_CLAY_BRIDGE__) return "clay";
      if (host.includes("spawn.co")) return "spawn";
      if (host.includes("swingverse.app")) return "swingverse";
      if (host.includes("hexgl.bkcore.com")) return "hexgl";
      if (host.includes("opengame.io") || global.OpenGameSDK) return "opengame";
      if (host.includes("astrocade.com")) return "astrocade";
      if (host.includes("remix.gg") || global.FarcadeSDK) return "remix";
      if (host.includes("meshy.land")) return "meshy";
      if (host.includes("itch.io")) return "itch";
      if (host.includes("rosebud.ai")) return "rosebud";
      if (host.includes("spline.design")) return "spline";
      if (host.includes("spatial.io")) return "spatial";
      if (host.includes("huggingface.co") || host.includes(".hf.space")) return "hfSpaces";
      if (host.includes("xbox.com") || host.includes("geforcenow.com")) return "cloud";
      return host || "local";
    },

    /**
     * Universal Clay-style DOM Slider Bridge:
     * Discovers <input type="range"> controls on the page so SHIFT's Live-Ops sliders
     * and Voice T0 ("set gravity to 0.6") can drive any web game live.
     */
    discoverDOMSliders() {
      if (typeof document === "undefined") return [];
      const inputs = Array.from(document.querySelectorAll('input[type="range"]'));
      this._domSliders = {};
      const tunables = [];

      inputs.slice(0, 12).forEach((el, idx) => {
        const labelEl = el.id ? document.querySelector(`label[for="${el.id}"]`) : el.closest("label");
        const rawLabel =
          (labelEl && labelEl.textContent) ||
          el.getAttribute("aria-label") ||
          el.name ||
          el.id ||
          `Param ${idx + 1}`;
        const label = rawLabel.replace(/\s+/g, " ").trim().slice(0, 28) || `Param ${idx + 1}`;
        const baseKey = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `param_${idx + 1}`;
        let key = baseKey;
        let suffix = 2;
        while (Object.prototype.hasOwnProperty.call(this._domSliders, key)) {
          key = `${baseKey}_${suffix++}`;
        }

        const parsedMin = el.min !== "" ? Number(el.min) : 0;
        const parsedMax = el.max !== "" ? Number(el.max) : 100;
        let minValue = Number.isFinite(parsedMin) ? parsedMin : 0;
        let maxValue = Number.isFinite(parsedMax) ? parsedMax : 100;
        if (minValue > maxValue) {
          const tmp = minValue;
          minValue = maxValue;
          maxValue = tmp;
        }
        const rawStep = el.step && el.step !== "any" ? Number(el.step) : (maxValue - minValue) / 20;
        const step = Number.isFinite(rawStep) && rawStep > 0 ? rawStep : 0.1;
        const rawVal = Number(el.value);
        const value = Number.isFinite(rawVal)
          ? Math.min(Math.max(rawVal, minValue), maxValue)
          : minValue;

        this._domSliders[key] = el;
        tunables.push({ key, label, value, minValue, maxValue, step, unit: "" });
      });

      return tunables;
    },

    applyToDOMSliders(updatedParams) {
      Object.entries(updatedParams || {}).forEach(([key, val]) => {
        const el = this._domSliders[key];
        if (!el) return;
        const strVal = String(val);
        if (el.value !== strVal) {
          el.value = strVal;
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
    },

    /**
     * Zero-code Clay Code -> Controls discovery:
     * Reads global.__CAPSLOCK_CLAY_BRIDGE__ / global.__CREATIVE_CONTROLS__ numeric knobs
     * so Clay's @ui sliders automatically bind into CAPSLOCK's Live-Ops HUD & Voice commands.
     */
    discoverClayControls() {
      const bridge = global.__CAPSLOCK_CLAY_BRIDGE__;
      const source =
        bridge && typeof bridge.getControls === "function"
          ? bridge.getControls()
          : global.__CREATIVE_CONTROLS__;
      if (!source || typeof source !== "object") return [];
      const tunables = [];
      Object.entries(source).slice(0, 12).forEach(([key, rawVal]) => {
        if (typeof rawVal !== "number" || !Number.isFinite(rawVal)) return;
        const abs = Math.abs(rawVal);
        const maxValue = abs <= 1 ? 2 : Math.ceil(abs * 3);
        const minValue = rawVal < 0 ? -maxValue : 0;
        const step = maxValue <= 2 ? 0.05 : Number(((maxValue - minValue) / 40).toFixed(3));
        const label = key
          .replace(/([a-z])([A-Z])/g, "$1 $2")
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
        tunables.push({ key, label, value: rawVal, minValue, maxValue, step, unit: "" });
      });
      return tunables;
    },

    applyToClayControls(updatedParams) {
      if (!updatedParams || typeof updatedParams !== "object") return;
      const bridge = global.__CAPSLOCK_CLAY_BRIDGE__;
      if (bridge && typeof bridge.applyControls === "function") {
        bridge.applyControls(updatedParams);
      } else if (global.__CREATIVE_CONTROLS__ && typeof global.__CREATIVE_CONTROLS__ === "object") {
        Object.assign(global.__CREATIVE_CONTROLS__, updatedParams);
        if (typeof window !== "undefined" && typeof CustomEvent !== "undefined") {
          window.dispatchEvent(new CustomEvent("creative-os:controls", { detail: updatedParams }));
        }
      }
      // Forward to sandboxed Clay playground iframes when hosted in Clay Studio
      if (typeof document !== "undefined") {
        document.querySelectorAll("iframe").forEach((frame) => {
          try {
            frame.contentWindow &&
              frame.contentWindow.postMessage(
                { protocol: "capslock.live.v1", values: updatedParams },
                "*"
              );
          } catch (_) {}
        });
      }
    },

    _seedFromLocation() {
      try {
        const sp = new URLSearchParams(location.search || "");
        const raw = sp.get("seed");
        if (raw) return raw.slice(0, 96);
      } catch (_) {}
      return "";
    },

    _bridgeClaySDK() {
      this.adapterName = global.__CAPSLOCK_CLAY_BRIDGE__ ? "clay-creative-os:controls" : "window.clay";
      if (typeof window !== "undefined" && !window.__capslockClayGhostBound) {
        window.__capslockClayGhostBound = true;
        window.addEventListener("message", (evt) => {
          const d = evt.data;
          if (d && d.protocol === "capslock.ghost.v1" && d.event === "run") {
            this.submitRun({
              score: Number(d.score) || 0,
              elapsedMs: Number(d.elapsedMs) || 0,
              checkpoints: Array.isArray(d.checkpoints) ? d.checkpoints : [],
            });
          }
        });
      }
      const clay = global.clay;
      if (!clay || !clay.leaderboard || typeof clay.leaderboard.submit !== "function") return;
      if (clay.leaderboard.submit.__shiftWrapped) return;
      const origSubmit = clay.leaderboard.submit.bind(clay.leaderboard);
      const wrapped = (score, ...rest) => {
        this.submitRun({ score: Number(score) || 0, elapsedMs: Math.round(performance.now()) });
        return origSubmit(score, ...rest);
      };
      wrapped.__shiftWrapped = true;
      clay.leaderboard.submit = wrapped;
    },

    _bridgeRemixSDK() {
      this.adapterName = "@remix-gg/sdk";
      const sdk = global.FarcadeSDK;
      const actions = sdk && sdk.singlePlayer && sdk.singlePlayer.actions;
      if (!actions || typeof actions.gameOver !== "function") return;
      if (actions.gameOver.__shiftWrapped) return;
      const origGameOver = actions.gameOver.bind(actions);
      const wrapped = (payload, ...rest) => {
        const score = payload && typeof payload.score === "number" ? payload.score : 0;
        this.submitRun({ score, elapsedMs: Math.round(performance.now()) });
        return origGameOver(payload, ...rest);
      };
      wrapped.__shiftWrapped = true;
      actions.gameOver = wrapped;
    },

    _bridgeOpenGameSDK() {
      this.adapterName = "@opengamehq/sdk";
      const og = global.OpenGameSDK;
      if (!og || typeof og.submitScore !== "function") return;
      if (og.submitScore.__shiftWrapped) return;
      const origSubmit = og.submitScore.bind(og);
      const wrapped = (score, ...rest) => {
        this.submitRun({ score: Number(score) || 0, elapsedMs: Math.round(performance.now()) });
        return origSubmit(score, ...rest);
      };
      wrapped.__shiftWrapped = true;
      og.submitScore = wrapped;
    },

    telemetry({ score = 0, elapsedMs = 0, deltaMs = 0, state = "playing", rivalName = "", checkpoint = undefined, speedKmh = undefined } = {}) {
      const now = performance.now();
      const isTerminalState = state !== "playing";
      if (!isTerminalState && now - this._lastTelemetryAt < 110) return;
      this._lastTelemetryAt = now;

      this._post("/v1/live/telemetry", {
        gameId: this.gameId,
        score: Math.round(score),
        elapsedMs: Math.round(elapsedMs),
        deltaMs: Math.round(deltaMs),
        state,
        rivalName,
        checkpoint,
        speedKmh,
      })
        .then(() => this._setConnected(true))
        .catch(() => this._setConnected(false));
    },

    async submitRun({ score = 0, elapsedMs = 0, playerName = "You", checkpoints = [] } = {}) {
      const ghostHash = "gh_" + Math.random().toString(36).slice(2, 10);
      try {
        return await this._post("/v1/live/run", {
          gameId: this.gameId,
          seed: this.seed,
          playerName,
          score: Math.round(score),
          elapsedMs: Math.round(elapsedMs),
          ghostHash,
          checkpoints,
        });
      } catch (_) {
        return null;
      }
    },

    async getGhosts() {
      try {
        const url = `${this.endpoint}/v1/live/ghosts?gameId=${encodeURIComponent(this.gameId)}&seed=${encodeURIComponent(this.seed)}`;
        const r = await fetch(url);
        if (!r.ok) return [];
        this._setConnected(true);
        return await r.json();
      } catch (_) {
        this._setConnected(false);
        return [];
      }
    },

    async proposePatch(patch, { proposedBy = "@game/director", reason = "Auto-balance proposal", requireApproval = true } = {}) {
      try {
        return await this._post("/v1/live/params/push", {
          gameId: this.gameId,
          patch,
          proposedBy,
          reason,
          requireApproval,
        });
      } catch (_) {
        return null;
      }
    },

    async challengeFriend(friendId, ghostHash) {
      try {
        return await this._post("/v1/live/challenge", {
          friendId,
          gameId: this.gameId,
          seed: this.seed,
          ghostHash: ghostHash || "",
          deepLink: location.href,
        });
      } catch (_) {
        return null;
      }
    },

    _slugFromLocation() {
      const raw = `${location.hostname || "local"}-${location.pathname || "game"}`;
      return raw.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "web-game";
    },

    _startParamPolling(ms) {
      if (this._pollTimer) clearInterval(this._pollTimer);
      this._pollTimer = setInterval(async () => {
        try {
          const r = await fetch(`${this.endpoint}/v1/live/params?gameId=${encodeURIComponent(this.gameId)}`);
          if (!r.ok) return;
          const data = await r.json();
          this._setConnected(true);
          this._applyParamResponse(data);
        } catch (_) {
          this._setConnected(false);
        }
      }, ms);
    },

    _applyParamResponse(data) {
      if (!data || typeof data.version !== "number" || !Number.isFinite(data.version)) return;
      if (data.version <= this.paramsVersion) return;
      this.paramsVersion = data.version;
      if (data.params && typeof data.params === "object") {
        this.params = { ...this.params, ...data.params };
        if (this._onParams) this._onParams(this.params, data.version);
      }
    },

    _setConnected(flag) {
      if (this.connected !== flag) {
        this.connected = flag;
        if (this._onConnection) this._onConnection(flag);
      }
    },

    async _post(path, payload) {
      const r = await fetch(this.endpoint + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return r.ok ? r.json() : null;
    },
  };

  global.CapslockLive = ShiftLive;
  global.ShiftLive = ShiftLive;
  if (!global.capslock) {
    global.capslock = ShiftLive;
  }

  // Auto-bootstrap when loaded via 1-line bookmarklet (?auto=1)
  if (typeof document !== "undefined" && document.currentScript && document.currentScript.src.includes("auto=1")) {
    ShiftLive.autoAttach();
  }
})(typeof window !== "undefined" ? window : globalThis);
