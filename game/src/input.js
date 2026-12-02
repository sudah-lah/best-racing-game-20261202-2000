// input.js — keyboard + mouse, in one place. The game reads a plain
// object each frame ({ up, down, left, right, drift, nitro, ... }) so the
// player, the menus and the scripted screenshot runs all speak the same
// language. `pressed` is edge-triggered and cleared by the loop each frame.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
  ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro',
  Enter: 'confirm', NumpadEnter: 'confirm',
  KeyP: 'pause', Escape: 'pause',
  KeyR: 'restart', KeyM: 'mute',
};

export class Input {
  constructor(canvas) {
    this.held = {};
    this.pressed = {};
    this.mouse = { x: 0, y: 0, clicked: false };
    this.canvas = canvas;
    this._down = (e) => {
      const name = KEYMAP[e.code];
      if (name) {
        if (!this.held[name]) this.pressed[name] = true;
        this.held[name] = true;
        if (name === 'drift' || name === 'up' || name === 'down') e.preventDefault();
      }
    };
    this._up = (e) => {
      const name = KEYMAP[e.code];
      if (name) this.held[name] = false;
    };
    this._move = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    };
    this._click = (e) => { this._move(e); this.mouse.clicked = true; };
    window.addEventListener('keydown', this._down);
    window.addEventListener('keyup', this._up);
    canvas.addEventListener('mousemove', this._move);
    canvas.addEventListener('click', this._click);
  }

  // The driving input for this frame, normalised to -1..1 steering.
  driving() {
    return {
      throttle: this.held.up ? 1 : 0,
      brake: this.held.down ? 1 : 0,
      steer: (this.held.left ? -1 : 0) + (this.held.right ? 1 : 0),
      drift: !!this.held.drift,
      nitro: !!this.held.nitro,
    };
  }

  endFrame() {
    this.pressed = {};
    this.mouse.clicked = false;
  }
}
