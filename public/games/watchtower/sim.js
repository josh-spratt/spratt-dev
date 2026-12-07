// Watchtower's simulation: the rules of a Play, with no DOM, no canvas and no
// randomness, so it runs headless in Node (tests/watchtower/).
//
//   newRun(opts?) -> state         a fresh Play; opts.startMinute sets the clock (default 23:58)
//   step(state, dt)                advances the Play one fixed tick (STEP)
//   build(state, x, y) -> null | 'outside' | 'segment' | 'crowded' | 'gold'
//                                  places a Tower, or says why it can't
//   startWave(state) -> boolean    sends the next Wave from the Build phase
//   light(state) -> boolean        the Light button: freezes every bug for a moment
//   bugAt(bug) -> [x, y]           where a bug is on the face
//   secondsShown(state) -> 0–59    the LCD's sweeping seconds counter
//
// The clock runs only during a Wave: SECONDS_PER_MINUTE real seconds make one
// minute on the watch. Each minute the digits change, and with them the open
// edges and the route (see paths.js). A bug finishes the edge it's on even if
// that segment goes dark, then picks its next hop at each node.
//
// Time passes only inside step, so a paused game (no step calls) never
// moves. The state is plain data (it survives structuredClone), so the same
// start, steps and actions replay a Play exactly.
//
// For drawing, the state exposes minute, clock, phase ('build', 'wave' or
// 'over'), wave, gold, lives, kills, freeze, lightCooldown, now and next (each a
// planFor(minute) of this minute and the next), bugs [{ id, at, to, edge, along,
// hp, maxHp }], towers [{ x, y }] and shots [{ x, y, tx, ty, life }].

import { FACE, EDGES, IN, OUT, edgeLength, distToEdge, NODES } from './board.js?v=2026-12-06-v2';
import { planFor, nextStep } from './paths.js?v=2026-12-06-v2';

export const STEP = 1 / 60;

/** Real seconds to one minute on the watch. */
export const SECONDS_PER_MINUTE = 6;

/** 23:58, so the first Wave runs through midnight. */
export const START_MINUTE = 23 * 60 + 58;

/** All the tuning in one place. */
export const RULES = {
  startGold: 75,
  lives: 10,
  bugSpeed: 30, // face units a second
  spawnEvery: 1.3, // seconds between bugs in a Wave
  killGold: 3,
  waveGold: 10, // for clearing a Wave
  tower: { cost: 25, range: 50, every: 0.55, damage: 1, spacing: 16 },
  light: { freeze: 2, cooldown: 12 },
  /** How far a Tower must stand from any segment or Doorway. */
  clearance: 9,
};

/** How many bugs Wave n sends, and their hit points. */
export function waveOf(n) {
  return { count: 5 + 3 * n, hp: 2 + 1.5 * n };
}

export function newRun({ startMinute = START_MINUTE } = {}) {
  return {
    minute: startMinute,
    clock: 0, // seconds into this minute
    phase: 'build',
    wave: 1,
    gold: RULES.startGold,
    lives: RULES.lives,
    kills: 0,
    toSpawn: 0,
    spawnIn: 0,
    waveHp: 0,
    freeze: 0,
    lightCooldown: 0,
    nextId: 0,
    bugs: [],
    towers: [],
    shots: [],
    now: planFor(startMinute),
    next: planFor(startMinute + 1),
  };
}

/** Where a bug is: along its edge, or waiting at a node in a small huddle so a pile-up shows as a crowd. */
export function bugAt(bug) {
  if (bug.edge === null) {
    const [x, y] = NODES[bug.at];
    return [x + ((bug.id % 5) - 2) * 3, y + ((Math.floor(bug.id / 5) % 3) - 1) * 3];
  }
  const [ax, ay] = NODES[bug.at];
  const [bx, by] = NODES[bug.to];
  const f = Math.min(bug.along / edgeLength(bug.edge), 1);
  return [ax + (bx - ax) * f, ay + (by - ay) * f];
}

/** The LCD's seconds counter, sweeping 00–59 through each minute of a Wave. */
export function secondsShown(state) {
  return state.phase === 'wave' ? Math.floor((state.clock / SECONDS_PER_MINUTE) * 60) : 0;
}

export function startWave(state) {
  if (state.phase !== 'build') return false;
  const { count, hp } = waveOf(state.wave);
  state.phase = 'wave';
  state.toSpawn = count;
  state.spawnIn = 0;
  state.waveHp = hp;
  return true;
}

export function light(state) {
  if (state.phase !== 'wave' || state.lightCooldown > 0) return false;
  state.freeze = RULES.light.freeze;
  state.lightCooldown = RULES.light.cooldown;
  return true;
}

export function build(state, x, y) {
  if (state.phase === 'over') return 'outside';
  if (x < FACE.x + 6 || x > FACE.x + FACE.w - 6 || y < FACE.y + 30 || y > FACE.y + FACE.h - 24) return 'outside';
  if (EDGES.some((_, i) => distToEdge(x, y, i) < RULES.clearance)) return 'segment';
  if (state.towers.some((t) => Math.hypot(t.x - x, t.y - y) < RULES.tower.spacing)) return 'crowded';
  if (state.gold < RULES.tower.cost) return 'gold';
  state.gold -= RULES.tower.cost;
  state.towers.push({ x, y, reload: 0 });
  return null;
}

export function step(state, dt) {
  if (state.phase !== 'wave') return;

  state.clock += dt;
  if (state.clock >= SECONDS_PER_MINUTE) {
    state.clock -= SECONDS_PER_MINUTE;
    state.minute += 1;
    state.now = state.next;
    state.next = planFor(state.minute + 1);
  }
  state.freeze = Math.max(0, state.freeze - dt);
  state.lightCooldown = Math.max(0, state.lightCooldown - dt);

  if (state.toSpawn > 0) {
    state.spawnIn -= dt;
    if (state.spawnIn <= 0) {
      state.bugs.push({ id: state.nextId++, at: IN, to: IN, edge: null, along: 0, hp: state.waveHp, maxHp: state.waveHp });
      state.toSpawn -= 1;
      state.spawnIn = RULES.spawnEvery;
    }
  }

  const { lit, dist } = state.now;
  if (state.freeze === 0) {
    for (const bug of state.bugs) {
      if (bug.edge === null) {
        const hop = nextStep(bug.at, lit, dist);
        if (!hop) continue;
        bug.edge = hop.edge;
        bug.to = hop.to;
        bug.along = 0;
      }
      bug.along += dt * RULES.bugSpeed;
      if (bug.along >= edgeLength(bug.edge)) {
        bug.at = bug.to;
        bug.edge = null;
        bug.along = 0;
        if (bug.at === OUT) {
          bug.gone = true;
          state.lives -= 1;
        }
      }
    }
  }

  for (const tower of state.towers) {
    tower.reload -= dt;
    if (tower.reload > 0) continue;
    const target = state.bugs.find((b) => {
      if (b.gone) return false;
      const [x, y] = bugAt(b);
      return Math.hypot(x - tower.x, y - tower.y) < RULES.tower.range;
    });
    if (!target) continue;
    const [tx, ty] = bugAt(target);
    target.hp -= RULES.tower.damage;
    tower.reload = RULES.tower.every;
    state.shots.push({ x: tower.x, y: tower.y, tx, ty, life: 0.09 });
    if (target.hp <= 0) {
      target.gone = true;
      state.gold += RULES.killGold;
      state.kills += 1;
    }
  }

  for (const shot of state.shots) shot.life -= dt;
  state.shots = state.shots.filter((s) => s.life > 0);
  state.bugs = state.bugs.filter((b) => !b.gone);

  if (state.lives <= 0) {
    state.lives = 0;
    state.phase = 'over';
  } else if (state.toSpawn === 0 && state.bugs.length === 0) {
    state.phase = 'build';
    state.wave += 1;
    state.gold += RULES.waveGold;
    state.clock = 0;
  }
}
