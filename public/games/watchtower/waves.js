// Watchtower's Waves: how many bugs each sends, and what that means for the
// most and fewest a Play can have squashed by the time its lives run out. No
// imports and no DOM, so the Worker (worker/stats.ts) imports it for the
// Leaderboard's plausibility checks and the two can never disagree. sim.js
// runs the Waves itself and re-exports these.
//
//   waveOf(n) -> { count, hp }      Wave n's bugs and their hit points
//   LIVES, SPAWN_EVERY, SECONDS_PER_MINUTE   the rules the checks lean on
//   sentBy(n) -> bugs sent by Waves 1 to n
//   killRange(waves) -> [min, max]  the kills a Play that cleared `waves` Waves can end with
//   minMinutes(waves) -> the fewest minutes on the watch that clearing `waves` Waves takes

/** Lives at the start of a Play: each bug that reaches OUT takes one. */
export const LIVES = 10;

/** Real seconds between bugs in a Wave. */
export const SPAWN_EVERY = 1.3;

/** Real seconds to one minute on the watch. */
export const SECONDS_PER_MINUTE = 6;

/** How many bugs Wave n sends, and their hit points. */
export function waveOf(n) {
  return { count: 5 + 3 * n, hp: 2 + 1.5 * n };
}

/** Bugs sent by Waves 1 to n, all of them. */
export function sentBy(n) {
  let sent = 0;
  for (let k = 1; k <= n; k++) sent += waveOf(k).count;
  return sent;
}

/**
 * The kills a Play can end with after clearing `waves` Waves and losing its
 * last life in the next: every bug of a cleared Wave was squashed or got out,
 * and at most LIVES - 1 got out before the last Wave; at least LIVES got out
 * in all. [1, 0] (no kills fit) when no Play can end there, as after 0 Waves:
 * Wave 1 sends too few bugs to take every life.
 */
export function killRange(waves) {
  const min = Math.max(0, sentBy(waves) - (LIVES - 1));
  const max = sentBy(waves + 1) - LIVES;
  return max < min || max < 0 ? [1, 0] : [min, max];
}

/**
 * The fewest whole minutes the watch can have counted while `waves` Waves were
 * cleared. A Wave lasts at least until its last bug comes, (count - 1) ×
 * SPAWN_EVERY after it starts, and the clock starts each Wave at 0, so each
 * counts its own whole minutes. A tenth of a second is taken off each, for
 * the fixed step.
 */
export function minMinutes(waves) {
  let minutes = 0;
  for (let k = 1; k <= waves; k++) {
    minutes += Math.floor(((waveOf(k).count - 1) * SPAWN_EVERY - 0.1) / SECONDS_PER_MINUTE);
  }
  return minutes;
}
