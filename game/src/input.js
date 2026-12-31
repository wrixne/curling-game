// Keyboard and mouse, translated into intentions the game loop reads:
// aim at the broom, charge and release the delivery, sweep while it slides.

import { VIEW } from './config.js';
import { toWorld } from './render.js';

export function createInput(canvas) {
  const input = {
    aimWorld: null, // last mouse position in sheet metres
    charging: false, // mouse or Space held during aim
    released: false, // edge: throw now
    sweeping: false, // held during the slide
    spinFlip: 0, // -1 / +1 edge from Q/E
    aimNudge: 0, // arrow-key aim adjustment, radians per second
    restart: false,
    pause: false,
    mute: false,
    anyGesture: false,
  };
  const keys = new Set();

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  canvas.addEventListener('pointermove', (event) => {
    const p = canvasPoint(event);
    input.aimWorld = toWorld(p.x, p.y);
  });
  canvas.addEventListener('pointerdown', (event) => {
    input.anyGesture = true;
    const p = canvasPoint(event);
    input.aimWorld = toWorld(p.x, p.y);
    input.charging = true;
    input.sweeping = true;
    canvas.setPointerCapture?.(event.pointerId);
  });
  const releasePointer = () => {
    if (input.charging) input.released = true;
    input.charging = false;
    input.sweeping = keys.has(' ');
  };
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
    if (event.repeat) return;
    input.anyGesture = true;
    keys.add(key);
    if (key === ' ') {
      input.charging = true;
      input.sweeping = true;
    }
    if (key === 'q') input.spinFlip = -1;
    if (key === 'e') input.spinFlip = 1;
    if (key === 'r') input.restart = true;
    if (key === 'p') input.pause = true;
    if (key === 'm') input.mute = true;
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    keys.delete(key);
    if (key === ' ') {
      if (input.charging) input.released = true;
      input.charging = false;
      input.sweeping = false;
    }
  });

  input.pollAimNudge = () => {
    let nudge = 0;
    if (keys.has('arrowup') || keys.has('a')) nudge -= 1;
    if (keys.has('arrowdown') || keys.has('d')) nudge += 1;
    return nudge;
  };
  input.consumeEdges = () => {
    const edges = {
      released: input.released,
      spinFlip: input.spinFlip,
      restart: input.restart,
      pause: input.pause,
      mute: input.mute,
    };
    input.released = false;
    input.spinFlip = 0;
    input.restart = false;
    input.pause = false;
    input.mute = false;
    return edges;
  };
  return input;
}
