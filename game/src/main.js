// Button & Brush — boot and the one loop. Phases: aim (broom and turn),
// charge (weight), slide (sweep while it runs), aiAim (FROST reads the
// house), endScore, matchOver. Fixed-step physics so a stone stops where
// the ice says it should, at any frame rate.
//
// ?shot=cover|aim|sweep|score stages a frozen scene for screenshots.

import { MATCH, SHEET, TEAMS, otherTeam, speedForPower, weightLabel } from './config.js';
import { anyMoving, outOfPlay, stepStones } from './physics.js';
import {
  createMatch, finishEnd, makeStone, nextTurn, startEnd, suggestCall,
} from './state.js';
import { aiShouldSweep, chooseAiShot } from './ai.js';
import { createSoundBank } from './audio.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const STEP = 1 / 120;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createMatch();
const renderer = createRenderer(canvas);
const sound = createSoundBank();
let input = null;

function announce(text) {
  if (status) status.textContent = text;
}

function deliver(team, angle, speed, spin) {
  const stone = makeStone(team, SHEET.hackX, 0);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.angle = spin > 0 ? 0.5 : -0.5;
  stone.number = state.thrown[team] + 1;
  state.stones.push(stone);
  state.thrown[team] += 1;
  state.movingId = stone.id;
  state.phase = 'slide';
  state.power = 0;
  state.sweeping = false;
  state.shotClock = 0;
  sound.release();
  announce(`${TEAMS[team].name} deliver stone ${stone.number}.`);
}

function beginTurn(team) {
  state.turn = team;
  state.call = suggestCall(state, team);
  state.power = 0;
  state.aimAngle = 0;
  state.aimTarget = { x: SHEET.houseX, y: 0 };
  if (TEAMS[team].human) {
    state.phase = 'aim';
    state.message = 'Your stone. Aim with the mouse, hold to charge, release to throw.';
  } else {
    state.phase = 'aiAim';
    state.aiTimer = 1.15;
    state.aiPlan = chooseAiShot(state);
    state.aimAngle = state.aiPlan.angle;
    state.spin = state.aiPlan.spin;
    state.aimTarget = state.aiPlan.target;
    state.call = state.aiPlan.call;
    state.message = 'FROST are reading the house. Watch their line — your reply matters.';
  }
}

function settleThrow() {
  const thrown = state.stones.find((s) => s.id === state.movingId);
  // Hog-line rule: a stone that stops short and touched nothing is removed.
  if (thrown && thrown.live && thrown.x + SHEET.stoneRadius < SHEET.hogX) {
    thrown.live = false;
    state.banner = 'Hogged — short of the hog line, stone removed.';
    state.bannerTimer = 1.6;
  }
  state.movingId = null;
  state.sweeping = false;
  sound.stopSlide();
  const next = nextTurn(state, state.turn);
  if (next === null) {
    const outcome = finishEnd(state);
    sound.score(state.lastEndSummary.startsWith('EMBER'));
    announce(state.lastEndSummary);
    if (outcome === 'matchOver') {
      state.message = 'Match complete. Press R for a rematch.';
    }
  } else {
    beginTurn(next);
  }
}

function updateSlide(dt) {
  state.shotClock += dt;
  const moving = state.stones.find((s) => s.id === state.movingId);
  const aiSweep = moving ? aiShouldSweep(state, moving) : false;
  state.sweeping = moving && moving.team === 'ember'
    ? Boolean(input?.sweeping)
    : aiSweep;
  const sweptId = state.sweeping && moving ? moving.id : null;

  const hit = stepStones(state.stones, dt, sweptId);
  if (hit > 0.05) {
    sound.clack(hit);
    spawnSpray(moving, hit);
  }
  for (const stone of state.stones) {
    if (stone.live && outOfPlay(stone)) stone.live = false;
  }

  if (moving && state.sweeping) {
    state.sweepHeat = Math.min(1, state.sweepHeat + dt * 2.2);
    const lastMark = state.brushTrail[state.brushTrail.length - 1];
    if (!lastMark || Math.hypot(moving.x - lastMark.x, moving.y - lastMark.y) > 0.3) {
      state.brushTrail.push({
        x: moving.x + moving.vx * 0.06,
        y: moving.y + moving.vy * 0.06,
        life: 1,
        side: Math.sin(state.time * 22) > 0 ? 1 : -1,
      });
    }
    if (Math.random() < 0.7) spawnSpray(moving, 0.25);
    sound.sweep(state.sweepHeat);
  } else {
    state.sweepHeat = Math.max(0, state.sweepHeat - dt * 2);
    sound.sweep(0);
  }
  const fastest = Math.max(0, ...state.stones.filter((s) => s.live).map((s) => Math.hypot(s.vx, s.vy)));
  sound.slide(fastest);

  if (!anyMoving(state.stones) && state.shotClock > 0.4) settleThrow();
}

function spawnSpray(stone, strength) {
  if (!stone) return;
  for (let i = 0; i < 4; i += 1) {
    state.spray.push({
      x: stone.x + (Math.random() - 0.5) * 0.3,
      y: stone.y + (Math.random() - 0.5) * 0.3,
      vx: (Math.random() - 0.5) * 0.8,
      vy: (Math.random() - 0.5) * 0.8,
      r: 1 + Math.random() * 2,
      life: 0.5 + Math.random() * 0.5,
    });
  }
  if (state.spray.length > 220) state.spray.splice(0, state.spray.length - 220);
  void strength;
}

function update(dt) {
  state.time += dt;
  if (state.bannerTimer > 0) state.bannerTimer -= dt;
  for (const mark of state.brushTrail) mark.life -= dt * 0.045;
  state.brushTrail = state.brushTrail.filter((m) => m.life > 0);
  for (const p of state.spray) {
    p.life -= dt * 1.6;
    p.x += (p.vx ?? 0) * dt;
    p.y += (p.vy ?? 0) * dt;
  }
  state.spray = state.spray.filter((p) => p.life > 0);
  if (state.paused) return;

  const edges = input.consumeEdges();
  if (edges.restart) {
    Object.assign(state, createMatch());
    startEnd(state);
    beginTurn(state.turn);
    return;
  }
  if (edges.pause) state.paused = !state.paused;
  if (edges.mute) {
    state.muted = !state.muted;
    sound.setMuted(state.muted);
  }
  if (input.anyGesture) sound.unlock();

  if (state.phase === 'aim' || state.phase === 'charge') {
    if (edges.spinFlip) state.spin = edges.spinFlip;
    const nudge = input.pollAimNudge();
    if (nudge) state.aimAngle += nudge * dt * 0.02;
    if (input.aimWorld && !nudge) {
      const target = input.aimWorld;
      state.aimTarget = {
        x: Math.max(SHEET.hogX - 3, Math.min(SHEET.length - 0.4, target.x)),
        y: Math.max(-SHEET.width / 2, Math.min(SHEET.width / 2, target.y)),
      };
      state.aimAngle = Math.atan2(state.aimTarget.y, state.aimTarget.x - SHEET.hackX);
    }
    if (state.phase === 'aim' && input.charging) {
      state.phase = 'charge';
      state.power = 0;
      state.chargeDir = 1;
    }
    if (state.phase === 'charge') {
      state.power += state.chargeDir * dt * 0.62;
      if (state.power >= 1) {
        state.power = 1;
        state.chargeDir = -1;
      }
      if (state.power <= 0 && state.chargeDir < 0) {
        state.power = 0;
        state.chargeDir = 1;
      }
      state.message = `Weight: ${weightLabel(state.power)} — release to throw, then hold to sweep.`;
      if (edges.released) {
        deliver('ember', state.aimAngle, speedForPower(state.power), state.spin);
      }
    }
  } else if (state.phase === 'aiAim') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0 && state.aiPlan) {
      deliver('frost', state.aiPlan.angle, state.aiPlan.speed, state.aiPlan.spin);
    }
  } else if (state.phase === 'slide') {
    updateSlide(dt);
  } else if (state.phase === 'endScore') {
    if (state.bannerTimer <= 0) {
      state.end += 1;
      state.countingIds = [];
      startEnd(state);
      beginTurn(state.turn);
      state.banner = `End ${state.end} — ${TEAMS[state.hammer].name} hold the hammer.`;
      state.bannerTimer = 1.8;
    }
  }
}

function runShot(name) {
  stageShot(name, state);
  let painted = 0;
  const paint = () => {
    renderer.draw(state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
}

function runGame() {
  input = createInput(canvas);
  startEnd(state);
  beginTurn(state.turn);
  state.banner = `End 1 — ${TEAMS[otherTeam(state.hammer)].name} throw first, ${TEAMS[state.hammer].name} hold the hammer.`;
  state.bannerTimer = 2.4;
  let accumulator = 0;
  let last = performance.now();
  const frame = (now) => {
    accumulator += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (accumulator >= STEP) {
      update(STEP);
      accumulator -= STEP;
    }
    renderer.draw(state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

void MATCH;
