import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreOf } from '../../public/games/watchtower/score.js';
import { waveOf, sentBy, killRange, minMinutes, LIVES, SPAWN_EVERY, SECONDS_PER_MINUTE } from '../../public/games/watchtower/waves.js';
import * as sim from '../../public/games/watchtower/sim.js';
import { isWatchtowerPlausible, readScore, MAX_WAVES, RUN_MAX_AGE_HOURS } from '../../worker/stats.ts';

// A Score is 100 points for every Wave cleared plus 10 for every bug squashed.
// The Worker checks it against the game's own Waves (waves.js).

test('scoreOf matches the formula', () => {
  assert.equal(scoreOf(0, 0), 0);
  assert.equal(scoreOf(1, 0), 100);
  assert.equal(scoreOf(0, 1), 10);
  assert.equal(scoreOf(5, 70), 1200);
  assert.equal(scoreOf(45, 3405), 4500 + 34_050);
});

test('scoreOf rises with each Wave cleared and each bug squashed', () => {
  for (let waves = 0; waves < 50; waves++) {
    for (const kills of [0, 9, 300]) {
      assert.ok(scoreOf(waves + 1, kills) > scoreOf(waves, kills));
      assert.ok(scoreOf(waves, kills + 1) > scoreOf(waves, kills));
    }
  }
});

test('the simulation plays the Waves in waves.js, so the Worker checks the same rules', () => {
  // sim.js imports waves.js with a ?v= cache key, so it's another copy of the module: compare what they say.
  for (let n = 1; n <= MAX_WAVES; n++) assert.deepEqual(sim.waveOf(n), waveOf(n));
  assert.equal(sim.SECONDS_PER_MINUTE, SECONDS_PER_MINUTE);
  assert.equal(sim.RULES.lives, LIVES);
  assert.equal(sim.RULES.spawnEvery, SPAWN_EVERY);
  assert.equal(sentBy(0), 0);
  assert.equal(sentBy(1), 8);
  assert.equal(sentBy(3), 8 + 11 + 14);
});

test('killRange: no Play ends having cleared no Waves, and the rest fit the bugs sent and the lives lost', () => {
  const [lo, hi] = killRange(0);
  assert.ok(lo > hi, 'Wave 1 sends 8 bugs, too few to take 10 lives');
  // Cleared Wave 1 (8 bugs, up to 9 lives lost), died in Wave 2 (11 more): at least 10 got out.
  assert.deepEqual(killRange(1), [0, 9]);
  assert.deepEqual(killRange(2), [10, 8 + 11 + 14 - 10]);
});

/** A Play by a simple bot: `perWave` towers before each Wave, on a grid of spots, until TIME UP. */
function play(perWave, startMinute) {
  const spots = [];
  for (let y = 90; y < 240; y += 11) for (let x = 40; x < 320; x += 11) spots.push([x, y]);
  const s = sim.newRun({ startMinute });
  const first = s.minute;
  let i = 0;
  while (s.phase !== 'over') {
    for (let built = 0; built < perWave && i < spots.length && s.gold >= sim.RULES.tower.cost; i++) {
      if (sim.build(s, ...spots[i]) === null) built++;
    }
    sim.startWave(s);
    while (s.phase === 'wave') sim.step(s, sim.STEP);
  }
  const waves = s.wave - 1;
  return { run: 1, initials: 'BOT', waves, kills: s.kills, minutes: s.minute - first, score: scoreOf(waves, s.kills) };
}

test('real Plays, weak to strong, are plausible, and only just: one bug or one minute out is not', () => {
  for (const [perWave, startMinute] of [[0, undefined], [1, undefined], [1, 12 * 60 + 34], [2, 0]]) {
    const p = play(perWave, startMinute);
    assert.ok(p.waves >= 1, 'every Play clears Wave 1');
    assert.ok(isWatchtowerPlausible(p), JSON.stringify(p));
    const [min, max] = killRange(p.waves);
    assert.ok(p.kills >= min && p.kills <= max);
    assert.ok(p.minutes >= minMinutes(p.waves));
    assert.equal(isWatchtowerPlausible({ ...p, score: p.score + 10 }), false, 'a Score that is not scoreOf');
    assert.equal(isWatchtowerPlausible({ ...p, kills: max + 1, score: scoreOf(p.waves, max + 1) }), false, 'more kills than bugs sent');
    assert.equal(isWatchtowerPlausible({ ...p, minutes: minMinutes(p.waves) - 1 }), false, 'too few minutes for the Waves');
  }
});

test('the plausibility check refuses Waves cleared too quickly, and big claims', () => {
  const claim = (waves, minutes) => {
    const kills = killRange(waves)[1];
    return { run: 1, initials: 'ABC', waves, kills, minutes, score: scoreOf(waves, kills) };
  };
  assert.equal(isWatchtowerPlausible(claim(40, 5)), false, '40 Waves in 5 minutes');
  assert.equal(isWatchtowerPlausible(claim(40, minMinutes(40))), true);
  assert.equal(isWatchtowerPlausible(claim(0, 0)), false);
  // Past MAX_WAVES, the Waves alone take far longer than a run may last.
  assert.ok(minMinutes(MAX_WAVES) * SECONDS_PER_MINUTE > RUN_MAX_AGE_HOURS * 3600);
  assert.equal(readScore('watchtower', JSON.stringify(claim(MAX_WAVES + 1, 1e6))), null);
});

test('readScore stores the Worker’s own Score, the watch minutes as time survived, and no sinks', () => {
  const p = play(1);
  assert.deepEqual(readScore('watchtower', JSON.stringify({ ...p, initials: 'bot' })), {
    run: 1,
    initials: 'BOT',
    score: p.score,
    survivedMs: p.minutes * SECONDS_PER_MINUTE * 1000,
    sinks: null,
    waves: p.waves,
    kills: p.kills,
  });
  for (const bad of [
    { ...p, initials: 'ASS' },
    { ...p, waves: -1 },
    { ...p, kills: 1.5 },
    { ...p, minutes: '3' },
    { ...p, run: 0 },
    { ...p, score: p.score + 1 },
  ]) {
    assert.equal(readScore('watchtower', JSON.stringify(bad)), null, JSON.stringify(bad));
  }
  assert.equal(readScore('cactus-boats', JSON.stringify(p)), null, 'a Watchtower Score is not a Cactus Boats one');
});
