// Senja GP — input.js
// One job: turn raw keyboard and mouse events into a clean, named
// control state the game loop can read every frame.

export const KEYS = {
  up: ["ArrowUp", "KeyW"],
  down: ["ArrowDown", "KeyS"],
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
  drift: ["Space"],
  nitro: ["ShiftLeft", "ShiftRight", "KeyN"],
  pause: ["KeyP"],
  restart: ["KeyR"],
  mute: ["KeyM"],
  confirm: ["Enter"],
  back: ["Escape"],
  carPrev: ["KeyQ"],
  carNext: ["KeyE"],
  trackPrev: ["Digit1"],
  trackNext: ["Digit2"],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let mouse = { x: 0, y: 0, clicked: false };
  let anyKey = false;

  function codeOf(event) {
    return event.code;
  }

  function onKeyDown(event) {
    const code = codeOf(event);
    if (
      code === "ArrowUp" ||
      code === "ArrowDown" ||
      code === "ArrowLeft" ||
      code === "ArrowRight" ||
      code === "Space"
    ) {
      event.preventDefault();
    }
    if (!held.has(code)) pressed.add(code);
    held.add(code);
    anyKey = true;
  }

  function onKeyUp(event) {
    held.delete(codeOf(event));
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    mouse.clicked = true;
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("mousemove", onMouseMove);
  canvas.addEventListener("mousedown", onMouseDown);

  function isDown(action) {
    return KEYS[action].some((code) => held.has(code));
  }

  function wasPressed(action) {
    return KEYS[action].some((code) => pressed.has(code));
  }

  function axis() {
    let steer = 0;
    if (isDown("left")) steer -= 1;
    if (isDown("right")) steer += 1;
    let throttle = 0;
    if (isDown("up")) throttle += 1;
    if (isDown("down")) throttle -= 1;
    return { steer, throttle };
  }

  function endFrame() {
    pressed.clear();
    mouse.clicked = false;
  }

  function destroy() {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    canvas.removeEventListener("mousemove", onMouseMove);
    canvas.removeEventListener("mousedown", onMouseDown);
  }

  return {
    isDown,
    wasPressed,
    axis,
    endFrame,
    destroy,
    get mouse() {
      return mouse;
    },
    get anyKey() {
      return anyKey;
    },
  };
}
