// Keyboard and pointer input. Held keys give a thrust vector; one-shot presses (start,
// restart, pause, dock actions) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. A mouse click sets a nav
// point the ship steers toward until it arrives or the pilot takes the stick again.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN_TOGGLE = 4;
export const ACTION_REFUEL = 8;
export const ACTION_SELL = 16;
export const ACTION_BUY_TANK = 32;
export const ACTION_BUY_SCANNER = 64;
export const ACTION_BUY_ENGINE = 128;
export const ACTION_MUTE = 256;

const THRUST_KEYS = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let navPoint = null;
  let scanHeld = false;

  function press(action) {
    actions |= action;
  }

  window.addEventListener('keydown', (event) => {
    if (event.code in THRUST_KEYS) {
      held.add(event.code);
      navPoint = null;
    } else if (event.code === 'Space' || event.code === 'Enter') {
      if (!event.repeat) press(ACTION_CONFIRM);
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) press(ACTION_PAUSE);
    } else if (event.code === 'KeyE') {
      scanHeld = true;
    } else if (event.code === 'KeyR') {
      if (!event.repeat) press(ACTION_REFUEL);
    } else if (event.code === 'KeyQ') {
      if (!event.repeat) press(ACTION_SELL);
    } else if (event.code === 'Digit1') {
      if (!event.repeat) press(ACTION_BUY_TANK);
    } else if (event.code === 'Digit2') {
      if (!event.repeat) press(ACTION_BUY_SCANNER);
    } else if (event.code === 'Digit3') {
      if (!event.repeat) press(ACTION_BUY_ENGINE);
    } else if (event.code === 'KeyM') {
      if (!event.repeat) press(ACTION_MUTE);
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (event.code === 'KeyE') scanHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    scanHeld = false;
  });

  // Click the map to fly there; click again (or take the stick) to change your mind.
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    navPoint = {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
      stopAt: 0,
    };
    press(ACTION_CONFIRM);
  });

  return {
    /** Thrust vector from the held keys, each component -1, 0 or 1. */
    thrust() {
      let tx = 0;
      let ty = 0;
      for (const code of held) {
        const [x, y] = THRUST_KEYS[code];
        tx += x;
        ty += y;
      }
      return { tx: Math.max(-1, Math.min(1, tx)), ty: Math.max(-1, Math.min(1, ty)) };
    },
    /** The nav point a click set, or null. */
    navTarget() {
      return navPoint;
    },
    clearNav() {
      navPoint = null;
    },
    scanHeld() {
      return scanHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
