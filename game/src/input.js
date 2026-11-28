// Keyboard and pointer input for a runner: held keys give the turkey's move (1 jump, -1 slide,
// 0 run, 2 dash), one-shot presses (start, restart, pause) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never counted twice. The dash is a
// single tap of KeyD or KeyE, or a quick second tap-and-release of Shift after a slide.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const JUMP = new Set(['Space', 'KeyW', 'ArrowUp']);
const SLIDE = new Set(['ShiftLeft', 'ShiftRight', 'KeyS', 'ArrowDown']);
const DASH = new Set(['KeyD', 'KeyE']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  const pressed = new Set();
  let actions = 0;
  let pointerJump = false;
  // Dash requests are one-shot flags: a KeyD tap, or a quick second Shift release after a slide.
  let dashRequested = false;
  let lastShiftRelease = 0;

  window.addEventListener('keydown', (event) => {
    if (JUMP.has(event.code) || SLIDE.has(event.code) || DASH.has(event.code)) event.preventDefault();
    if (CONFIRM.has(event.code) && !event.repeat) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code) && !event.repeat) actions |= ACTION_PAUSE;
    if (DASH.has(event.code) && !event.repeat) dashRequested = true;
    pressed.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    pressed.delete(event.code);
    if (SLIDE.has(event.code) && !event.repeat) {
      const now = performance.now();
      if (now - lastShiftRelease < 280) dashRequested = true;
      lastShiftRelease = now;
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => pressed.clear());
  target.addEventListener('pointerdown', () => {
    pointerJump = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The turkey's move this frame: 1 jump (or click), -1 slide, 2 dash, else 0 run. */
    direction() {
      if (dashRequested) {
        dashRequested = false;
        return 2;
      }
      if (pointerJump) {
        pointerJump = false;
        return 1;
      }
      if ([...pressed].some((code) => JUMP.has(code))) return 1;
      if ([...pressed].some((code) => SLIDE.has(code))) return -1;
      return 0;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
