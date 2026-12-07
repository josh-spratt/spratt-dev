// Watchtower's board: the watch face as a graph. Pure data and geometry, with
// no DOM, so it runs headless in Node (tests/watchtower/).
//
// The face shows HH:MM as four seven-segment digits. Each digit has six
// corner nodes and seven segment edges (a–g); a segment is open to bugs only
// while it's lit. Three Doorways (top, middle and bottom rows) join each digit
// to the next, IN to the first digit and the last digit to OUT; they're always
// open. Everything here is in the face's own units: a 360 × 290 watch.
//
//   NODES [[x, y]]                 node positions; IN and OUT are the last two
//   EDGES [{ a, b, kind, digit, seg }]  kind 'seg' (digit, seg set) or 'door'
//   LINKS [[{ to, edge }]]         each node's edges, by node
//   digitsAt(minute) -> ['2', '3', '5', '8']  the four digits at a minute of the day
//   litAt(minute) -> ['abged', …]  which segments each digit lights
//   isOpen(edge, lit)              whether bugs can walk an edge
//   edgeLength(edge), distToEdge(x, y, edge)

export const WIDTH = 360;
export const HEIGHT = 290;
/** The LCD face, inside the case. */
export const FACE = { x: 30, y: 52, w: 300, h: 196 };

/** Minutes in a day: the clock is 24-hour and wraps 23:59 → 00:00. */
export const DAY = 24 * 60;

// Each digit's left edge, its width, its top and its height.
const DIGIT_X = [48, 110, 196, 258];
const DIGIT_W = 50;
const TOP = 100;
const DIGIT_H = 110;

/** Node order within a digit: top left, top right, middle left, middle right, bottom left, bottom right. */
export const TL = 0, TR = 1, ML = 2, MR = 3, BL = 4, BR = 5;

/** Which two nodes each segment joins. */
export const SEGMENTS = { a: [TL, TR], b: [TR, MR], c: [MR, BR], d: [BL, BR], e: [ML, BL], f: [TL, ML], g: [ML, MR] };

/** Which segments each digit lights. A 1 lights only its right side, so nothing crosses it. */
export const DIGITS = {
  0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc',
  5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg',
};

export const NODES = [];
for (const x of DIGIT_X) {
  NODES.push([x, TOP], [x + DIGIT_W, TOP], [x, TOP + DIGIT_H / 2], [x + DIGIT_W, TOP + DIGIT_H / 2], [x, TOP + DIGIT_H], [x + DIGIT_W, TOP + DIGIT_H]);
}
/** Where bugs come in, on the face's left edge, and where they get out, on its right. */
export const IN = NODES.push([FACE.x + 2, TOP + DIGIT_H / 2]) - 1;
export const OUT = NODES.push([FACE.x + FACE.w - 2, TOP + DIGIT_H / 2]) - 1;

/** Node index of a corner (TL … BR) of a digit (0–3). */
export const nodeOf = (digit, corner) => digit * 6 + corner;

export const EDGES = [];
for (let d = 0; d < 4; d++) {
  for (const [seg, [a, b]] of Object.entries(SEGMENTS)) EDGES.push({ a: nodeOf(d, a), b: nodeOf(d, b), kind: 'seg', digit: d, seg });
}
for (let d = 0; d < 3; d++) {
  for (const [r, l] of [[TR, TL], [MR, ML], [BR, BL]]) EDGES.push({ a: nodeOf(d, r), b: nodeOf(d + 1, l), kind: 'door' });
}
for (const l of [TL, ML, BL]) EDGES.push({ a: IN, b: nodeOf(0, l), kind: 'door' });
for (const r of [TR, MR, BR]) EDGES.push({ a: nodeOf(3, r), b: OUT, kind: 'door' });

export const LINKS = NODES.map(() => []);
EDGES.forEach((e, i) => {
  LINKS[e.a].push({ to: e.b, edge: i });
  LINKS[e.b].push({ to: e.a, edge: i });
});

/** The colon's two dots, between the hours and the minutes. */
export const COLON = [[178, 135], [178, 175]];

/** The four digits showing at a minute of the day; any whole number wraps onto the day. */
export function digitsAt(minute) {
  const m = ((minute % DAY) + DAY) % DAY;
  return (String(Math.floor(m / 60)).padStart(2, '0') + String(m % 60).padStart(2, '0')).split('');
}

/** Which segments each of the four digits lights at a minute. */
export const litAt = (minute) => digitsAt(minute).map((c) => DIGITS[c]);

/** Whether bugs can walk an edge (an index into EDGES) while `lit` shows. */
export function isOpen(edge, lit) {
  const e = EDGES[edge];
  return e.kind === 'door' || lit[e.digit].includes(e.seg);
}

export function edgeLength(edge) {
  const e = EDGES[edge];
  return Math.hypot(NODES[e.a][0] - NODES[e.b][0], NODES[e.a][1] - NODES[e.b][1]);
}

/** How far a point is from an edge's line. */
export function distToEdge(x, y, edge) {
  const e = EDGES[edge];
  const [x1, y1] = NODES[e.a];
  const [x2, y2] = NODES[e.b];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}
