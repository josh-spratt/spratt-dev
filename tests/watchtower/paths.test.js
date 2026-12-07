import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, EDGES, IN, OUT, ML, NODES, digitsAt, litAt, isOpen, nodeOf } from '../../public/games/watchtower/board.js';
import { planFor, nextStep } from '../../public/games/watchtower/paths.js';

const at = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2));

test('the face shows a 24-hour clock that wraps at midnight', () => {
  assert.deepEqual(digitsAt(at('2358')), ['2', '3', '5', '8']);
  assert.deepEqual(digitsAt(at('2359') + 1), ['0', '0', '0', '0']);
  assert.deepEqual(digitsAt(-1), ['2', '3', '5', '9']);
  assert.deepEqual(digitsAt(DAY * 3 + 61), ['0', '1', '0', '1']);
  assert.deepEqual(litAt(at('1808')), ['bc', 'abcdefg', 'abcdef', 'abcdefg']);
});

test('bugs walk only lit segments, and Doorways are always open', () => {
  const lit = litAt(at('1111'));
  for (const [i, e] of EDGES.entries()) {
    assert.equal(isOpen(i, lit), e.kind === 'door' || e.seg === 'b' || e.seg === 'c', `edge ${i}`);
  }
});

test('the route reaches OUT at every minute of the day without a 1 on the face, and never with one', () => {
  for (let m = 0; m < DAY; m++) {
    const { route } = planFor(m);
    assert.equal(route.end === OUT, !digitsAt(m).includes('1'), digitsAt(m).join(''));
  }
});

test('the route starts at IN, follows open edges hop by hop and is the shortest way out', () => {
  const { lit, route, dist } = planFor(at('2358'));
  assert.equal(route.hops[0].a, IN);
  for (const [i, hop] of route.hops.entries()) {
    assert.ok(isOpen(hop.edge, lit));
    if (i > 0) assert.equal(hop.a, route.hops[i - 1].b);
    assert.ok(dist[hop.b] < dist[hop.a], 'every hop gets closer');
  }
  assert.equal(route.hops.at(-1).b, OUT);
  const walked = route.hops.reduce((sum, h) => sum + Math.hypot(NODES[h.a][0] - NODES[h.b][0], NODES[h.a][1] - NODES[h.b][1]), 0);
  assert.ok(Math.abs(walked - dist[IN]) < 1e-9);
});

test('a 1 blocks the way, and bugs wait at the wall just before it', () => {
  // 00:01: the last digit is a 1, so the furthest bugs get is the middle of its dark left side.
  const blocked = planFor(at('0001'));
  assert.equal(blocked.route.end, nodeOf(3, ML));
  assert.equal(nextStep(blocked.route.end, blocked.lit, blocked.dist), null, 'nowhere further to go');
  // 10:00: the first digit is a 1, so bugs stop just inside the face.
  assert.equal(planFor(at('1000')).route.end, nodeOf(0, ML));
});

test('the route changes shape with the digits as the minute ticks over midnight', () => {
  const route = (t) => planFor(at(t)).route;
  const edges = (t) => route(t).hops.map((h) => h.edge).join();
  assert.equal(edges('2358'), edges('2359'), '8 → 9 only drops a segment the route doesn’t use');
  assert.notEqual(edges('2359'), edges('0000'));
  assert.notEqual(route('0001').end, OUT);
  assert.equal(edges('0002'), edges('0000'));
});

test('a bug stranded off the route still finds its way to its group’s Target', () => {
  const { lit, dist } = planFor(at('0000'));
  // Every node that isn't on its own is joined to its Target by open edges.
  for (let n = 0; n < NODES.length; n++) {
    if (dist[n] === 0) continue;
    let node = n;
    for (let i = 0; i < NODES.length && dist[node] > 0; i++) node = nextStep(node, lit, dist).to;
    assert.equal(dist[node], 0, `from node ${n}`);
  }
});
