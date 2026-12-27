// CAPSLOCK Live Bridge — auto-injects capslock-live.js from local CAPSLOCK daemon (1337, or 4820 if taken)
// Runs inside your real Chrome profile so cookies, Google/X/Discord logins & WebGPU stay 100% intact.
(() => {
  if (window.__CAPSLOCK_BRIDGE_LOADED__ || window.__SHIFT_BRIDGE_LOADED__) return;
  window.__CAPSLOCK_BRIDGE_LOADED__ = true;
  window.__SHIFT_BRIDGE_LOADED__ = true;

  const load = ([port, ...rest]) => {
    if (!port) return; // CAPSLOCK is not running
    const script = document.createElement("script");
    script.src = `http://127.0.0.1:${port}/v1/sdk/capslock-live.js?auto=1`;
    script.async = true;
    script.onerror = () => {
      script.remove();
      load(rest);
    };
    (document.head || document.documentElement).appendChild(script);
  };
  load([1337, 4820]);
})();
