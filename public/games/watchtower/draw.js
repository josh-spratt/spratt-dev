// Watchtower's picture: the watch, its LCD face and what's happening on it,
// drawn from the simulation's state onto a canvas. It reads the state and
// never changes it.
//
//   createView(canvas) -> { fit(cssWidth, dpr), draw(state, ui), toFace(clientX, clientY), initialsAt() }
//   ui is { paused, time, pressed, end }: time is real seconds (for the marching
//   dashes and the LCD's slow response), pressed says which pushers are held
//   ({ light, start }), and end is what the face shows at TIME UP (from
//   watchtower.js): its `show` is 'tally', 'board', 'initials' or 'sending'.
//   initialsAt() -> [[x, x, x], y]: where the three Initials sit on the face,
//   and the line between stepping a letter up and down.
//
// It should look like a watch first and a game second: a case with two
// pushers, a printed bezel and an LCD whose segments are angled bars over
// faint unlit ghosts, with a shadow on the reflector behind them. Everything
// the game adds is drawn as LCD pixels. The route's segments are darkest,
// with light dashes marching towards OUT, and other lit segments lighter so
// the time still reads. In a Wave's last 2 seconds of each minute the next
// minute's route flashes and the status reads NEW PATH. A red X marks where
// bugs are blocked.

import { WIDTH, HEIGHT, FACE, NODES, EDGES, COLON, OUT, isOpen } from './board.js?v=2026-12-06-v4';
import { RULES, SECONDS_PER_MINUTE, bugAt, secondsShown } from './sim.js?v=2026-12-06-v4';

/** How many seconds before each new minute its route starts to flash. */
export const PREVIEW = 2;

// The LCD: a grey-green glass, ink that's nearly black, and the two printed
// colour filters for bugs and the blocked X. The backlight is the blue-green
// of an electroluminescent panel.
const LCD = { glass: '#C4C8B4', edge: '#AEB39E', ink: '24, 28, 22', shadow: 'rgba(40, 46, 34, 0.13)' };
const GLOW = { glass: '#A8E6CF', edge: '#79C7AD' };
const BUG = '#B3401C';
const BLOCKED = '#B01E2C';

// How dark each state of a segment is, as ink opacity.
const GHOST = 0.07;
const LIT = 0.5;
const ROUTE = 0.94;

// The case: brushed steel, lit from above, with a black printed bezel.
const CASE = {
  body: ['#E9EAE6', '#B7B9B4', '#8D8F8B', '#C9CBC6', '#6E706C'],
  rim: '#5C5E5A',
  plate: '#16181A',
  plateEdge: '#2E3134',
  print: '#E8E6DE',
  accent: '#D9502A',
  label: '#A9ABA6',
  pusher: ['#F2F2EF', '#9A9C98', '#6B6D69'],
};

// A 5 × 7 dot-matrix font for the readouts, one row of bits per line.
const FONT = {};
const GLYPHS = `
A 01110 10001 10001 11111 10001 10001 10001
B 11110 10001 10001 11110 10001 10001 11110
C 01110 10001 10000 10000 10000 10001 01110
D 11110 10001 10001 10001 10001 10001 11110
E 11111 10000 10000 11110 10000 10000 11111
F 11111 10000 10000 11110 10000 10000 10000
G 01110 10001 10000 10111 10001 10001 01111
H 10001 10001 10001 11111 10001 10001 10001
I 01110 00100 00100 00100 00100 00100 01110
J 00111 00010 00010 00010 00010 10010 01100
K 10001 10010 10100 11000 10100 10010 10001
L 10000 10000 10000 10000 10000 10000 11111
M 10001 11011 10101 10101 10001 10001 10001
N 10001 10001 11001 10101 10011 10001 10001
O 01110 10001 10001 10001 10001 10001 01110
P 11110 10001 10001 11110 10000 10000 10000
Q 01110 10001 10001 10001 10101 10010 01101
R 11110 10001 10001 11110 10100 10010 10001
S 01111 10000 10000 01110 00001 00001 11110
T 11111 00100 00100 00100 00100 00100 00100
U 10001 10001 10001 10001 10001 10001 01110
V 10001 10001 10001 10001 10001 01010 00100
W 10001 10001 10001 10101 10101 10101 01010
X 10001 10001 01010 00100 01010 10001 10001
Y 10001 10001 01010 00100 00100 00100 00100
Z 11111 00001 00010 00100 01000 10000 11111
0 01110 10001 10011 10101 11001 10001 01110
1 00100 01100 00100 00100 00100 00100 01110
2 01110 10001 00001 00010 00100 01000 11111
3 11111 00010 00100 00010 00001 10001 01110
4 00010 00110 01010 10010 11111 00010 00010
5 11111 10000 11110 00001 00001 10001 01110
6 00110 01000 10000 11110 10001 10001 01110
7 11111 00001 00010 00100 01000 01000 01000
8 01110 10001 10001 01110 10001 10001 01110
9 01110 10001 10001 01111 00001 00010 01100
: 00000 00000 00100 00000 00100 00000 00000
. 00000 00000 00000 00000 00000 01100 01100
! 00100 00100 00100 00100 00100 00000 00100
- 00000 00000 00000 11111 00000 00000 00000
`;
for (const line of GLYPHS.trim().split('\n')) {
  const [ch, ...rows] = line.split(' ');
  FONT[ch] = rows;
}

// Pixel icons: a bug in two steps, a tower, and the lamp for LIGHT.
const SPRITES = {
  bug: [
    ['1000001', '0011100', '0111110', '1111111', '0111110', '1000001'],
    ['0100010', '0011100', '1111111', '0111110', '1111111', '0100010'],
  ],
  tower: ['1010101', '1111111', '0111110', '0110110', '0111110', '0111110', '1111111'],
  lamp: ['01110', '11111', '11111', '01110', '00000', '01110'],
  up: ['00100', '01110', '11111'],
  down: ['11111', '01110', '00100'],
};

// TIME UP: the middle of the face, and where the Initials go.
const CX = WIDTH / 2;
const CY = FACE.y + FACE.h / 2;
const INITIALS = { xs: [CX - 44, CX, CX + 44], top: CY - 22, px: 5 };

export function createView(canvas) {
  const ctx = canvas.getContext('2d');

  // What the LCD remembers between frames: how dark each segment is (liquid
  // crystal takes a moment to turn), towers already seen, lives last frame.
  const level = new Float32Array(EDGES.length);
  const seen = new WeakSet();
  const builtAt = new WeakMap();
  let lastTime = null;
  let lastLives = null;
  let lostAt = -10;

  function fit(cssWidth, dpr) {
    const w = Math.round(cssWidth * dpr);
    const h = Math.round((cssWidth * HEIGHT / WIDTH) * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  /** A point on the page, in the face's own units. */
  function toFace(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return [((clientX - r.left) * WIDTH) / r.width, ((clientY - r.top) * HEIGHT) / r.height];
  }

  const ink = (a) => `rgba(${LCD.ink}, ${a})`;

  function rounded(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function gradient(x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  }

  // ── The case ───────────────────────────────────────────────────────────

  function pusher(x, y, side, held) {
    const push = held ? 2.5 : 0;
    const px = side < 0 ? x + push : x - 9 + -push + 0;
    ctx.fillStyle = gradient(0, y, 0, y + 22, CASE.pusher);
    rounded(px, y, 9, 22, 2.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 1, y + 5 + i * 4, 7, 1);
  }

  function drawCase(state, paused, pressed) {
    // Pushers sit behind the case's edge.
    pusher(1, 224, -1, pressed.light);
    pusher(WIDTH - 1, 224, 1, pressed.start);

    // The body: an octagon-ish slab with a stepped top, lit from above.
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = CASE.rim;
    rounded(7, 6, WIDTH - 14, HEIGHT - 12, 34);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = gradient(0, 8, 0, HEIGHT - 8, CASE.body);
    rounded(9, 8, WIDTH - 18, HEIGHT - 16, 32);
    ctx.fill();
    {
      // Brushed grain on the steel.
      ctx.save();
      rounded(9, 8, WIDTH - 18, HEIGHT - 16, 32);
      ctx.clip();
      for (let y = 10; y < HEIGHT - 8; y += 1.5) {
        ctx.fillStyle = `rgba(255,255,255,${0.04 + 0.05 * ((y * 7.3) % 1)})`;
        ctx.fillRect(9, y, WIDTH - 18, 0.5);
      }
      ctx.restore();
    }
    // A chamfer between the case and the bezel.
    ctx.fillStyle = gradient(0, 16, 0, HEIGHT - 16, ['rgba(0,0,0,0.35)', 'rgba(255,255,255,0.18)']);
    rounded(15, 15, WIDTH - 30, HEIGHT - 30, 25);
    ctx.fill();

    // The printed bezel plate.
    ctx.fillStyle = CASE.plateEdge;
    rounded(18, 18, WIDTH - 36, HEIGHT - 36, 22);
    ctx.fill();
    ctx.fillStyle = CASE.plate;
    rounded(19.5, 19.5, WIDTH - 39, HEIGHT - 39, 21);
    ctx.fill();

    // Printing: the name, a rule, and the pushers' labels.
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = CASE.print;
    ctx.font = 'italic 800 12.5px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    spaced('WATCHTOWER', WIDTH / 2, 40.5, 2.6);
    ctx.fillStyle = CASE.accent;
    ctx.fillRect(FACE.x + 4, 45, 54, 1.4);
    ctx.fillRect(FACE.x + FACE.w - 58, 45, 54, 1.4);
    ctx.font = 'italic 700 6.5px "Helvetica Neue", Arial, sans-serif';
    ctx.fillStyle = CASE.label;
    spaced('24 HOUR DEFENSE', WIDTH / 2, 47.5, 1.4);

    const going = state.phase === 'wave' && !paused;
    ctx.font = '700 7.5px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = CASE.label;
    ctx.globalAlpha = state.phase === 'wave' && !paused && state.lightCooldown === 0 ? 1 : 0.55;
    spaced('◂ LIGHT', 24, 263, 0.9, 'left');
    ctx.globalAlpha = 1;
    // START/PAUSE, with the word that the pusher does now printed brighter.
    let right = WIDTH - 24;
    for (const [part, bright] of [['PAUSE ▸', going], ['/', true], ['START', !going]]) {
      ctx.globalAlpha = bright ? 1 : 0.5;
      right -= spaced(part, right, 263, 0.9, 'right') + 1.5;
    }
    ctx.globalAlpha = 1;
  }

  /** Letterspaced text, by hand, since canvas letterSpacing isn't everywhere yet. */
  function spaced(text, x, y, gap, align = 'center') {
    const widths = [...text].map((c) => ctx.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + gap * (text.length - 1);
    let at = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    const was = ctx.textAlign;
    ctx.textAlign = 'left';
    [...text].forEach((c, i) => {
      ctx.fillText(c, at, y);
      at += widths[i] + gap;
    });
    ctx.textAlign = was;
    return total;
  }

  // ── The LCD ────────────────────────────────────────────────────────────

  /** A seven-segment bar along an edge: a long hexagon with pointed ends. */
  function bar([ax, ay], [bx, by], half, inset) {
    const dx = bx - ax;
    const dy = by - ay;
    const l = Math.hypot(dx, dy);
    const ux = dx / l;
    const uy = dy / l;
    const nx = -uy * half;
    const ny = ux * half;
    const s = inset;
    const t = inset + half;
    ctx.beginPath();
    ctx.moveTo(ax + ux * s, ay + uy * s);
    ctx.lineTo(ax + ux * t + nx, ay + uy * t + ny);
    ctx.lineTo(bx - ux * t + nx, by - uy * t + ny);
    ctx.lineTo(bx - ux * s, by - uy * s);
    ctx.lineTo(bx - ux * t - nx, by - uy * t - ny);
    ctx.lineTo(ax + ux * t - nx, ay + uy * t - ny);
    ctx.closePath();
  }

  function line([ax, ay], [bx, by], inset) {
    const dx = bx - ax;
    const dy = by - ay;
    const l = Math.hypot(dx, dy);
    const ux = (dx / l) * inset;
    const uy = (dy / l) * inset;
    ctx.beginPath();
    ctx.moveTo(ax + ux, ay + uy);
    ctx.lineTo(bx - ux, by - uy);
    ctx.stroke();
  }

  /** Dot-matrix text; x is where `align` puts it. Returns its width. */
  function text(str, x, y, { px = 1.55, align = 'left', colour = ink(0.9) } = {}) {
    const chars = [...str];
    const width = chars.length * 6 * px - px;
    let at = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    ctx.fillStyle = colour;
    for (const c of chars) {
      const rows = FONT[c];
      if (rows) {
        rows.forEach((row, r) => {
          for (let k = 0; k < 5; k++) if (row[k] === '1') ctx.fillRect(at + k * px, y + r * px, px - 0.3, px - 0.3);
        });
      }
      at += 6 * px;
    }
    return width;
  }

  /** A pixel sprite centred on x, y. */
  function sprite(rows, x, y, px, colour, halo) {
    const w = rows[0].length * px;
    const h = rows.length * px;
    const left = Math.round((x - w / 2) * 4) / 4;
    const top = Math.round((y - h / 2) * 4) / 4;
    if (halo) {
      ctx.fillStyle = halo;
      rows.forEach((row, r) => {
        for (let k = 0; k < row.length; k++) if (row[k] === '1') ctx.fillRect(left + k * px - 1, top + r * px - 1, px + 2, px + 2);
      });
    }
    ctx.fillStyle = colour;
    rows.forEach((row, r) => {
      for (let k = 0; k < row.length; k++) if (row[k] === '1') ctx.fillRect(left + k * px, top + r * px, px - 0.25, px - 0.25);
    });
  }

  function drawFace(lightOn) {
    // The window's recess, then the glass.
    ctx.fillStyle = '#050605';
    rounded(FACE.x - 3, FACE.y - 3, FACE.w + 6, FACE.h + 6, 9);
    ctx.fill();
    const pal = lightOn ? GLOW : LCD;
    const g = ctx.createRadialGradient(WIDTH / 2, FACE.y + FACE.h * 0.45, 20, WIDTH / 2, FACE.y + FACE.h / 2, FACE.w * 0.62);
    g.addColorStop(0, pal.glass);
    g.addColorStop(1, pal.edge);
    ctx.fillStyle = g;
    rounded(FACE.x, FACE.y, FACE.w, FACE.h, 6);
    ctx.fill();
    // The inner shadow the bezel casts onto the LCD.
    ctx.save();
    rounded(FACE.x, FACE.y, FACE.w, FACE.h, 6);
    ctx.clip();
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 5;
    rounded(FACE.x - 1.5, FACE.y - 1, FACE.w + 3, FACE.h + 2, 7);
    ctx.stroke();
    ctx.restore();
  }

  function glass() {
    // A soft reflection across the crystal, over everything on the face.
    ctx.save();
    rounded(FACE.x, FACE.y, FACE.w, FACE.h, 6);
    ctx.clip();
    const g = ctx.createLinearGradient(FACE.x, FACE.y, FACE.x + FACE.w * 0.7, FACE.y + FACE.h);
    g.addColorStop(0, 'rgba(255,255,255,0.20)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.05)');
    g.addColorStop(0.36, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(FACE.x, FACE.y, FACE.w, FACE.h);
    ctx.restore();
  }

  // ── A frame ────────────────────────────────────────────────────────────

  function draw(state, { paused = false, time = 0, pressed = {}, end = null } = {}) {
    const dt = lastTime === null ? 1 : Math.min(0.1, Math.max(0, time - lastTime));
    lastTime = time;
    const dpr = canvas.width / WIDTH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    const lightOn = state.freeze > 0;
    const over = state.phase === 'over';
    const route = state.now.route;
    const onRoute = new Set(route.hops.map((h) => h.edge));
    const onNext = new Set(state.next.route.hops.map((h) => h.edge));
    const preview = state.phase === 'wave' && state.clock > SECONDS_PER_MINUTE - PREVIEW;
    const flash = preview && Math.floor(state.clock * 5) % 2 === 0;

    if (lastLives !== null && state.lives < lastLives) lostAt = time;
    lastLives = state.lives;

    drawCase(state, paused, pressed);
    drawFace(lightOn);

    // Segments turn over about a tenth of a second, like real liquid crystal.
    const ease = 1 - Math.exp(-dt / 0.06);
    EDGES.forEach((e, i) => {
      let want = 0;
      if (!over && isOpen(i, state.now.lit)) want = onRoute.has(i) ? ROUTE : e.kind === 'seg' ? LIT : 0;
      level[i] += (want - level[i]) * ease;
    });

    // Doorways off the route: a faint dotted trace.
    ctx.lineWidth = 1.2;
    ctx.setLineDash([1.2, 3]);
    ctx.strokeStyle = ink(0.12);
    EDGES.forEach((e, i) => {
      if (e.kind === 'door' && !onRoute.has(i)) line(NODES[e.a], NODES[e.b], 2);
    });
    ctx.setLineDash([]);

    // Each segment's shadow on the reflector behind the liquid crystal, then
    // the segment: ghost, lit or route; next minute's route flashes in.
    EDGES.forEach((e, i) => {
      if (e.kind !== 'seg' || level[i] < 0.12) return;
      ctx.fillStyle = LCD.shadow;
      ctx.save();
      ctx.translate(1.4, 1.8);
      bar(NODES[e.a], NODES[e.b], 4.8, 3);
      ctx.fill();
      ctx.restore();
    });
    EDGES.forEach((e, i) => {
      if (e.kind !== 'seg') return;
      let a = Math.max(GHOST, level[i]);
      if (flash && onNext.has(i) && level[i] < LIT) a = Math.max(a, 0.32);
      ctx.fillStyle = ink(a);
      bar(NODES[e.a], NODES[e.b], 4.8, 3);
      ctx.fill();
    });

    // Doorways on the route, and next minute's flashing in.
    ctx.lineCap = 'butt';
    if (flash) {
      ctx.setLineDash([2, 2.5]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = ink(0.32);
      for (const h of state.next.route.hops) if (EDGES[h.edge].kind === 'door' && !onRoute.has(h.edge)) line(NODES[h.a], NODES[h.b], 2);
      ctx.setLineDash([]);
    }
    EDGES.forEach((e, i) => {
      if (e.kind !== 'door' || level[i] < 0.05) return;
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = ink(level[i]);
      line(NODES[e.a], NODES[e.b], 2);
    });

    // Dashes marching along the route towards OUT.
    if (!over) {
      ctx.setLineDash([3, 7]);
      ctx.lineDashOffset = -time * 22;
      ctx.lineWidth = 2;
      ctx.strokeStyle = lightOn ? GLOW.glass : LCD.glass;
      for (const h of route.hops) line(NODES[h.a], NODES[h.b], EDGES[h.edge].kind === 'seg' ? 8 : 2);
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    }

    // The colon blinks each half second while the clock runs.
    const blink = state.phase !== 'wave' || paused || Math.floor(state.clock * 2) % 2 === 0;
    ctx.fillStyle = ink(over ? GHOST : blink ? ROUTE * 0.8 : GHOST);
    for (const [x, y] of COLON) ctx.fillRect(x - 3.5, y - 3.5, 7, 7);

    // Readouts along the top and bottom of the face.
    const top = FACE.y + 9;
    const bottom = FACE.y + FACE.h - 20;
    text(`WV${state.wave}`, FACE.x + 11, top);
    text(`:${String(secondsShown(state)).padStart(2, '0')}`, FACE.x + FACE.w - 11, top, { align: 'right' });
    let status = 'SET';
    if (state.phase === 'wave') {
      const left = Math.ceil(SECONDS_PER_MINUTE - state.clock);
      if (paused) status = Math.floor(time * 2) % 2 ? 'HOLD' : '';
      else if (left <= PREVIEW) status = `NEW PATH ${left}`;
      else status = route.end === OUT ? 'RUN' : 'WAIT';
    } else if (over) status = { board: 'TOP 10', initials: 'HI SCORE', sending: 'HI SCORE' }[end?.show] ?? '';
    text(status, WIDTH / 2, top, { align: 'center' });
    text(`G${state.gold}`, FACE.x + 11, bottom);
    // A life lost: the LIFE readout flashes inverted for a moment.
    const life = `LIFE ${state.lives}`;
    if (time - lostAt < 0.9 && Math.floor((time - lostAt) * 6) % 2 === 0) {
      const w = life.length * 6 * 1.55;
      ctx.fillStyle = ink(0.9);
      ctx.fillRect(FACE.x + FACE.w - 13 - w, bottom - 2.5, w + 4, 15);
      text(life, FACE.x + FACE.w - 11, bottom, { align: 'right', colour: lightOn ? GLOW.glass : LCD.glass });
    } else text(life, FACE.x + FACE.w - 11, bottom, { align: 'right' });

    // The LIGHT indicator: a lamp, and a bar that fills as it recharges.
    const ready = state.lightCooldown === 0;
    const lx = WIDTH / 2 - 18;
    sprite(SPRITES.lamp, lx, bottom + 4.5, 1.55, ink(state.phase === 'wave' && ready ? 0.9 : 0.25));
    const filled = Math.round(6 * (1 - state.lightCooldown / RULES.light.cooldown));
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = ink(k < filled ? 0.85 : GHOST * 1.6);
      ctx.fillRect(lx + 7 + k * 5, bottom + 1, 3.6, 7);
    }

    // Where the bugs are blocked: a red X that pulses.
    if (!over && route.end !== OUT) {
      const [px, py] = NODES[route.end];
      const X = ['1000001', '1100011', '0110110', '0011100', '0110110', '1100011', '1000001'];
      ctx.globalAlpha = Math.floor(time * 3) % 3 === 2 ? 0.45 : 1;
      sprite(X, px + 18, py, 1.7, BLOCKED);
      ctx.globalAlpha = 1;
    }

    // Towers: a dotted ring for each one's reach, the tower as a pixel icon,
    // and a ring that sweeps out when it's built.
    for (const t of over ? [] : state.towers) {
      if (!seen.has(t)) {
        seen.add(t);
        builtAt.set(t, time);
      }
      const age = time - builtAt.get(t);
      const r = RULES.tower.range;
      ctx.fillStyle = ink(0.2);
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * Math.PI * 2;
        ctx.fillRect(t.x + Math.cos(a) * r - 0.7, t.y + Math.sin(a) * r - 0.7, 1.4, 1.4);
      }
      if (age < 0.45) {
        const f = age / 0.45;
        ctx.strokeStyle = ink(0.6 * (1 - f));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 6 + f * (r - 6), 0, Math.PI * 2);
        ctx.stroke();
      }
      const pop = age < 0.15 ? Math.floor(age * 40) % 2 === 0 : true;
      if (pop) sprite(SPRITES.tower, t.x, t.y, 1.85, ink(0.92), lightOn ? GLOW.glass : LCD.glass);
    }
    // Shots: a dotted trace from tower to bug.
    for (const s of over ? [] : state.shots) {
      const l = Math.hypot(s.tx - s.x, s.ty - s.y);
      ctx.fillStyle = ink(0.85);
      for (let d = 7; d < l; d += 3.2) {
        ctx.fillRect(s.x + ((s.tx - s.x) * d) / l - 0.8, s.y + ((s.ty - s.y) * d) / l - 0.8, 1.6, 1.6);
      }
    }
    // Bugs: pixel beetles that scuttle, grey and still while the light's on.
    for (const bug of over ? [] : state.bugs) {
      const [x, y] = bugAt(bug);
      const frame = !lightOn && Math.floor(time * 8 + bug.id) % 2;
      sprite(SPRITES.bug[frame ? 1 : 0], x, y, 1.75, lightOn ? ink(0.45) : BUG, lightOn ? GLOW.glass : LCD.glass);
      const pips = Math.ceil(5 * Math.max(0, bug.hp / bug.maxHp));
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = k < pips ? BUG : ink(0.12);
        ctx.fillRect(x - 6.8 + k * 2.9, y - 11.5, 2.2, 2.2);
      }
    }

    if (over) drawEnd(end, time, lightOn ? GLOW.glass : LCD.glass);

    glass();
    if (lightOn) {
      // The backlight bleeds a little onto the bezel.
      ctx.save();
      ctx.shadowColor = 'rgba(140, 240, 205, 0.55)';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = 'rgba(140, 240, 205, 0.25)';
      ctx.lineWidth = 1;
      rounded(FACE.x - 1, FACE.y - 1, FACE.w + 2, FACE.h + 2, 7);
      ctx.stroke();
      ctx.restore();
    }
    ctx.textAlign = 'left';
  }

  // ── TIME UP ────────────────────────────────────────────────────────────

  /**
   * The end of a Play, in the LCD's pixels: the alarm and the tally, the top
   * 10, or the Initials being entered. `glassColour` is the glass, for text
   * shown inverted.
   */
  function drawEnd(end, time, glassColour) {
    const show = end?.show ?? 'tally';
    if (show === 'tally') {
      // The alarm: TIME UP flashing, and the tally underneath.
      const on = Math.floor(time * 2.5) % 4 !== 3;
      if (on) text('TIME UP', CX, CY - 48, { px: 3.6, align: 'center' });
      if (end) {
        text(`SCORE ${end.score}`, CX, CY - 14, { px: 2.4, align: 'center' });
        text(`${end.waves} WAVE${end.waves === 1 ? '' : 'S'}  ${end.kills} BUGS`, CX, CY + 12, { align: 'center' });
      }
    } else if (show === 'board') {
      const rows = end.top;
      if (!rows) text('BOARD OFFLINE', CX, CY - 18, { px: 2, align: 'center' });
      else if (rows.length === 0) text('NO SCORES YET', CX, CY - 18, { px: 2, align: 'center' });
      // Two columns of five: rank, Initials and Score, yours shown inverted.
      rows.forEach((e, i) => {
        const x = i < 5 ? FACE.x + 16 : CX + 14;
        const y = FACE.y + 30 + (i % 5) * 20;
        const row = `${String(i + 1).padStart(2, ' ')} ${e.initials} ${String(e.score).padStart(5, ' ')}`;
        if (i === end.mine && Math.floor(time * 2) % 4 !== 3) {
          ctx.fillStyle = ink(0.9);
          ctx.fillRect(x - 3, y - 3, row.length * 6 * 1.55 + 4, 16);
          text(row, x, y, { colour: glassColour });
        } else text(row, x, y);
      });
    } else {
      // The Initials: the one being set blinks, with an arrow above and below
      // and a bar under it.
      const { xs, top, px } = INITIALS;
      text(`SCORE ${end.score}`, CX, FACE.y + 28, { px: 2, align: 'center' });
      const entering = show === 'initials';
      end.letters.forEach((c, i) => {
        const here = entering && i === end.at;
        if (!here || Math.floor(time * 3) % 3 !== 2) text(c, xs[i], top, { px, align: 'center' });
        if (!here) return;
        ctx.fillStyle = ink(0.9);
        ctx.fillRect(xs[i] - 15, top + 7 * px + 4, 30, 3);
        sprite(SPRITES.up, xs[i], top - 9, 1.8, ink(0.6));
        sprite(SPRITES.down, xs[i], top + 7 * px + 15, 1.8, ink(0.6));
      });
      if (entering) text('LIGHT: LETTER  START: SET', CX, CY + 52, { align: 'center' });
      else if (Math.floor(time * 3) % 2 === 0) text('SENDING', CX, CY + 52, { align: 'center' });
      return;
    }
    if (end?.note) text(end.note, CX, CY + 44, { align: 'center' });
  }

  function initialsAt() {
    const { xs, top, px } = INITIALS;
    return [xs, top + (7 * px) / 2];
  }

  return { fit, draw, toFace, initialsAt };
}
