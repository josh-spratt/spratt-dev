// Watchtower's picture: the watch, its LCD face and what's happening on it,
// drawn from the simulation's state onto a canvas. It reads the state and
// never changes it.
//
//   createView(canvas) -> { fit(cssWidth, dpr), draw(state, ui), toFace(clientX, clientY) }
//   ui is { paused, time }: time is real seconds, for the marching dashes.
//
// It should look like a watch first and a game second. The route is the one
// thing added to the face: its segments are solid black with light dashes
// marching towards OUT, and other lit segments a lighter grey so the time
// still reads. In a Wave's last 2 seconds of each minute the next minute's
// route flashes and the status reads NEW PATH. A red X marks where bugs are
// blocked.

import { WIDTH, HEIGHT, FACE, NODES, EDGES, COLON, OUT, isOpen } from './board.js?v=2026-12-06-v1';
import { RULES, SECONDS_PER_MINUTE, bugAt, secondsShown } from './sim.js?v=2026-12-06-v1';

const INK = '#2C2C2A';
const CASE = '#444441';
const BEZEL = '#2C2C2A';
const BUTTON = '#5F5E5A';
const ENGRAVING = '#B4B2A9';
const LABEL = '#888780';
const LCD = { face: '#C9C8B8', ghost: '#BDBCAC', door: '#B9B8A8', lit: '#7A7970' };
const BACKLIGHT = { face: '#9FE1CB', ghost: '#8AD3BA', door: '#85CDB4' };
const NEXT_ROUTE = '#185FA5';
const BLOCKED = '#A32D2D';
const TOWER = '#0F6E56';
const BUG = '#D85A30';
const BUG_FROZEN = '#888780';
const BUG_HP = '#993C1D';

/** How many seconds before each new minute its route starts to flash. */
export const PREVIEW = 2;

export function createView(canvas) {
  const ctx = canvas.getContext('2d');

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

  function rounded(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  function drawCase(state, paused) {
    ctx.fillStyle = BUTTON;
    for (const y of [72, 196]) {
      rounded(2, y, 10, 26, 3);
      rounded(WIDTH - 12, y, 10, 26, 3);
    }
    ctx.fillStyle = CASE;
    rounded(8, 8, WIDTH - 16, HEIGHT - 16, 34);
    ctx.fillStyle = BEZEL;
    rounded(20, 22, WIDTH - 40, HEIGHT - 44, 18);
    ctx.fillStyle = ENGRAVING;
    ctx.font = '500 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('W A T C H T O W E R', WIDTH / 2, 40);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = LABEL;
    ctx.textAlign = 'left';
    ctx.fillText('LIGHT', 24, 264);
    ctx.textAlign = 'right';
    ctx.fillText(state.phase === 'wave' && !paused ? 'PAUSE' : 'START', WIDTH - 24, 264);
  }

  function draw(state, { paused = false, time = 0 } = {}) {
    const dpr = canvas.width / WIDTH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    const lightOn = state.freeze > 0;
    const pal = lightOn ? { ...LCD, ...BACKLIGHT } : LCD;
    const route = state.now.route;
    const onRoute = new Set(route.hops.map((h) => h.edge));
    const onNext = new Set(state.next.route.hops.map((h) => h.edge));

    drawCase(state, paused);

    // The face.
    ctx.fillStyle = pal.face;
    rounded(FACE.x, FACE.y, FACE.w, FACE.h, 6);
    ctx.lineCap = 'round';
    const preview = state.phase === 'wave' && state.clock > SECONDS_PER_MINUTE - PREVIEW;
    const flash = preview && Math.floor(state.clock * 5) % 2 === 0;

    // Doorways off the route, faint.
    ctx.lineWidth = 2;
    ctx.strokeStyle = pal.door;
    EDGES.forEach((e, i) => {
      if (e.kind === 'door' && !onRoute.has(i)) line(NODES[e.a], NODES[e.b], 0);
    });

    // Segments: the route black, other lit ones grey, unlit ones a ghost;
    // the next minute's route flashes in the last seconds.
    ctx.lineWidth = 9;
    EDGES.forEach((e, i) => {
      if (e.kind !== 'seg') return;
      let colour = pal.ghost;
      if (isOpen(i, state.now.lit)) colour = onRoute.has(i) ? INK : pal.lit;
      else if (flash && onNext.has(i)) colour = LABEL;
      ctx.strokeStyle = colour;
      line(NODES[e.a], NODES[e.b], 7);
    });
    if (flash) {
      ctx.setLineDash([2, 4]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = NEXT_ROUTE;
      for (const h of state.next.route.hops) if (EDGES[h.edge].kind === 'door') line(NODES[h.a], NODES[h.b], 0);
      ctx.setLineDash([]);
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    for (const h of route.hops) if (EDGES[h.edge].kind === 'door') line(NODES[h.a], NODES[h.b], 0);

    // Dashes marching along the route towards OUT.
    ctx.setLineDash([3, 7]);
    ctx.lineDashOffset = -time * 22;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = pal.face;
    ctx.lineCap = 'butt';
    for (const h of route.hops) line(NODES[h.a], NODES[h.b], EDGES[h.edge].kind === 'seg' ? 7 : 0);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.lineCap = 'round';

    // The colon blinks each half second while the clock runs.
    const blink = state.phase !== 'wave' || paused || Math.floor(state.clock * 2) % 2 === 0;
    ctx.fillStyle = blink ? pal.lit : pal.ghost;
    for (const [x, y] of COLON) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // LCD readouts.
    ctx.fillStyle = INK;
    ctx.font = '500 13px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`WV${state.wave}`, FACE.x + 10, FACE.y + 22);
    ctx.textAlign = 'right';
    ctx.fillText(`:${String(secondsShown(state)).padStart(2, '0')}`, FACE.x + FACE.w - 10, FACE.y + 22);
    ctx.textAlign = 'center';
    let status = 'SET';
    if (state.phase === 'wave') {
      const left = Math.ceil(SECONDS_PER_MINUTE - state.clock);
      if (paused) status = 'HOLD';
      else if (left <= PREVIEW) status = `NEW PATH ${left}`;
      else status = route.end === OUT ? 'RUN' : 'WAIT';
    }
    ctx.fillText(status, WIDTH / 2, FACE.y + 22);
    ctx.textAlign = 'left';
    ctx.fillText(`G${state.gold}`, FACE.x + 10, FACE.y + FACE.h - 10);
    ctx.textAlign = 'right';
    ctx.fillText(`LIFE ${state.lives}`, FACE.x + FACE.w - 10, FACE.y + FACE.h - 10);

    // Where the bugs are blocked.
    if (route.end !== OUT) {
      const [px, py] = NODES[route.end];
      const x = px + 11;
      ctx.strokeStyle = BLOCKED;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(x - 5, py - 5);
      ctx.lineTo(x + 5, py + 5);
      ctx.moveTo(x + 5, py - 5);
      ctx.lineTo(x - 5, py + 5);
      ctx.stroke();
      ctx.lineCap = 'round';
    }

    // Towers, shots and bugs.
    for (const t of state.towers) {
      ctx.fillStyle = 'rgba(15, 110, 86, 0.10)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, RULES.tower.range, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = TOWER;
      ctx.fillRect(t.x - 6, t.y - 6, 12, 12);
    }
    ctx.strokeStyle = TOWER;
    ctx.lineWidth = 2;
    for (const s of state.shots) {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.tx, s.ty);
      ctx.stroke();
    }
    for (const bug of state.bugs) {
      const [x, y] = bugAt(bug);
      ctx.fillStyle = lightOn ? BUG_FROZEN : BUG;
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = BUG_HP;
      ctx.fillRect(x - 7, y - 11, 14 * Math.max(0, bug.hp / bug.maxHp), 2.5);
    }

    if (state.phase === 'over') {
      ctx.fillStyle = 'rgba(44, 44, 42, 0.88)';
      rounded(FACE.x, FACE.y, FACE.w, FACE.h, 6);
      ctx.fillStyle = '#F1EFE8';
      ctx.textAlign = 'center';
      ctx.font = '500 18px ui-monospace, Menlo, monospace';
      ctx.fillText('TIME UP', WIDTH / 2, FACE.y + FACE.h / 2 - 4);
      ctx.font = '12px ui-monospace, Menlo, monospace';
      ctx.fillText(`WV${state.wave}  ${state.kills} BUGS`, WIDTH / 2, FACE.y + FACE.h / 2 + 18);
    }
    ctx.textAlign = 'left';
  }

  return { fit, draw, toFace };
}
