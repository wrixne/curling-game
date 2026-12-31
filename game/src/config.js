// Button & Brush: every shared constant of the rink, the match and the shot.
// Distances are metres on a shortened club sheet so the whole sheet, house and
// both teams read at a glance from above; speeds and friction are tuned so a
// draw takes about six seconds and a take-out arrives with real pace.

export const VIEW = { width: 1280, height: 720 };

export const SHEET = {
  length: 24, // hack end to back boards
  width: 5.2, // side line to side line
  hackX: 1.8, // where every stone is delivered from
  hogX: 15.8, // a stone that stops short of this line is removed
  houseX: 20.5, // the tee / button
  houseY: 0,
  backX: 22.33, // a stone wholly past this line is removed
  stoneRadius: 0.19,
  ringRadii: [1.83, 1.22, 0.61, 0.15], // 12ft, 8ft, 4ft, button
};

export const MATCH = {
  ends: 4,
  stonesPerEnd: 4, // mixed-doubles length: every stone matters
  firstHammer: 'ember',
};

export const TEAMS = {
  ember: {
    id: 'ember',
    name: 'EMBER',
    short: 'EMB',
    handle: '#d64541',
    handleDark: '#9c2b28',
    glow: 'rgba(214,69,65,0.55)',
    human: true,
  },
  frost: {
    id: 'frost',
    name: 'FROST',
    short: 'FRO',
    handle: '#2f7fd0',
    handleDark: '#1c5796',
    glow: 'rgba(47,127,208,0.55)',
    human: false,
  },
};

export const PHYSICS = {
  friction: 0.85, // m/s^2 of sliding deceleration on unswept ice
  sweptFrictionScale: 0.85, // sweeping warms the ice: the stone runs farther
  sweptCurlScale: 0.45, // ...and straighter
  curlStrength: 0.16, // lateral acceleration scale, grows as the stone slows
  restitution: 0.93, // granite on granite: lively, not billiard-hard
  stopSpeed: 0.045,
  minThrowSpeed: 4.2,
  maxThrowSpeed: 8.6,
};

// Weight bands shown on the power meter, as fractions of full charge. The
// labels are the calls a skip actually shouts, so the meter teaches the game.
export const WEIGHT_BANDS = [
  { upTo: 0.18, label: 'SHORT', colour: '#8a93a6' },
  { upTo: 0.29, label: 'GUARD', colour: '#57b6a9' },
  { upTo: 0.42, label: 'DRAW', colour: '#7fc46a' },
  { upTo: 0.72, label: 'HIT', colour: '#e8b34b' },
  { upTo: 1.01, label: 'PEEL', colour: '#d64541' },
];

export function otherTeam(teamId) {
  return teamId === 'ember' ? 'frost' : 'ember';
}

export function speedForPower(power) {
  return PHYSICS.minThrowSpeed + power * (PHYSICS.maxThrowSpeed - PHYSICS.minThrowSpeed);
}

export function powerForSpeed(speed) {
  return (speed - PHYSICS.minThrowSpeed) / (PHYSICS.maxThrowSpeed - PHYSICS.minThrowSpeed);
}

export function weightLabel(power) {
  for (const band of WEIGHT_BANDS) if (power < band.upTo) return band.label;
  return 'PEEL';
}
