// Stone physics: sliding friction, the curl that bends a stone late in its
// run, sweeping that straightens and lengthens it, and granite collisions.
// Pure functions over plain stone objects, so the AI can simulate a shot with
// exactly the same rules the player throws under.

import { PHYSICS, SHEET } from './config.js';

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function isMoving(stone) {
  return stoneSpeed(stone) > PHYSICS.stopSpeed;
}

/**
 * Lateral (curl) acceleration. A rotating stone curls toward its rotation,
 * gently at delivery pace and hard as it slows — the late bend that lets a
 * draw swing around a guard. Sweeping suppresses most of it.
 */
export function curlAcceleration(stone, swept) {
  const speed = stoneSpeed(stone);
  if (speed <= PHYSICS.stopSpeed) return 0;
  const scale = swept ? PHYSICS.sweptCurlScale : 1;
  const bite = PHYSICS.curlStrength / (1 + speed * 0.85);
  return stone.spin * bite * scale;
}

/** Advance one stone by dt seconds. `swept` is true while the brush is on it. */
export function stepStone(stone, dt, swept) {
  const speed = stoneSpeed(stone);
  if (speed <= PHYSICS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    return;
  }
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  // Curl acts across the direction of travel.
  const curl = curlAcceleration(stone, swept);
  stone.vx += -uy * curl * dt;
  stone.vy += ux * curl * dt;
  // Friction acts against travel; swept ice lets the stone run.
  const friction = PHYSICS.friction * (swept ? PHYSICS.sweptFrictionScale : 1);
  const nextSpeed = Math.max(0, stoneSpeed(stone) - friction * dt);
  const now = stoneSpeed(stone);
  if (now > 0) {
    stone.vx = (stone.vx / now) * nextSpeed;
    stone.vy = (stone.vy / now) * nextSpeed;
  }
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.angle += stone.spin * dt * (0.6 + speed * 0.22);
}

/**
 * Resolve one pair of stones. Equal masses exchange the velocity component
 * along the line of centres (scaled by restitution), so a nose hit drives
 * straight through and a thin clip rolls the shooter sideways — take-outs
 * and tick shots both fall out of this. Returns impact strength 0..1.
 */
export function collidePair(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = SHEET.stoneRadius * 2;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq === 0) return 0;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  // Separate the overlap so stones never sit inside each other.
  const push = (minDist - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return 0;
  const impulse = ((1 + PHYSICS.restitution) / 2) * closing;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  // A glancing hit hands some rotation to the struck stone.
  const tangent = (a.vx - b.vx) * -ny + (a.vy - b.vy) * nx;
  b.spin += Math.max(-1, Math.min(1, tangent * 0.35));
  b.spin = Math.max(-1.4, Math.min(1.4, b.spin));
  return Math.min(1, closing / 5);
}

/** Step every stone, resolving collisions in a few passes for tight packs. */
export function stepStones(stones, dt, sweptId) {
  let hardestHit = 0;
  for (const stone of stones) {
    if (stone.live) stepStone(stone, dt, stone.id === sweptId);
  }
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = 0; i < stones.length; i += 1) {
      if (!stones[i].live) continue;
      for (let j = i + 1; j < stones.length; j += 1) {
        if (!stones[j].live) continue;
        hardestHit = Math.max(hardestHit, collidePair(stones[i], stones[j]));
      }
    }
  }
  return hardestHit;
}

export function anyMoving(stones) {
  return stones.some((stone) => stone.live && isMoving(stone));
}

/** True once a stone has left play: over a side line or through the back. */
export function outOfPlay(stone) {
  const r = SHEET.stoneRadius;
  return (
    Math.abs(stone.y) > SHEET.width / 2 + r ||
    stone.x - r > SHEET.backX ||
    stone.x < -r
  );
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.houseX, stone.y - SHEET.houseY);
}

export function inHouse(stone) {
  return distanceToButton(stone) <= SHEET.ringRadii[0] + SHEET.stoneRadius;
}

/**
 * Simulate a delivery on empty ice and report where it stops and how far it
 * curls. The AI aims with this; the player's dotted line previews with it.
 */
export function simulateShot(angle, speed, spin, swept = false) {
  const stone = {
    id: -1,
    x: SHEET.hackX,
    y: 0,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    spin,
    angle: 0,
    live: true,
  };
  const path = [{ x: stone.x, y: stone.y }];
  const dt = 1 / 120;
  for (let t = 0; t < 20 && isMoving(stone); t += dt) {
    stepStone(stone, dt, swept);
    if (path.length === 0 || Math.hypot(stone.x - path[path.length - 1].x, stone.y - path[path.length - 1].y) > 0.45) {
      path.push({ x: stone.x, y: stone.y });
    }
  }
  path.push({ x: stone.x, y: stone.y });
  return { stopX: stone.x, stopY: stone.y, path };
}

/** Speed that stops a stone at targetX on empty, unswept ice (binary search). */
export function speedToStopAt(targetX, spin = 1) {
  let lo = PHYSICS.minThrowSpeed;
  let hi = PHYSICS.maxThrowSpeed;
  for (let i = 0; i < 22; i += 1) {
    const mid = (lo + hi) / 2;
    if (simulateShot(0, mid, spin).stopX < targetX) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
