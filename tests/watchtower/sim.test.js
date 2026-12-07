import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { newRun, step, build, startWave, light, bugAt, secondsShown, waveOf, STEP, SECONDS_PER_MINUTE, START_MINUTE, RULES } from '../../public/games/watchtower/sim.js';
import { NODES, EDGES, ML, MR, nodeOf, digitsAt, isOpen } from '../../public/games/watchtower/board.js';
import { planFor } from '../../public/games/watchtower/paths.js';

// The simulation is driven only through newRun, step and the actions (build,
// startWave, light), and these tests read the state the way the drawing does.

const at = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2));

/** Step `seconds` of Play, calling `each` after every step. */
function run(state, seconds, each = () => {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    step(state, STEP);
    each(state);
  }
  return state;
}

/** Step until `done(state)`, failing after `limit` seconds. */
function runUntil(state, done, limit = 600) {
  for (let i = 0; i < limit / STEP; i++) {
    if (done(state)) return state;
    step(state, STEP);
  }
  assert.fail('never happened');
}

/** A spot on the face clear of every segment, for a Tower beside the route. */
const BESIDE_IN = [60, 140];

test('a Play starts at 23:58 in the Build phase, and nothing moves until a Wave starts', async () => {
  const state = newRun();
  assert.equal(state.minute, START_MINUTE);
  assert.deepEqual(digitsAt(state.minute), ['2', '3', '5', '8']);
  assert.equal(state.phase, 'build');
  const before = structuredClone(state);
  await sleep(30);
  run(state, 30);
  assert.deepEqual(state, before, 'the clock only runs in a Wave');
  assert.equal(secondsShown(state), 0);
});

test('the same start and the same actions give the same Play, and the state is plain data', () => {
  const play = () => {
    const s = newRun();
    build(s, ...BESIDE_IN);
    startWave(s);
    run(s, 9, (x) => { if (Math.abs(x.clock - 3) < STEP / 2) light(x); });
    return s;
  };
  const a = play();
  assert.ok(a.bugs.length > 0 && a.kills > 0, 'bugs came and some died');
  assert.deepEqual(a, play());
  assert.deepEqual(structuredClone(a), a);
});

test(`a Wave runs the clock: ${SECONDS_PER_MINUTE} seconds a minute, with the seconds counter sweeping through it`, () => {
  const state = newRun();
  startWave(state);
  run(state, SECONDS_PER_MINUTE / 2 + 0.05);
  assert.equal(secondsShown(state), 30);
  run(state, SECONDS_PER_MINUTE / 2);
  assert.deepEqual(digitsAt(state.minute), ['2', '3', '5', '9']);
  run(state, SECONDS_PER_MINUTE);
  assert.deepEqual(digitsAt(state.minute), ['0', '0', '0', '0'], 'over midnight');
  assert.deepEqual(state.now, planFor(state.minute));
  assert.deepEqual(state.next, planFor(state.minute + 1), 'the next minute is planned ahead, for the preview');
});

test('Wave n sends 5 + 3n bugs of 2 + 1.5n hit points, one every 1.3 seconds', () => {
  assert.deepEqual(waveOf(1), { count: 8, hp: 3.5 });
  assert.deepEqual(waveOf(4), { count: 17, hp: 8 });
  const state = newRun();
  startWave(state);
  const seen = new Set();
  run(state, 1.3 * 7 + 0.5, (s) => s.bugs.forEach((b) => seen.add(b.id)));
  assert.equal(seen.size, 8);
  assert.ok([...state.bugs].every((b) => b.maxHp === 3.5));
});

test('bugs that get out cost a life each, and the Play is over at none', () => {
  const state = newRun();
  startWave(state);
  runUntil(state, (s) => s.phase !== 'wave');
  // Wave 1 with no Towers: all 8 bugs get out, through midnight.
  assert.equal(state.lives, RULES.lives - waveOf(1).count);
  assert.equal(state.phase, 'build');
  startWave(state);
  runUntil(state, (s) => s.phase !== 'wave');
  assert.equal(state.phase, 'over');
  assert.equal(state.lives, 0);
  assert.equal(startWave(state), false);
  assert.equal(build(state, ...BESIDE_IN), 'outside', 'nothing to build once it’s over');
});

test('a 1 on the face stops the bugs at the wall until the minute changes', () => {
  // 00:18 and 00:19 are blocked at the third digit's dark left side; 00:20 opens.
  const state = newRun({ startMinute: at('0018') });
  startWave(state);
  const wall = nodeOf(2, ML);
  run(state, 2 * SECONDS_PER_MINUTE - 0.1);
  assert.equal(state.lives, RULES.lives, 'nobody got out while the 1 showed');
  const waiting = state.bugs.filter((b) => b.at === wall && b.edge === null);
  assert.ok(waiting.length >= 2, `${waiting.length} bugs piled up at the wall`);
  for (const b of waiting) assert.ok(Math.hypot(bugAt(b)[0] - NODES[wall][0], bugAt(b)[1] - NODES[wall][1]) < 8, 'huddled at the wall');
  run(state, SECONDS_PER_MINUTE);
  assert.deepEqual(digitsAt(state.minute), ['0', '0', '2', '0']);
  run(state, SECONDS_PER_MINUTE);
  assert.ok(state.lives <= RULES.lives - waiting.length, 'once it opened the pile surged out');
});

test('a bug finishes the edge it’s on even when that segment goes dark', () => {
  // At 23:59 the first digit is a 2, whose middle bar goes dark at 00:00.
  const state = newRun({ startMinute: at('2359') });
  startWave(state);
  const bar = EDGES.findIndex((e) => e.kind === 'seg' && e.digit === 0 && e.seg === 'g');
  assert.ok(isOpen(bar, state.now.lit) && !isOpen(bar, state.next.lit));
  state.bugs.push({ id: 99, at: nodeOf(0, ML), to: nodeOf(0, MR), edge: bar, along: 5, hp: 100, maxHp: 100 });
  state.clock = SECONDS_PER_MINUTE - 0.05;
  run(state, 0.3);
  assert.deepEqual(digitsAt(state.minute), ['0', '0', '0', '0']);
  const bug = state.bugs.find((b) => b.id === 99);
  assert.equal(bug.edge, bar, 'still on the dark bar');
  assert.ok(bug.along > 5 + 0.3 * RULES.bugSpeed - 1, 'and still walking it');
});

test('Towers cost gold, stand clear of the segments and of each other, and shoot the bugs that pass', () => {
  const state = newRun();
  assert.equal(build(state, 5, 5), 'outside');
  assert.equal(build(state, ...NODES[nodeOf(0, ML)]), 'segment');
  assert.equal(build(state, ...BESIDE_IN), null);
  assert.equal(state.gold, RULES.startGold - RULES.tower.cost);
  assert.equal(build(state, BESIDE_IN[0] + 5, BESIDE_IN[1]), 'crowded');
  assert.equal(build(state, 80, 130), null);
  assert.equal(build(state, 80, 180), null);
  assert.equal(build(state, 150, 180), 'gold');
  startWave(state);
  runUntil(state, (s) => s.phase !== 'wave');
  assert.ok(state.kills > 0);
  assert.equal(state.gold, RULES.startGold - 3 * RULES.tower.cost + state.kills * RULES.killGold + RULES.waveGold);
  assert.equal(state.lives, RULES.lives - (waveOf(1).count - state.kills));
});

test('the Light freezes every bug for 2 seconds, then waits 12 to come back', () => {
  const state = newRun();
  assert.equal(light(state), false, 'not in the Build phase');
  startWave(state);
  run(state, 3);
  const where = state.bugs.map(bugAt);
  assert.equal(light(state), true);
  run(state, RULES.light.freeze - 0.1);
  assert.deepEqual(state.bugs.slice(0, where.length).map(bugAt), where, 'nobody moved');
  assert.equal(light(state), false, 'cooling down');
  run(state, 0.3);
  assert.notDeepEqual(state.bugs.slice(0, where.length).map(bugAt), where);
  run(state, RULES.light.cooldown - RULES.light.freeze);
  assert.equal(light(state), true);
});

test('clearing a Wave pays a bonus and stops the clock for building', () => {
  const state = newRun({ startMinute: at('2000') });
  for (const [x, y] of [[60, 140], [80, 130], [80, 180]]) build(state, x, y);
  startWave(state);
  runUntil(state, (s) => s.phase !== 'wave');
  assert.equal(state.phase, 'build');
  assert.equal(state.wave, 2);
  assert.equal(state.clock, 0);
  const minute = state.minute;
  run(state, 20);
  assert.equal(state.minute, minute);
  assert.equal(state.bugs.length, 0);
});
