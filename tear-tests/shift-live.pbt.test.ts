import { expect } from "bun:test";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/bun";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const shiftLiveSource = readFileSync(
  fileURLToPath(new URL("../web-sdk/capslock-live.js", import.meta.url)),
  "utf8",
);

function loadShiftLiveForHost(hostname: string, pathname: string) {
  const sandbox: Record<string, any> = {
    location: { hostname, pathname, href: `https://${hostname}${pathname}` },
    document: { title: "Game", querySelectorAll: () => [], querySelector: () => null, currentScript: null },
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
  return loader(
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
}

propTest(
  "_slugFromLocation produces safe URL slugs (<=48 chars, lowercase alnum/dash, never empty)",
  property(
    gen.string({ maxLength: 40 }),
    gen.string({ maxLength: 60 }),
    (host, path, cx) => {
      const sdk = loadShiftLiveForHost(host, path);
      const slug: string = sdk._slugFromLocation();
      cx.collect(slug === "web-game" ? "fallback" : "derived");
      expect(slug.length).toBeGreaterThan(0);
      expect(slug.length).toBeLessThanOrEqual(48);
      expect(/^[a-z0-9-]+$/.test(slug)).toBe(true);
      expect(slug.startsWith("-")).toBe(false);
      expect(slug.endsWith("-")).toBe(false);
    },
  ),
);

propTest(
  "_applyParamResponse is strictly monotonic across any sequence of versions",
  property(
    gen.array(
      gen.record({
        version: gen.int({ min: 0, max: 12 }),
        gravity: gen.int({ min: 35, max: 160 }).map((n) => n / 100),
      }),
      { minLength: 1, maxLength: 16 },
    ),
    (updates, cx) => {
      const sdk = loadShiftLiveForHost("meshy.land", "/");
      let maxSeen = -1;
      let expectedGravity: number | undefined;

      for (const u of updates) {
        sdk._applyParamResponse({ ok: true, version: u.version, params: { gravity: u.gravity } });
        if (u.version > maxSeen) {
          maxSeen = u.version;
          expectedGravity = u.gravity;
        }
        expect(sdk.paramsVersion).toBe(maxSeen);
        if (expectedGravity !== undefined) {
          expect(sdk.params.gravity).toBe(expectedGravity);
        }
      }
      cx.collect(maxSeen >= 6 ? "high-version" : "low-version");
    },
  ).example([[{ version: 1, gravity: 0.35 }, { version: 0, gravity: 0.35 }]]),
);

propTest(
  "detectPlatform maps every supported playable host consistently",
  property(
    gen.constantFrom(
      ["meshy.land", "meshy"],
      ["clay.now", "clay"],
      ["spawn.co", "spawn"],
      ["opengame.io", "opengame"],
      ["astrocade.com", "astrocade"],
      ["remix.gg", "remix"],
      ["dev.itch.io", "itch"],
      ["play.rosebud.ai", "rosebud"],
      ["app.spline.design", "spline"],
      ["www.spatial.io", "spatial"],
      ["www.xbox.com", "cloud"],
      ["play.geforcenow.com", "cloud"],
    ),
    ([host, expected]) => {
      const sdk = loadShiftLiveForHost(host, "/play");
      expect(sdk.detectPlatform()).toBe(expected);
    },
  ),
);
