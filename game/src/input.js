// Keyboard and pointer input. Arrow keys / WASD steer the ship in all four directions; the
// mouse steers it too — the ship chases the pointer when no key is held, so the whole game is
// playable with the mouse alone. One-shot presses (start / restart / pause) are queued as bit
// flags and taken once by the loop, so a press between two frames is never lost or counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target, toField) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let actions = 0;
  // Pointer position in field coordinates; null until the mouse first moves over the canvas.
  let pointer = null;
  let pointerFresh = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
  });
  target.addEventListener('pointermove', (event) => {
    pointer = toField(event.clientX, event.clientY);
    pointerFresh = performance.now();
  });
  target.addEventListener('pointerdown', (event) => {
    pointer = toField(event.clientX, event.clientY);
    pointerFresh = performance.now();
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Steering from the keys: { x: -1..1, y: -1..1 }. Zero when no key is held. */
    keys() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** The pointer target in field coordinates, or null when the mouse has not moved yet
     *  (or has been idle for a while, so a stale pointer cannot drag the ship). */
    pointerTarget() {
      if (pointer === null) return null;
      if (performance.now() - pointerFresh > 4000) return null;
      return pointer;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
