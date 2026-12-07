// Watchtower's controls: taps on the face, the two buttons under the watch,
// keys, and pausing when the player looks away. It turns them into calls on
// the handlers it's given and knows nothing of the rules.
//
//   createInput({ face, lightButton, startButton, restartButton }, handlers) -> { destroy }
//   handlers: onTap(clientX, clientY), onLight(), onStart(), onRestart(), onAway()
//
// Keys: Space or Enter is START/PAUSE, L is LIGHT. A blur or a hidden tab
// calls onAway, which pauses a Wave.

export function createInput({ face, lightButton, startButton, restartButton }, handlers) {
  const off = [];
  const on = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    off.push(() => target.removeEventListener(type, fn, opts));
  };

  on(face, 'click', (ev) => handlers.onTap(ev.clientX, ev.clientY));
  on(lightButton, 'click', () => handlers.onLight());
  on(startButton, 'click', () => handlers.onStart());
  on(restartButton, 'click', () => handlers.onRestart());

  on(window, 'keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat) return;
    // A focused button already answers Space and Enter with a click.
    if ((ev.key === ' ' || ev.key === 'Enter') && ev.target instanceof HTMLButtonElement) return;
    if (ev.key === ' ' || ev.key === 'Enter') handlers.onStart();
    else if (ev.key === 'l' || ev.key === 'L') handlers.onLight();
    else return;
    ev.preventDefault();
  });
  on(window, 'blur', () => handlers.onAway());
  on(document, 'visibilitychange', () => {
    if (document.hidden) handlers.onAway();
  });

  return {
    destroy() {
      for (const f of off) f();
    },
  };
}
