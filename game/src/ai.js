// The FROST skip: reads the house the way a curler does and calls a shot —
// draw, guard or take-out — then delivers it with human-sized error. It aims
// by simulating the same physics the player throws under, so its misses are
// honest misses, not scripted ones.

import { SHEET, otherTeam } from './config.js';
import { distanceToButton, inHouse, simulateShot, speedToStopAt } from './physics.js';
import { isLastStone, shotStone, stonesLeft } from './state.js';

function gaussian(random) {
  // Box-Muller, one value.
  const u = Math.max(1e-9, random());
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Aim a delivery so the stone finishes near (targetX, targetY) at `speed`:
 * try both turns, keep the one whose simulated curl lands closer, then
 * correct the release angle by the remaining sideways error.
 */
function aimAt(targetX, targetY, speed) {
  let best = null;
  for (const spin of [1, -1]) {
    let angle = Math.atan2(targetY, targetX - SHEET.hackX);
    for (let i = 0; i < 3; i += 1) {
      const sim = simulateShot(angle, speed, spin);
      angle += Math.atan2(targetY - sim.stopY, targetX - SHEET.hackX);
    }
    const sim = simulateShot(angle, speed, spin);
    const error = Math.hypot(sim.stopX - targetX, sim.stopY - targetY);
    if (!best || error < best.error) best = { angle, spin, error };
  }
  return best;
}

/**
 * Choose FROST's shot. Returns {kind, angle, speed, spin, target, call} —
 * the call is shown on screen so the player can read the intention and plan
 * the reply, which is where the hammer's last-stone advantage bites.
 */
export function chooseAiShot(state, random = Math.random) {
  const team = 'frost';
  const foe = otherTeam(team);
  const shot = shotStone(state);
  const myInHouse = state.stones.filter((s) => s.live && s.team === team && inHouse(s));
  const foeInHouse = state.stones.filter((s) => s.live && s.team === foe && inHouse(s));
  const last = isLastStone(state, team);
  const ahead = state.totals[team] > state.totals[foe];

  let plan;
  if (shot && shot.team === foe && (foeInHouse.length >= 2 || last || random() < 0.75)) {
    // Take-out: hit weight, aimed at the shot stone, nose-on.
    const speed = 7.9 + random() * 0.7;
    const aim = aimAt(shot.x, shot.y, speed);
    plan = {
      kind: 'takeout',
      angle: aim.angle,
      spin: aim.spin,
      speed,
      target: { x: shot.x, y: shot.y },
      call: foeInHouse.length >= 2 ? 'FROST call: double take-out' : 'FROST call: take-out',
    };
  } else if (shot && shot.team === team && myInHouse.length >= 1 && stonesLeft(state, foe) > 0 && random() < 0.7) {
    // Guard the shot stone: stop short of the house, on its line.
    const guardX = SHEET.houseX - 2.6 - random() * 0.5;
    const guardY = Math.max(-1.1, Math.min(1.1, shot.y));
    const speed = speedToStopAt(guardX);
    const aim = aimAt(guardX, guardY, speed);
    plan = {
      kind: 'guard',
      angle: aim.angle,
      spin: aim.spin,
      speed,
      target: { x: guardX, y: guardY },
      call: 'FROST call: guard the shot stone',
    };
  } else {
    // Draw: to the button, or tucked behind a guard / to the open side.
    const side = shot && shot.team === foe ? -Math.sign(shot.y || 1) : random() < 0.5 ? -1 : 1;
    const targetY = ahead && last ? side * 0.55 : side * (0.15 + random() * 0.4);
    const targetX = SHEET.houseX + (random() - 0.35) * 0.5;
    const speed = speedToStopAt(targetX);
    const aim = aimAt(targetX, targetY, speed);
    plan = {
      kind: 'draw',
      angle: aim.angle,
      spin: aim.spin,
      speed,
      target: { x: targetX, y: targetY },
      call: last ? 'FROST call: hammer draw' : 'FROST call: draw to the button',
    };
  }

  // Delivery error: a club curler, not a machine. Take-outs are steadier
  // than draws, which is why the draw is the brave shot.
  const angleSigma = plan.kind === 'takeout' ? 0.0022 : 0.0034;
  const speedSigma = plan.kind === 'takeout' ? 0.09 : 0.075;
  plan.angle += gaussian(random) * angleSigma;
  plan.speed += gaussian(random) * speedSigma;
  return plan;
}

/**
 * Should FROST sweep its own sliding stone? Sweep when the stone looks light
 * for its call — short of the house on a draw, or drifting off line late.
 */
export function aiShouldSweep(state, stone) {
  if (!state.aiPlan || stone.team !== 'frost') return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (stone.x > SHEET.houseX - 1) return false;
  if (state.aiPlan.kind === 'draw' || state.aiPlan.kind === 'guard') {
    const remaining = state.aiPlan.target.x - stone.x;
    const needed = Math.sqrt(2 * 0.85 * Math.max(0, remaining));
    return speed < needed * 1.02;
  }
  return false;
}

export { distanceToButton };
