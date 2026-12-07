// Where bugs go. Pure functions of what the face shows, so they run headless
// in Node (tests/watchtower/).
//
// Bugs walk only open edges (lit segments and Doorways). Each group of nodes
// joined by open edges has one Target: OUT if the group reaches it, else the
// group's right-most node (a middle node wins a tie), where bugs pile up at
// the wall and wait for the minute to change. A bug at a node steps along the
// shortest open way towards its group's Target.
//
//   distances(lit) -> number[]           each node's distance to its Target
//   nextStep(node, lit, dist) -> { to, edge } | null   null at the Target
//   routeOf(lit, dist) -> { hops: [{ a, b, edge }], end }  the way from IN
//   planFor(minute) -> { lit, dist, route }  all of the above for a minute

import { NODES, EDGES, LINKS, IN, OUT, ML, MR, isOpen, edgeLength, litAt } from './board.js?v=2026-12-06-v3';

/** Every node's distance along open edges to its group's Target. */
export function distances(lit) {
  // Group the nodes joined by open edges.
  const parent = NODES.map((_, i) => i);
  const root = (x) => (parent[x] === x ? x : (parent[x] = root(parent[x])));
  EDGES.forEach((e, i) => {
    if (isOpen(i, lit)) parent[root(e.a)] = root(e.b);
  });

  // Each group's Target: OUT, else its right-most node.
  const best = new Map();
  NODES.forEach(([x], i) => {
    const corner = i % 6;
    const score = i === OUT ? Infinity : x + (i < IN && (corner === ML || corner === MR) ? 0.5 : 0);
    const r = root(i);
    if (!best.has(r) || score > best.get(r).score) best.set(r, { node: i, score });
  });

  // Dijkstra from every Target at once.
  const dist = NODES.map(() => Infinity);
  for (const { node } of best.values()) dist[node] = 0;
  const done = new Set();
  for (let k = 0; k < NODES.length; k++) {
    let u = -1;
    for (let j = 0; j < NODES.length; j++) if (!done.has(j) && (u < 0 || dist[j] < dist[u])) u = j;
    done.add(u);
    for (const { to, edge } of LINKS[u]) {
      if (isOpen(edge, lit) && dist[u] + edgeLength(edge) < dist[to]) dist[to] = dist[u] + edgeLength(edge);
    }
  }
  return dist;
}

/** The next hop from a node towards its Target, or null if it's there. */
export function nextStep(node, lit, dist) {
  let best = null;
  let bestCost = Infinity;
  for (const { to, edge } of LINKS[node]) {
    if (!isOpen(edge, lit) || dist[to] >= dist[node]) continue;
    const cost = edgeLength(edge) + dist[to];
    if (cost < bestCost) {
      bestCost = cost;
      best = { to, edge };
    }
  }
  return best;
}

/** The way a bug coming in at IN takes, and the node it ends at (OUT unless blocked). */
export function routeOf(lit, dist) {
  const hops = [];
  let at = IN;
  for (let i = 0; i < NODES.length && dist[at] > 0; i++) {
    const hop = nextStep(at, lit, dist);
    if (!hop) break;
    hops.push({ a: at, b: hop.to, edge: hop.edge });
    at = hop.to;
  }
  return { hops, end: at };
}

/** What the face lights at a minute, the distances and the route from IN. */
export function planFor(minute) {
  const lit = litAt(minute);
  const dist = distances(lit);
  return { lit, dist, route: routeOf(lit, dist) };
}
