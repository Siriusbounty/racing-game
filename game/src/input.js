// Keyboard + mouse input. Arrow keys / WASD drive, Space is the handbrake,
// Enter starts, P pauses, R restarts, M mutes. Clicks land on title-screen
// buttons (the game is keyboard AND mouse, per the bounty).

export function makeInput() {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered, consumed by the game each frame
  const mouse = { x: 0, y: 0, clicked: false, down: false };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'brake',
    Enter: 'enter',
    KeyP: 'pause',
    KeyR: 'restart',
    KeyM: 'mute',
  };

  function onKeyDown(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'brake'].includes(action)) e.preventDefault();
    if (!keys.has(action)) pressed.add(action);
    keys.add(action);
  }
  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) keys.delete(action);
  }
  function onMouseMove(e) {
    const rect = e.target.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (1280 / rect.width);
    mouse.y = (e.clientY - rect.top) * (800 / rect.height);
  }
  function onMouseDown(e) {
    mouse.down = true;
    mouse.clicked = true;
    onMouseMove(e);
  }
  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    keys, pressed, mouse,
    // Driving input for the player car this frame.
    drive() {
      return {
        throttle: keys.has('up') ? 1 : 0,
        brake: keys.has('down') ? 1 : 0,
        steer: (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0),
        handbrake: keys.has('brake'),
      };
    },
    consume(action) {
      if (pressed.has(action)) {
        pressed.delete(action);
        return true;
      }
      return false;
    },
    consumeClick() {
      if (mouse.clicked) {
        mouse.clicked = false;
        return { x: mouse.x, y: mouse.y };
      }
      return null;
    },
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
