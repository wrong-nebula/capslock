// CAPSLOCK Live Bridge — auto-injects capslock-live.js from local CAPSLOCK daemon (:4820)
// Runs inside your real Chrome profile so cookies, Google/X/Discord logins & WebGPU stay 100% intact.
(() => {
  if (window.__CAPSLOCK_BRIDGE_LOADED__ || window.__SHIFT_BRIDGE_LOADED__) return;
  window.__CAPSLOCK_BRIDGE_LOADED__ = true;
  window.__SHIFT_BRIDGE_LOADED__ = true;

  const script = document.createElement("script");
  script.src = "http://127.0.0.1:4820/v1/sdk/capslock-live.js?auto=1";
  script.async = true;
  script.onerror = () => {
    // CAPSLOCK daemon not running — fail silently with zero console noise.
  };
  (document.head || document.documentElement).appendChild(script);
})();
