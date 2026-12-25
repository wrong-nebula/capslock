import { expect } from "bun:test";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/bun";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const shiftLiveSource = readFileSync(
  fileURLToPath(new URL("../web-sdk/capslock-live.js", import.meta.url)),
  "utf8",
);

interface FakeSlider {
  id: string;
  name: string;
  min: string;
  max: string;
  step: string;
  value: string;
  ariaLabel: string | null;
  getAttribute: (k: string) => string | null;
  closest: () => null;
  dispatchEvent: () => void;
}

function runDiscoverDOMSliders(specs: Array<{ label: string; min: string; max: string; value: string; step: string }>) {
  const sliders: FakeSlider[] = specs.map((s, idx) => ({
    id: `s${idx}`,
    name: s.label,
    min: s.min,
    max: s.max,
    step: s.step,
    value: s.value,
    ariaLabel: s.label,
    getAttribute: (k: string) => (k === "aria-label" ? s.label : null),
    closest: () => null,
    dispatchEvent: () => {},
  }));

  const sandbox: Record<string, any> = {
    location: { hostname: "clay.now", pathname: "/", href: "https://clay.now/" },
    document: {
      title: "Sliders",
      querySelectorAll: () => sliders,
      querySelector: () => null,
      currentScript: null,
    },
    performance: { now: () => 0 },
    console: { log: () => {}, warn: () => {}, error: () => {} },
    setInterval: () => 1,
    clearInterval: () => {},
  };

  const loader = new Function(
    "window",
    "globalThis",
    "location",
    "document",
    "performance",
    "console",
    "setInterval",
    "clearInterval",
    "fetch",
    shiftLiveSource + "\nreturn window.ShiftLive;",
  );

  const sdk = loader(
    sandbox,
    sandbox,
    sandbox.location,
    sandbox.document,
    sandbox.performance,
    sandbox.console,
    sandbox.setInterval,
    sandbox.clearInterval,
    async () => ({ ok: false }),
  );

  return { sdk, tunables: sdk.discoverDOMSliders() as Array<any> };
}

propTest(
  "discoverDOMSliders produces unique keys, finite values, valid min <= max, and positive step",
  property(
    gen.array(
      gen.record({
        label: gen.constantFrom("Gravity", "gravity!", "Speed", "", "   ", "Jump Force"),
        min: gen.constantFrom("0", "10", "-5", "", "bad"),
        max: gen.constantFrom("1", "5", "100", "", "bad"),
        value: gen.constantFrom("0.5", "50", "", "NaN", "oops"),
        step: gen.constantFrom("0.1", "any", "0", "-1", ""),
      }),
      { minLength: 1, maxLength: 6 },
    ),
    (specs, cx) => {
      const { tunables } = runDiscoverDOMSliders(specs);
      const keys = tunables.map((t) => t.key);
      const uniqueKeys = new Set(keys);
      cx.collect(specs.length > 2 ? "multi-slider" : "few-sliders");

      expect(uniqueKeys.size).toBe(keys.length);
      for (const t of tunables) {
        expect(Number.isFinite(t.minValue)).toBe(true);
        expect(Number.isFinite(t.maxValue)).toBe(true);
        expect(t.minValue).toBeLessThanOrEqual(t.maxValue);
        expect(Number.isFinite(t.value)).toBe(true);
        expect(t.value).toBeGreaterThanOrEqual(t.minValue);
        expect(t.value).toBeLessThanOrEqual(t.maxValue);
        expect(Number.isFinite(t.step)).toBe(true);
        expect(t.step).toBeGreaterThan(0);
      }
    },
  ).example([
    [
      { label: "Gravity", min: "0", max: "1", value: "0.5", step: "0.1" },
      { label: "Gravity", min: "0", max: "1", value: "0.5", step: "0.1" },
    ],
  ]),
);
