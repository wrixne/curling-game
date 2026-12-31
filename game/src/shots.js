// Screenshot scenes behind ?shot=cover|aim|sweep|score. Each stages a real
// match position — stones placed where the physics would leave them, a brush
// trail laid along a swept line — and freezes it for the camera, so the
// frame is the game's own render of a genuine curling moment.

import { SHEET } from './config.js';
import { makeStone, suggestCall } from './state.js';

function place(state, team, x, y, angle = 0.6) {
  const stone = makeStone(team, x, y);
  stone.angle = angle;
  stone.number = state.stones.filter((s) => s.team === team).length + 1;
  state.stones.push(stone);
  return stone;
}

function layBrushTrail(state, fromX, toX, centreY, bend = 0) {
  for (let x = fromX; x <= toX; x += 0.32) {
    const t = (x - fromX) / Math.max(0.1, toX - fromX);
    state.brushTrail.push({
      x,
      y: centreY + bend * t * t,
      life: 0.35 + 0.65 * t,
      side: Math.round(x * 3) % 2 === 0 ? 1 : -1,
    });
  }
}

function baseMatch(state, end, emberTotal, frostTotal, hammer) {
  state.end = end;
  state.maxEnds = 4;
  state.hammer = hammer;
  state.totals = { ember: emberTotal, frost: frostTotal };
  state.endScores = {
    ember: [2, 0, 1].slice(0, end - 1),
    frost: [0, 2, 0].slice(0, end - 1),
  };
  state.time = 12.4;
}

/** Cover: late end, house full of both colours, a swept draw curling in. */
function stageCover(state) {
  baseMatch(state, 4, 3, 2, 'ember');
  place(state, 'frost', SHEET.houseX - 0.25, 0.42, 1.1);
  place(state, 'ember', SHEET.houseX + 0.55, -0.5, 2.2);
  place(state, 'frost', SHEET.houseX + 1.05, 0.75, 0.2);
  place(state, 'ember', SHEET.houseX - 1.35, -0.95, 2.9);
  place(state, 'frost', SHEET.houseX - 2.75, 0.18, 1.7); // guard
  place(state, 'ember', SHEET.houseX + 0.1, 1.25, 0.9);
  const sliding = place(state, 'ember', SHEET.houseX - 4.7, -0.85, 0.4);
  sliding.vx = 2.1;
  sliding.vy = 0.24;
  sliding.spin = 1;
  state.thrown = { ember: 4, frost: 4 };
  state.turn = 'ember';
  state.phase = 'slide';
  state.movingId = sliding.id;
  state.sweeping = true;
  layBrushTrail(state, 9.5, sliding.x - 0.2, -1.15, 0.42);
  state.call = 'Hammer draw — sweep it home';
  state.message = 'Last stone of the end. Sweeping holds the line and carries it to the button.';
}

/** Aim: broom set, dotted curl line, guard to swing around. */
function stageAim(state) {
  baseMatch(state, 2, 2, 0, 'frost');
  place(state, 'frost', SHEET.houseX + 0.3, -0.35, 1.4);
  place(state, 'ember', SHEET.houseX - 0.85, 0.8, 2.6);
  place(state, 'frost', SHEET.houseX - 2.9, -0.1, 0.8); // centre guard
  state.thrown = { ember: 2, frost: 3 };
  state.turn = 'ember';
  state.phase = 'charge';
  state.power = 0.34;
  state.spin = 1;
  state.aimAngle = -0.028;
  state.aimTarget = { x: SHEET.houseX - 0.4, y: -1.15 };
  layBrushTrail(state, 12, 17.4, 0.55, -0.2);
  state.call = suggestCall(state, 'ember');
  state.message = 'Charging a draw. Release in the DRAW band and sweep to hold the curl.';
}

/** Sweep: mid-sheet, brushes down, trail behind, house waiting. */
function stageSweep(state) {
  baseMatch(state, 3, 3, 2, 'ember');
  place(state, 'ember', SHEET.houseX - 0.4, 0.3, 0.5);
  place(state, 'frost', SHEET.houseX + 0.7, -0.65, 2.0);
  place(state, 'frost', SHEET.houseX - 3.1, 0.55, 1.2);
  const sliding = place(state, 'frost', 13.6, 0.62, 1.9);
  sliding.vx = 3.4;
  sliding.vy = -0.18;
  sliding.spin = -1;
  state.thrown = { ember: 3, frost: 3 };
  state.turn = 'frost';
  state.phase = 'slide';
  state.movingId = sliding.id;
  state.sweeping = true;
  layBrushTrail(state, 5.5, sliding.x - 0.2, 1.05, -0.4);
  state.call = 'FROST call: draw around the guard';
  state.message = 'Brushes down — sweeping straightens the stone and adds length.';
}

/** Score: end complete, counting stones ringed in gold. */
function stageScore(state) {
  baseMatch(state, 3, 3, 2, 'frost');
  const a = place(state, 'ember', SHEET.houseX - 0.18, 0.22, 0.7);
  const b = place(state, 'ember', SHEET.houseX + 0.62, -0.42, 2.4);
  place(state, 'frost', SHEET.houseX + 1.15, 0.55, 1.0);
  place(state, 'frost', SHEET.houseX - 1.5, -0.8, 2.8);
  place(state, 'ember', SHEET.houseX - 2.7, 0.3, 1.5);
  state.thrown = { ember: 4, frost: 4 };
  state.turn = 'ember';
  state.phase = 'endScore';
  state.countingIds = [a.id, b.id];
  state.lastEndSummary = 'EMBER score 2 in end 3.';
  state.bannerTimer = 3;
  layBrushTrail(state, 11, 19.6, -0.5, 0.35);
  state.call = 'Two counting — hammer passes to FROST';
  state.message = 'Closest stone counts, and every stone inside theirs. Gold rings mark the counters.';
}

export function stageShot(name, state) {
  state.stones = [];
  state.brushTrail = [];
  state.spray = [];
  state.countingIds = [];
  if (name === 'aim') stageAim(state);
  else if (name === 'sweep') stageSweep(state);
  else if (name === 'score') stageScore(state);
  else stageCover(state);
  return state;
}
