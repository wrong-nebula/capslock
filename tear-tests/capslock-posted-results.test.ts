import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import "../web-sdk/neon-dash-sim.js";
import { createChallenge } from "../website/challenges";
import { handleRunRoutes } from "../website/runs";

const ORIGIN = "https://capslock.run";
const TODAY = "2026-12-28";
const Sim = (globalThis as any).NeonDashSim;

let sql: Database;
let db: any;
let now: number;

beforeEach(() => {
  sql = new Database(":memory:");
  for (const name of ["0008_challenges", "0015_verified_runs"]) {
    sql.exec(readFileSync(fileURLToPath(new URL(`../website/migrations/${name}.sql`, import.meta.url)), "utf8"));
  }
  db = {
    prepare: (query: string) => {
      let args: any[] = [];
      const statement = {
        bind: (...values: any[]) => ((args = values), statement),
        first: async () => sql.query(query).get(...args) ?? null,
        all: async () => ({ results: sql.query(query).all(...args) }),
        run: async () => (sql.query(query).run(...args), { success: true }),
      };
      return statement;
    },
  };
  now = Date.parse(`${TODAY}T12:00:00Z`);
  setSystemTime(now);
});
afterEach(() => {
  setSystemTime();
  sql.close();
});

const pass = (ms: number) => setSystemTime((now += ms));
const request = (path: string, body: unknown, origin = ORIGIN) =>
  new Request(ORIGIN + path, { method: "POST", headers: { origin }, body: JSON.stringify(body) });
async function call(path: string, body: unknown, origin?: string): Promise<any> {
  const res = (await handleRunRoutes(request(path, body, origin), db, ORIGIN, TODAY))!;
  return { status: res.status, ...((await res.json()) as object) };
}
const start = (body = {}) => call("/api/v1/runs", { slug: "neon-dash", seed: TODAY, ...body });
const finish = (id: string, inputs: unknown, extra = {}) => call(`/api/v1/runs/${id}/finish`, { inputs, ...extra });
async function publish(body: unknown): Promise<any> {
  const res = await createChallenge(request("/api/v1/challenges", body), db, ORIGIN, async (slug) => ({ slug, title: "Neon Dash" }));
  return { status: res.status, ...((await res.json()) as object) };
}

/** Plays with uneven frames, as a real screen does. */
function play(seed: string, frame: () => number) {
  const run = Sim.createRun(seed);
  const jumps: number[] = [];
  while (!run.over) {
    for (let i = frame(); i > 0 && !run.over; i--) Sim.step(run);
    const near = run.obstacles.some((o: any) => o.x + o.w > run.player.x && o.x - run.player.x < 95);
    if (near && run.player.y === Sim.GROUND_Y && Sim.jump(run)) jumps.push(run.ticks);
  }
  return { jumps, score: Math.round(run.score), elapsedMs: Sim.elapsedMs(run) };
}
const RUN = play(TODAY, () => 2);

test("the server gets the same result as the player, at any frame rate", () => {
  for (let i = 0; i < 200; i++) {
    const { jumps, score, elapsedMs } = play(`seed-${i}`, () => 1 + ((i * 7 + 3) % 6));
    expect(Sim.replay(`seed-${i}`, jumps)).toEqual({ score, elapsedMs });
  }
});

test("a real run is posted once, with the server's result", async () => {
  const { id } = await start();
  pass(RUN.elapsedMs + 200);
  expect(await finish(id, RUN.jumps, { value: 999_999 })).toMatchObject({ status: 200, kind: "score", value: RUN.score });
  const posted = await publish({ runId: id, handle: "maya", kind: "time", value: 999_999 });
  expect(posted.shareText).toContain(`${RUN.score} points`);
  expect((await publish({ runId: id, handle: "maya" })).status).toBe(409);
  expect(sql.query("SELECT kind, value FROM challenges").all()).toEqual([{ kind: "score", value: RUN.score }]);
});

test("typed, unfinished and made-up runs cannot be posted", async () => {
  const { id } = await start();
  for (const runId of [undefined, id, "0".repeat(32)]) {
    expect((await publish({ runId, slug: "neon-dash", handle: "cheat", kind: "score", value: 999_999 })).status).toBe(409);
  }
  expect(sql.query("SELECT COUNT(*) AS n FROM challenges").get()).toEqual({ n: 0 });
});

test("a run must take as long as it lasted", async () => {
  for (const ms of [0, RUN.elapsedMs - 300, RUN.elapsedMs * 1.02 + 3_100, RUN.elapsedMs * 10]) {
    const { id } = await start();
    pass(ms);
    expect((await finish(id, RUN.jumps)).status).toBe(422);
    pass(RUN.elapsedMs);
    expect((await finish(id, RUN.jumps)).status).toBe(409);
  }
});

test("impossible jumps are refused", async () => {
  for (const inputs of [[10, 20, 30], [50, 40], [-1], [1.5], ["1"], [10_000_000], "jump", null]) {
    const { id } = await start();
    pass(RUN.elapsedMs);
    expect((await finish(id, inputs)).status).toBe(422);
  }
});

test("players cannot pick a course, another game, or another site", async () => {
  expect((await start({ seed: "easy" })).seed).toBe(TODAY);
  expect((await start({ slug: "hexgl" })).status).toBe(404);
  expect((await start({ slug: "constructor" })).status).toBe(404);
  expect((await call("/api/v1/runs", { slug: "neon-dash" }, "https://evil.example")).status).toBe(403);
});
