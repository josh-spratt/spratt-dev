// Watchtower: tower defense on a digital watch face. Bugs walk only the lit
// segments of the clock's digits, so every minute the time ticks over the
// path changes shape; a 1 on the face blocks it until the next minute.
//
// mountWatchtower(container, { homeHref, startMinute }) -> destroy
//   homeHref     where the jspratt.dev link goes; without it the link is left out
//   startMinute  the clock at the start of a Play (minutes after midnight), else 23:58
//
// The board is in board.js, where bugs go in paths.js, the rules in sim.js
// (headless, tested in tests/watchtower/), the picture in draw.js and the
// controls in input.js. This module runs the fixed 1/60 s loop, the pushers
// (buttons laid over the case) and the hint on the desk.

import { newRun, step, build, startWave, light, STEP, RULES } from './sim.js?v=2026-12-06-v2';
import { createView } from './draw.js?v=2026-12-06-v2';
import { createInput } from './input.js?v=2026-12-06-v2';
import { OUT } from './board.js?v=2026-12-06-v2';

// Matches the ?v= on the imports above (and in the other modules and
// play.js). Bump them together when a deploy must beat a stale browser cache:
// there's no build step to hash the filenames.
const CACHE_BUST = '2026-12-06-v2';

const REFUSED = {
  segment: 'Bugs walk the segments: build beside them',
  crowded: 'Too close to another tower',
  gold: `A tower costs ${RULES.tower.cost} gold`,
};

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.filter(Boolean));
  return node;
}

export async function mountWatchtower(container, opts = {}) {
  const { homeHref, startMinute } = opts;
  // The stylesheet goes in first and the game waits for it, so the first frame
  // is never unstyled. A stylesheet that fails still lets the game run.
  const link = h('link', { rel: 'stylesheet', href: new URL(`./watchtower.css?v=${CACHE_BUST}`, import.meta.url).href });
  const styled = new Promise((resolve) => {
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
  container.append(link);
  await styled;

  const face = h('canvas', { class: 'wt-face', 'aria-label': 'Watchtower: a digital watch whose lit segments are the bugs’ path' });
  // The pushers on the case are the real controls: each button sits over its
  // pusher and the corner of the bezel beside it, so it's big enough to tap.
  const lightButton = h('button', { class: 'wt-pusher wt-pusher-light', type: 'button' });
  const startButton = h('button', { class: 'wt-pusher wt-pusher-start', type: 'button' });
  const hint = h('p', { class: 'wt-hint', role: 'status' });
  const restartButton = h('button', { class: 'wt-restart', type: 'button', text: 'Restart' });
  const shelf = homeHref ? h('a', { class: 'wt-shelf', href: homeHref, text: 'jspratt.dev' }) : null;
  const root = h('div', { class: 'wt' },
    h('div', { class: 'wt-stage' },
      h('div', { class: 'wt-watch' },
        h('div', { class: 'wt-strap wt-strap-top', 'aria-hidden': 'true' }),
        h('div', { class: 'wt-strap wt-strap-bottom', 'aria-hidden': 'true' }),
        face,
        lightButton,
        startButton,
      ),
    ),
    h('div', { class: 'wt-foot' }, hint, restartButton),
    shelf,
  );
  container.append(root);

  const view = createView(face);
  const fit = () => view.fit(face.getBoundingClientRect().width, window.devicePixelRatio || 1);
  fit();
  const resize = new ResizeObserver(fit);
  resize.observe(face);

  let state = newRun({ startMinute });
  let paused = false;
  let said = null; // a refusal to show in the hint for a moment
  let saidUntil = 0;
  let time = 0;
  // Which pushers are held down, and until when a key or click shows them pressed.
  const held = { light: false, start: false };
  const pulse = { light: -1, start: -1 };
  for (const [name, button] of [['light', lightButton], ['start', startButton]]) {
    const up = () => { held[name] = false; };
    button.addEventListener('pointerdown', () => { held[name] = true; });
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('pointerleave', up);
    button.addEventListener('click', () => { pulse[name] = time + 0.12; });
  }

  function say(text) {
    said = text;
    saidUntil = time + 2.5;
  }

  const input = createInput({ face, lightButton, startButton, restartButton }, {
    onTap(x, y) {
      const why = build(state, ...view.toFace(x, y));
      if (why && REFUSED[why]) say(REFUSED[why]);
    },
    onLight() {
      if (!paused) light(state);
    },
    onStart() {
      if (state.phase === 'over') restart();
      else if (state.phase === 'build') startWave(state);
      else paused = !paused;
    },
    onRestart: restart,
    onAway() {
      if (state.phase === 'wave') paused = true;
    },
  });

  function restart() {
    state = newRun({ startMinute });
    paused = false;
    said = null;
  }

  // The buttons and hint change only when what they say does.
  let shown = '';
  function label() {
    let start = 'Pause';
    if (state.phase === 'over') start = 'Play again';
    else if (state.phase === 'build') start = `Start wave ${state.wave}`;
    else if (paused) start = 'Resume';
    const wait = Math.ceil(state.lightCooldown);
    const lightText = wait > 0 ? `Light (ready in ${wait}s)` : 'Light';
    let tip;
    if (said && time < saidUntil) tip = said;
    else if (state.phase === 'over') tip = `Time’s up: ${state.kills} bugs squashed, wave ${state.wave}. Press START to play again.`;
    else if (state.phase === 'build') tip = `Bugs follow the dark route. Tap the face beside it to build a tower (${RULES.tower.cost} gold), then press START.`;
    else if (state.now.route.end !== OUT) tip = 'The red X is where bugs are stuck until the minute changes.';
    else tip = `Press LIGHT to freeze the bugs for ${RULES.light.freeze} seconds.`;
    const key = [start, lightText, tip, state.phase === 'wave' && !paused && wait === 0].join('|');
    if (key === shown) return;
    shown = key;
    startButton.setAttribute('aria-label', start);
    lightButton.setAttribute('aria-label', lightText);
    lightButton.setAttribute('aria-disabled', String(state.phase !== 'wave' || paused || wait > 0));
    hint.textContent = tip;
  }

  let last = performance.now();
  let acc = 0;
  let frame = 0;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;
    if (paused) acc = 0;
    else {
      acc += dt;
      while (acc >= STEP) {
        step(state, STEP);
        acc -= STEP;
      }
    }
    view.draw(state, { paused, time, pressed: { light: held.light || time < pulse.light, start: held.start || time < pulse.start } });
    label();
  }
  frame = requestAnimationFrame(tick);

  return function destroy() {
    cancelAnimationFrame(frame);
    resize.disconnect();
    input.destroy();
    root.remove();
    link.remove();
  };
}
