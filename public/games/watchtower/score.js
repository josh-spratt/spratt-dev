// A Play's Score, in one pure function with no DOM, shared by the game and
// (for the Leaderboard) the Worker, so the two can never disagree.
//
//   scoreOf(waves, kills) -> points

/** What a Score is made of: points for each Wave cleared, and for each bug squashed. */
export const SCORE = { perWave: 100, perKill: 10 };

/** The Score for clearing `waves` Waves and squashing `kills` bugs. */
export function scoreOf(waves, kills) {
  return Math.max(0, Math.floor(waves)) * SCORE.perWave + Math.max(0, Math.floor(kills)) * SCORE.perKill;
}
