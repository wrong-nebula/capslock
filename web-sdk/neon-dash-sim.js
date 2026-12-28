/**
 * neon-dash-sim.js: the rules of Neon Dash, without drawing or sound.
 *
 * The game page plays a run with this file, and the CAPSLOCK server replays the same
 * run with it to work out the score. Both must get the same answer, so keep it
 * deterministic: no Math.random, no clock, and only + - * / on numbers.
 *
 * When the rules change, raise the ?v= number in demo.html. Browsers keep this file for a year.
 */
(function (global) {
  const TICKS_PER_SECOND = 120;
  const TICK = 1 / TICKS_PER_SECOND;
  const MAX_TICKS = 20 * 60 * TICKS_PER_SECOND;
  const WIDTH = 860;
  const GROUND_Y = 290;
  /** The physics every posted run is played with. */
  const STANDARD_PARAMS = Object.freeze({ gravity: 0.85, speed: 1, jumpForce: 1 });

  // The run starts slow with wide gaps, and reaches full pace after RAMP_TICKS. Gaps are in
  // seconds, so they shrink because the game gets harder and not just because it is faster.
  const RAMP_TICKS = 90 * TICKS_PER_SECOND;
  const START = { speed: 320, gap: 1.25, extraGap: 0.9 };
  const FULL = { speed: 600, gap: 0.72, extraGap: 0.6 };
  const POINTS_PER_PX = 0.22;

  /** `key` of the pace at this tick, between START and FULL. */
  function pace(ticks, key) {
    const progress = ticks < RAMP_TICKS ? ticks / RAMP_TICKS : 1;
    return START[key] + (FULL[key] - START[key]) * progress;
  }

  // Seeded random numbers, so everyone on the same seed gets the same obstacles.
  function mulberry32(seedStr) {
    let h = 1779033703 ^ seedStr.length;
    for (let i = 0; i < seedStr.length; i++) {
      h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }

  function createRun(seed) {
    return {
      rng: mulberry32(seed),
      ticks: 0,
      score: 0,
      over: false,
      spawnDist: 260,
      obstacles: [],
      player: { x: 130, y: GROUND_Y, vy: 0, w: 26, h: 34, jumpsLeft: 2 },
    };
  }

  /** Returns false when there was no jump left to use. */
  function jump(run, params = STANDARD_PARAMS) {
    if (run.over || run.player.jumpsLeft <= 0) return false;
    run.player.vy = -12.6 * params.jumpForce;
    run.player.jumpsLeft--;
    return true;
  }

  /** Moves the run forward by one tick. */
  function step(run, params = STANDARD_PARAMS) {
    if (run.over) return;
    const { player, obstacles } = run;
    const speed = pace(run.ticks, 'speed') * params.speed;
    const movePx = speed * TICK;
    run.ticks++;
    run.score += movePx * POINTS_PER_PX;

    player.vy += 32 * params.gravity * TICK;
    player.y += player.vy * (TICK * 60);
    if (player.y >= GROUND_Y) {
      player.y = GROUND_Y;
      player.vy = 0;
      player.jumpsLeft = 2;
    }

    run.spawnDist -= movePx;
    if (run.spawnDist <= 0) {
      const h = 28 + Math.floor(run.rng() * 38);
      const w = 18 + Math.floor(run.rng() * 20);
      obstacles.push({ x: WIDTH + 30, w, h });
      run.spawnDist = speed * (pace(run.ticks, 'gap') + run.rng() * pace(run.ticks, 'extraGap'));
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.x -= movePx;
      if (o.x + o.w < -20) {
        obstacles.splice(i, 1);
      } else if (player.x + player.w - 4 > o.x && player.x + 4 < o.x + o.w && player.y > GROUND_Y - o.h + 4) {
        run.over = true;
      }
    }
    if (run.ticks >= MAX_TICKS) run.over = true;
  }

  function elapsedMs(run) {
    return Math.round((run.ticks * 1000) / TICKS_PER_SECOND);
  }

  /**
   * Plays a whole run from its jumps (tick numbers, in order) with the standard physics.
   * Returns null when those jumps could not have happened in a real run.
   */
  function replay(seed, jumps) {
    const run = createRun(seed);
    for (const tick of jumps) {
      if (!Number.isSafeInteger(tick) || tick < run.ticks || tick >= MAX_TICKS) return null;
      while (run.ticks < tick && !run.over) step(run);
      if (!jump(run)) return null;
    }
    while (!run.over) step(run);
    return { score: Math.round(run.score), elapsedMs: elapsedMs(run) };
  }

  global.NeonDashSim = { TICK, WIDTH, GROUND_Y, POINTS_PER_PX, STANDARD_PARAMS, createRun, jump, step, elapsedMs, replay };
})(globalThis);
