// Match state and the rules around it: ends, hammer, turn order, scoring.
// The renderer only reads this; main.js drives it through the phases
// aim -> charge -> slide -> (next throw | endScore) -> matchOver.

import { MATCH, SHEET, TEAMS, otherTeam } from './config.js';
import { distanceToButton, inHouse } from './physics.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 1,
    angle: Math.random() * Math.PI * 2,
    live: true,
    number: 0,
  };
}

export function createMatch() {
  return {
    phase: 'aim', // aim | charge | slide | aiAim | endScore | matchOver
    end: 1,
    maxEnds: MATCH.ends,
    hammer: MATCH.firstHammer,
    turn: otherTeam(MATCH.firstHammer), // hammer throws last, so it waits
    stones: [],
    thrown: { ember: 0, frost: 0 },
    endScores: { ember: [], frost: [] },
    totals: { ember: 0, frost: 0 },
    aimAngle: 0,
    aimTarget: { x: SHEET.houseX, y: 0 }, // the skip's broom
    spin: 1, // +1 curls one way, -1 the other (in-turn / out-turn)
    power: 0,
    chargeDir: 1,
    movingId: null,
    sweeping: false,
    sweepHeat: 0,
    brushTrail: [], // {x, y, life, side} fading streaks where the brush worked
    spray: [], // ice crystals kicked up by sweeping and collisions
    aiTimer: 0,
    aiPlan: null,
    banner: '',
    bannerSub: '',
    bannerTimer: 0,
    message: 'Your stone. Aim with the mouse, hold to charge, release to throw.',
    call: 'Draw to the button',
    lastEndSummary: '',
    winner: null,
    paused: false,
    muted: false,
    time: 0,
    shotClock: 0,
  };
}

export function stonesLeft(state, team) {
  return MATCH.stonesPerEnd - state.thrown[team];
}

export function isLastStone(state, team) {
  return stonesLeft(state, team) === 1 && stonesLeft(state, otherTeam(team)) === 0;
}

/** The stone currently counting as shot (closest to the button), or null. */
export function shotStone(state) {
  let best = null;
  for (const stone of state.stones) {
    if (!stone.live || !inHouse(stone)) continue;
    if (!best || distanceToButton(stone) < distanceToButton(best)) best = stone;
  }
  return best;
}

/**
 * Score a finished end: the team with the closest stone counts every one of
 * its stones that sits closer than the opponent's best. A blank end (nobody
 * in the house) scores nothing and the hammer stays where it is.
 */
export function scoreEnd(state) {
  const inPlay = state.stones.filter((s) => s.live && inHouse(s));
  if (inPlay.length === 0) return { team: null, points: 0, counting: [] };
  const sorted = [...inPlay].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const team = sorted[0].team;
  const counting = [];
  for (const stone of sorted) {
    if (stone.team !== team) break;
    counting.push(stone.id);
  }
  return { team, points: counting.length, counting };
}

/** A plain-English call for the thrower, from the state of the house. */
export function suggestCall(state, team) {
  const shot = shotStone(state);
  const mine = state.stones.filter((s) => s.live && s.team === team && inHouse(s)).length;
  const theirs = state.stones.filter((s) => s.live && s.team !== team && inHouse(s)).length;
  const last = isLastStone(state, team);
  if (!shot) return last ? 'Open house — draw for the point' : 'Draw to the button';
  if (shot.team === team) {
    if (mine >= 2) return 'Sitting two — guard the house';
    return last ? 'Shot stone is yours — cover it' : 'Guard your shot stone';
  }
  if (theirs >= 2) return 'They sit two — the take-out is on';
  return last ? 'Hammer stone — remove theirs and stay' : 'Take out their shot stone';
}

/** Begin a fresh end: clear the sheet, hammer throws last. */
export function startEnd(state) {
  state.stones = [];
  state.thrown = { ember: 0, frost: 0 };
  state.brushTrail = [];
  state.spray = [];
  state.movingId = null;
  state.sweeping = false;
  state.turn = otherTeam(state.hammer);
  state.phase = TEAMS[state.turn].human ? 'aim' : 'aiAim';
  state.aiTimer = 1.2;
  state.aiPlan = null;
  state.call = suggestCall(state, state.turn);
  state.message = TEAMS[state.turn].human
    ? 'Your stone. Aim with the mouse, hold to charge, release to throw.'
    : `${TEAMS[state.turn].name} to throw — watch the line they take.`;
}

/**
 * Close a finished end: bank the points, hand the hammer to the team that
 * did not score (a blank keeps it), and decide whether the match is over.
 * Returns 'nextEnd' or 'matchOver'.
 */
export function finishEnd(state) {
  const result = scoreEnd(state);
  for (const team of ['ember', 'frost']) {
    const points = result.team === team ? result.points : 0;
    state.endScores[team].push(points);
    state.totals[team] += points;
  }
  if (result.team) state.hammer = otherTeam(result.team);
  state.lastEndSummary = result.team
    ? `${TEAMS[result.team].name} score ${result.points} in end ${state.end}.`
    : `End ${state.end} is blank — hammer stays with ${TEAMS[state.hammer].name}.`;
  state.countingIds = result.counting;

  const tied = state.totals.ember === state.totals.frost;
  if (state.end >= state.maxEnds && !tied) {
    state.winner = state.totals.ember > state.totals.frost ? 'ember' : 'frost';
    state.phase = 'matchOver';
    return 'matchOver';
  }
  if (state.end >= state.maxEnds && tied) state.maxEnds += 1; // extra end
  state.phase = 'endScore';
  state.bannerTimer = 3.2;
  return 'nextEnd';
}

/** Whose throw is next after `team` has thrown, or null when the end is done. */
export function nextTurn(state, team) {
  const other = otherTeam(team);
  if (stonesLeft(state, other) > 0) return other;
  if (stonesLeft(state, team) > 0) return team;
  return null;
}
