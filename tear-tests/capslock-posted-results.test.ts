import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import "../web-sdk/neon-dash-sim.js";
import { createChallenge } from "../website/challenges";
import { findPlacing, loadBoard } from "../website/dailyBoard";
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
  const res = await createChallenge(request("/api/v1/challenges", body), db, ORIGIN, TODAY, async (slug) => ({ slug, title: "Neon Dash" }));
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
  expect(posted.shareText).toContain(`${RUN.score.toLocaleString("en-US")} points`);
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

let posts = 0;
function post(handle: string, value: number, { seed = TODAY, hidden = 0, kind = "score" } = {}) {
  posts++;
  sql
    .query("INSERT INTO challenges (id, slug, handle, kind, value, seed, hidden, created_at, run_id) VALUES (?, 'neon-dash', ?, ?, ?, ?, ?, ?, ?)")
    .run(`c${posts}`, handle, kind, value, seed, hidden, now + posts, `r${posts}`);
}
const names = (rows: any[]) => rows.map((r) => `${r.place} ${r.handle} ${r.value}`);

test("the board ranks each player's best result on today's course", async () => {
  post("maya", 300);
  post("Maya", 500);
  post("kai", 400);
  post("tie", 500);
  post("old", 9_000, { seed: "2026-12-27" });
  post("gone", 9_000, { hidden: 1 });
  expect(names(await loadBoard(db, "neon-dash", TODAY, "score"))).toEqual(["1 Maya 500", "2 tie 500", "3 kai 400"]);
});

test("the board has 10 rows, plus the player's own when it is lower", async () => {
  for (let i = 1; i <= 14; i++) post(`p${i}`, 1000 - i);
  expect(await loadBoard(db, "neon-dash", TODAY, "score")).toHaveLength(10);
  const mine = names(await loadBoard(db, "neon-dash", TODAY, "score", "p13"));
  expect(mine).toHaveLength(11);
  expect(mine[10]).toBe("13 p13 987");
});

test("faster is better on a board of times", async () => {
  post("slow", 90_000, { kind: "time" });
  post("fast", 60_000, { kind: "time" });
  expect(names(await loadBoard(db, "neon-dash", TODAY, "time"))).toEqual(["1 fast 60000", "2 slow 90000"]);
  expect(await findPlacing(db, "neon-dash", TODAY, "time", 70_000, "")).toEqual({ place: 2, ahead: { handle: "fast", by: 10_000 } });
});

test("a finished run says where it would land, and matches the board once posted", async () => {
  post("ace", RUN.score + 38);
  post("level", RUN.score);
  post("below", RUN.score - 1);
  post("me", RUN.score + 900, { seed: "2026-12-27" });
  const { id } = await start();
  pass(RUN.elapsedMs);
  const done = await finish(id, RUN.jumps, { player: "Me" });
  expect(done.placing).toEqual({ place: 3, ahead: { handle: "level", by: 0 } });
  expect((await publish({ runId: id, handle: "me" })).place).toBe(3);
  // Your own post is not someone to beat.
  expect(await findPlacing(db, "neon-dash", TODAY, "score", RUN.score, "me")).toEqual(done.placing);
});

test("a run on an older course has no place today", async () => {
  post("friend", 100, { seed: "2026-12-20" });
  const run = play("2026-12-20", () => 2);
  const { id, seed } = await start({ seed: "2026-12-20" });
  expect(seed).toBe("2026-12-20");
  pass(run.elapsedMs);
  expect(await finish(id, run.jumps)).toMatchObject({ status: 200, placing: null });
  expect((await publish({ runId: id, handle: "me" })).place).toBeNull();
});

test("the game starts gently, speeds up, and then holds its pace", () => {
  const run = Sim.createRun(TODAY);
  run.player.x = -1e6; // Out of the way, so nothing ends the run.
  const distances: number[] = [];
  for (let second = 0; second < 120; second++) {
    const before = run.score;
    for (let i = 0; i < 120; i++) Sim.step(run);
    distances.push((run.score - before) / Sim.POINTS_PER_PX);
  }
  expect(distances[0]).toBeCloseTo(321.5, 0);
  expect(distances[45]).toBeGreaterThan(distances[20]);
  expect(distances[95]).toBeCloseTo(600, 3);
  expect(distances[119]).toBeCloseTo(600, 3);
});
