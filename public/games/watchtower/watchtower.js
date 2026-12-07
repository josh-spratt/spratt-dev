// Watchtower: tower defense on a digital watch face. Bugs walk only the lit
// segments of the clock's digits, so every minute the time ticks over the
// path changes shape; a 1 on the face blocks it until the next minute.
//
// mountWatchtower(container, { homeHref, leaderboard, startMinute }) -> destroy
//   homeHref     where the jspratt.dev link goes; without it the link is left out
//   onEvent      gets { event: 'play' } when a Play's first Wave starts, and
//                { event: 'finish', ending: 'time-up', survived: false } at TIME UP
//   leaderboard  { start, submit, top }, backed by the page (play.js); without it there's no board
//   startMinute  the clock at the start of a Play (minutes after midnight), else 23:58
//
// The board is in board.js, where bugs go in paths.js, the rules in sim.js
// (headless, tested in tests/watchtower/), the Score in score.js, the picture
// in draw.js and the controls in input.js. This module runs the fixed 1/60 s
// loop, the pushers (buttons laid over the case), the hint on the desk and
// the Leaderboard.
//
// The Leaderboard, all on the watch: each Play asks leaderboard.start() for a
// run id when its first Wave starts. At TIME UP the tally shows; a Score that
// makes the top 10 then asks for Initials on the face, arcade style (LIGHT
// steps the letter, START sets it, or type them), and sends them with
// leaderboard.submit(). After that, or when the board can't be reached,
// there's no run (a preview) or the Worker refuses the Score, the face takes
// turns between the tally and the top 10, and the hint says what happened.

import { newRun, step, build, startWave, light, STEP, RULES, START_MINUTE } from './sim.js?v=2026-12-06-v4';
import { scoreOf } from './score.js?v=2026-12-06-v4';
import { createView } from './draw.js?v=2026-12-06-v4';
import { createInput } from './input.js?v=2026-12-06-v4';
import { OUT } from './board.js?v=2026-12-06-v4';

// Matches the ?v= on the imports above (and in the other modules and
// play.js). Bump them together when a deploy must beat a stale browser cache:
// there's no build step to hash the filenames.
const CACHE_BUST = '2026-12-06-v4';

const REFUSED = {
  segment: 'Bugs walk the segments: build beside them',
  crowded: 'Too close to another tower',
  gold: `A tower costs ${RULES.tower.cost} gold`,
};

/** How many Scores the board shows (the Worker's BOARD_SIZE). */
const BOARD_SIZE = 10;
const INITIALS_KEY = 'watchtower:initials';
/** Seconds after TIME UP, or after the Initials, before START plays again, so a held or mashed pusher doesn't skip the board. */
const SETTLE = 1;
/** How long the face shows the tally, then the board, as it takes turns between them. */
const TALLY_SECONDS = 3.5;
const BOARD_SECONDS = 6;

function readInitials() {
  try {
    const saved = localStorage.getItem(INITIALS_KEY) ?? '';
    return /^[A-Z]{3}$/.test(saved) ? saved : null;
  } catch {
    return null;
  }
}

function saveInitials(initials) {
  try {
    localStorage.setItem(INITIALS_KEY, initials);
  } catch {
    // Next time just starts from AAA.
  }
}

/** Whether `score` would get onto the board `top` (null when it couldn't be read: worth asking). */
function makesBoard(top, score) {
  if (score <= 0) return false;
  if (!top) return true;
  return top.length < BOARD_SIZE || score > top[BOARD_SIZE - 1].score;
}

/** How many more points `score` needed to get onto a full board. */
const pointsOff = (top, score) => (top?.length >= BOARD_SIZE ? top[BOARD_SIZE - 1].score - score + 1 : 0);

const ordinal = (n) => {
  const v = n % 100;
  return n + (['th', 'st', 'nd', 'rd'][(v - 20) % 10] || ['th', 'st', 'nd', 'rd'][v] || 'th');
};

const points = (n) => n.toLocaleString('en-GB');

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
  const { homeHref, onEvent, leaderboard, startMinute } = opts;
  // The stylesheet goes in first and the game waits for it, so the first frame
  // is never unstyled. A stylesheet that fails still lets the game run.
  const link = h('link', { rel: 'stylesheet', href: new URL(`./watchtower.css?v=${CACHE_BUST}`, import.meta.url).href });
  const styled = new Promise((resolve) => {
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
  container.append(link);
  await styled;

  const FACE_LABEL = 'Watchtower: a digital watch whose lit segments are the bugs’ path';
  const face = h('canvas', { class: 'wt-face', 'aria-label': FACE_LABEL });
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
  const firstMinute = state.minute;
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
      if (end?.mode === 'initials') return entry.tap(...view.toFace(x, y));
      const why = build(state, ...view.toFace(x, y));
      if (why && REFUSED[why]) say(REFUSED[why]);
    },
    onLight() {
      if (end?.mode === 'initials') return entry.spin(1);
      if (!paused) light(state);
    },
    onStart() {
      if (end?.mode === 'initials') return entry.next();
      if (state.phase === 'over') {
        if (end && end.mode !== 'sending' && time - end.settled >= SETTLE) restart();
      } else if (state.phase === 'build') {
        if (state.wave === 1) {
          beginRun();
          onEvent?.({ event: 'play' });
        }
        startWave(state);
      } else paused = !paused;
    },
    onRestart() {
      if (end?.mode === 'initials') entry.skip();
      else restart();
    },
    onKey: (key) => end?.mode === 'initials' && entry.key(key),
    onAway() {
      if (state.phase === 'wave') paused = true;
    },
  });

  function restart() {
    state = newRun({ startMinute });
    paused = false;
    said = null;
    end = null;
    run = Promise.resolve(null);
  }

  // ── The Leaderboard ────────────────────────────────────────────────────

  // The board as last read: undefined while loading, null when it can't be reached.
  let top;
  // This Play's run id, once leaderboard.start() answers (null: none, so no sending).
  let run = Promise.resolve(null);
  // The Play that ended, and what the face shows for it: its tally and Score,
  // `mode` ('tally' until the run is in, then 'initials', 'sending' or
  // 'board'), the Initials being entered, `mine` (its place on the board, or
  // -1), the face's short `note` and the hint's longer `tip`. `settled` is when
  // START may play again; `shownAt` when the face started taking turns.
  let end = null;

  function beginRun() {
    if (!leaderboard) return;
    run = Promise.resolve()
      .then(() => leaderboard.start())
      .then((started) => (Number.isInteger(started?.run) ? started.run : null), () => null);
    readBoard(); // fresh, to know at TIME UP whether the Score makes it
  }

  async function readBoard() {
    let read = null;
    try {
      read = await leaderboard.top();
    } catch {
      // Unreachable: said so at TIME UP.
    }
    top = Array.isArray(read) ? read : null;
  }

  /** TIME UP: the tally at once, then, once the run id is in, Initials or the board. */
  async function onTimeUp() {
    onEvent?.({ event: 'finish', ending: 'time-up', survived: false });
    const waves = state.wave - 1;
    const tally = { waves, kills: state.kills, minutes: state.minute - firstMinute, score: scoreOf(waves, state.kills) };
    const play = (end = { ...tally, mode: 'tally', mine: -1, note: '', tip: '', settled: time + SETTLE, shownAt: time });
    if (!leaderboard) return; // the tally, and nothing more
    const id = await run;
    if (end !== play) return; // already playing again
    if (id && makesBoard(top, play.score)) return askInitials(play, id);
    const off = pointsOff(top, play.score);
    if (!id && top === null) showBoard(play, 'SCORE STAYS HERE', 'The Leaderboard can’t be reached, so this Score stays here.');
    else if (!id) showBoard(play, 'KEPT ON JSPRATT.DEV', 'Scores are only kept on jspratt.dev, so this one wasn’t sent.');
    else showBoard(play, `${points(off)} OFF THE BOARD`, `${points(off)} ${off === 1 ? 'point' : 'points'} off the board.`);
  }

  /** The face takes turns between the tally and the top 10, with `note` under them. */
  function showBoard(play, note, tip, mine = -1) {
    Object.assign(play, { mode: 'board', note, tip, mine });
  }

  // The Initials being entered, arcade style: LIGHT or ↑ ↓ steps the letter,
  // START or → sets it and moves on (sending after the third), typing a letter
  // sets it, ← or Backspace goes back, Enter sends, Esc or Skip skips. A tap
  // above a letter steps it up and below steps it down. The last Initials used
  // start it off, so sending again is three presses of START.
  const entry = {
    spin(d) {
      const { letters, at } = end;
      letters[at] = String.fromCharCode(((letters[at].charCodeAt(0) - 65 + d + 26) % 26) + 65);
    },
    next() {
      if (end.at === 2) return entry.send();
      end.at += 1;
    },
    tap(x, y) {
      const [slots, mid] = view.initialsAt();
      end.at = slots.reduce((best, sx, i) => (Math.abs(x - sx) < Math.abs(x - slots[best]) ? i : best), 0);
      entry.spin(y < mid ? 1 : -1);
    },
    key(key) {
      if (/^[a-z]$/i.test(key)) {
        end.letters[end.at] = key.toUpperCase();
        end.at = Math.min(2, end.at + 1);
      } else if (key === 'Backspace' || key === 'ArrowLeft') end.at = Math.max(0, end.at - 1);
      else if (key === 'ArrowRight') end.at = Math.min(2, end.at + 1);
      else if (key === 'ArrowUp') entry.spin(1);
      else if (key === 'ArrowDown') entry.spin(-1);
      else if (key === 'Enter') entry.send();
      else if (key === 'Escape') entry.skip();
      else return false;
      return true;
    },
    skip() {
      showBoard(end, 'NOT SENT', 'Not sent.');
      end.settled = time + SETTLE;
      end.shownAt = time;
    },
    async send() {
      const play = end;
      const initials = play.letters.join('');
      saveInitials(initials);
      play.mode = 'sending';
      let sent = null;
      try {
        sent = await leaderboard.submit({ run: play.run, initials, waves: play.waves, kills: play.kills, minutes: play.minutes, score: play.score });
      } catch {
        // Unreachable: said so below.
      }
      if (end !== play) return;
      play.settled = time + SETTLE;
      play.shownAt = time - TALLY_SECONDS; // straight to the board
      if (sent?.refused) return showBoard(play, 'NOT ACCEPTED', 'Your Score was not accepted.');
      if (!sent || !Array.isArray(sent.top)) {
        return showBoard(play, 'NOT SENT: OFFLINE', 'Your Score couldn’t be sent: the Leaderboard can’t be reached right now.');
      }
      top = sent.top;
      const mine = sent.rank <= BOARD_SIZE ? sent.rank - 1 : -1;
      if (mine >= 0) showBoard(play, `${initials} ${ordinal(sent.rank).toUpperCase()}!`, `${initials}, you’re ${ordinal(sent.rank)}!`, mine);
      else {
        const off = points(pointsOff(top, play.score));
        showBoard(play, `${ordinal(sent.rank).toUpperCase()}: ${off} OFF`, `${ordinal(sent.rank)}: ${off} points off the board.`);
      }
    },
  };

  function askInitials(play, id) {
    Object.assign(play, { mode: 'initials', run: id, letters: (readInitials() ?? 'AAA').split(''), at: 0 });
  }

  /** What the face shows at TIME UP, for draw.js. */
  function endView() {
    if (!end) return null;
    let show = end.mode;
    if (show === 'board') {
      const t = (time - end.shownAt) % (TALLY_SECONDS + BOARD_SECONDS);
      show = t < TALLY_SECONDS ? 'tally' : 'board';
    }
    return { ...end, show, top: top ?? null };
  }

  // The buttons and hint change only when what they say does.
  let shown = '';
  function label() {
    let start = 'Pause';
    if (end?.mode === 'initials') start = end.at === 2 ? 'Send Initials' : 'Set letter';
    else if (state.phase === 'over') start = 'Play again';
    else if (state.phase === 'build') start = `Start wave ${state.wave}`;
    else if (paused) start = 'Resume';
    const wait = Math.ceil(state.lightCooldown);
    let lightText = wait > 0 ? `Light (ready in ${wait}s)` : 'Light';
    if (end?.mode === 'initials') lightText = 'Next letter';
    let tip;
    if (said && time < saidUntil) tip = said;
    else if (end?.mode === 'initials') {
      tip = `You made the board with ${points(end.score)}! Your Initials: ${end.letters.join('')}. LIGHT changes the letter, START sets it, or type them. Enter sends, Esc skips.`;
    } else if (end?.mode === 'sending') tip = 'Sending…';
    else if (state.phase === 'over') {
      const tally = end ? `Score ${points(end.score)}: ${end.waves} ${end.waves === 1 ? 'wave' : 'waves'} cleared, ${end.kills} bugs squashed.` : '';
      tip = `Time’s up! ${tally} ${end?.tip ?? ''} Press START to play again.`.replace(/\s+/g, ' ');
    }
    else if (state.phase === 'build') tip = `Bugs follow the dark route. Tap the face beside it to build a tower (${RULES.tower.cost} gold), then press START.`;
    else if (state.now.route.end !== OUT) tip = 'The red X is where bugs are stuck until the minute changes.';
    else tip = `Press LIGHT to freeze the bugs for ${RULES.light.freeze} seconds.`;
    const entering = end?.mode === 'initials';
    const board = end?.mode === 'board' && top ? top.map((e, i) => `${i + 1} ${e.initials} ${e.score}`).join(', ') : '';
    const key = [start, lightText, tip, state.phase === 'wave' && !paused && wait === 0, entering, board].join('|');
    if (key === shown) return;
    shown = key;
    startButton.setAttribute('aria-label', start);
    lightButton.setAttribute('aria-label', lightText);
    lightButton.setAttribute('aria-disabled', String(!entering && (state.phase !== 'wave' || paused || wait > 0)));
    restartButton.textContent = entering ? 'Skip' : 'Restart';
    face.setAttribute('aria-label', board ? `Watchtower’s Leaderboard: ${board}` : FACE_LABEL);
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
    if (state.phase === 'over' && !end) onTimeUp();
    view.draw(state, { paused, time, pressed: { light: held.light || time < pulse.light, start: held.start || time < pulse.start }, end: endView() });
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
