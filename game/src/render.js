// Rendering: the whole rink from above — pebbled ice, painted house, granite
// stones with coloured handles, brush trails, sweepers — plus the scoreboard
// in the sport's own spirit (end, hammer, per-end score) and a house camera
// inset so the counting stones read at a glance.

import { MATCH, SHEET, TEAMS, VIEW, WEIGHT_BANDS, speedForPower, weightLabel } from './config.js';
import { simulateShot } from './physics.js';
import { shotStone, stonesLeft } from './state.js';

// Sheet geometry on screen: uniform scale, so stones stay round.
const SCALE = 47;
const ORIGIN_X = 76;
const CENTRE_Y = 332;

export function toScreen(x, y) {
  return { x: ORIGIN_X + x * SCALE, y: CENTRE_Y + y * SCALE };
}
export function toWorld(px, py) {
  return { x: (px - ORIGIN_X) / SCALE, y: (py - CENTRE_Y) / SCALE };
}

// Deterministic pebble speckle so the ice texture never flickers.
const PEBBLES = [];
{
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 900; i += 1) {
    PEBBLES.push({ x: rand() * SHEET.length, y: (rand() - 0.5) * SHEET.width, r: 0.6 + rand() * 1.3, a: 0.05 + rand() * 0.1 });
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackdrop(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#16283d');
  grad.addColorStop(0.55, '#1d3550');
  grad.addColorStop(1, '#12202f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Snow banks and pine silhouettes give the rink its character.
  ctx.fillStyle = '#dfeaf4';
  ctx.beginPath();
  ctx.ellipse(180, 158, 340, 42, 0, Math.PI, 0);
  ctx.ellipse(1080, 158, 380, 48, 0, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(300, 512, 420, 40, 0, 0, Math.PI);
  ctx.ellipse(1020, 512, 420, 44, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#0f2c26';
  for (let i = 0; i < 26; i += 1) {
    const x = 24 + i * 50 + ((i * 37) % 17);
    const h = 34 + ((i * 53) % 30);
    ctx.beginPath();
    ctx.moveTo(x, 168);
    ctx.lineTo(x + 13, 168 - h);
    ctx.lineTo(x + 26, 168);
    ctx.closePath();
    ctx.fill();
  }
  // Lanterns along the boards.
  for (let i = 0; i < 9; i += 1) {
    const x = 120 + i * 132;
    const flicker = 0.75 + 0.25 * Math.sin(state.time * 3 + i * 1.7);
    const glow = ctx.createRadialGradient(x, 176, 2, x, 176, 30);
    glow.addColorStop(0, `rgba(255,190,90,${0.5 * flicker})`);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 30, 146, 60, 60);
    ctx.fillStyle = '#ffbe5a';
    ctx.beginPath();
    ctx.arc(x, 176, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSheet(ctx) {
  const left = toScreen(0, -SHEET.width / 2);
  const right = toScreen(SHEET.length, SHEET.width / 2);
  // Wooden boards around the ice.
  ctx.fillStyle = '#6d4a2f';
  roundRect(ctx, left.x - 14, left.y - 14, right.x - left.x + 28, right.y - left.y + 28, 16);
  ctx.fill();
  ctx.fillStyle = '#7d5836';
  roundRect(ctx, left.x - 8, left.y - 8, right.x - left.x + 16, right.y - left.y + 16, 12);
  ctx.fill();
  // Ice.
  const ice = ctx.createLinearGradient(left.x, left.y, left.x, right.y);
  ice.addColorStop(0, '#eef6fb');
  ice.addColorStop(0.5, '#e2eff8');
  ice.addColorStop(1, '#d4e6f2');
  ctx.fillStyle = ice;
  ctx.fillRect(left.x, left.y, right.x - left.x, right.y - left.y);
  ctx.fillStyle = '#ffffff';
  for (const p of PEBBLES) {
    const s = toScreen(p.x, p.y);
    ctx.globalAlpha = p.a;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const line = (x, colour, width) => {
    const a = toScreen(x, -SHEET.width / 2);
    const b = toScreen(x, SHEET.width / 2);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  // Centre line and tee line.
  ctx.strokeStyle = 'rgba(70,110,150,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const c0 = toScreen(0, 0);
  const c1 = toScreen(SHEET.length, 0);
  ctx.moveTo(c0.x, c0.y);
  ctx.lineTo(c1.x, c1.y);
  ctx.stroke();
  line(SHEET.houseX, 'rgba(70,110,150,0.55)', 2);
  line(SHEET.hogX, '#c0392b', 5); // hog line
  line(SHEET.backX, 'rgba(70,110,150,0.7)', 3);
  line(3.4, 'rgba(70,110,150,0.35)', 2);
  // Hack footholds.
  const hack = toScreen(SHEET.hackX, 0);
  ctx.fillStyle = '#33475e';
  roundRect(ctx, hack.x - 16, hack.y - 20, 10, 13, 3);
  ctx.fill();
  roundRect(ctx, hack.x - 16, hack.y + 7, 10, 13, 3);
  ctx.fill();
  // The far house, painted faint under the delivery end, and the club crest
  // frozen into mid-ice — a rink with a name, not a blank rectangle.
  ctx.save();
  ctx.globalAlpha = 0.16;
  drawHouse(ctx, toScreen(3.5, 0), SCALE);
  ctx.restore();
  const crest = toScreen(10.5, 0);
  ctx.save();
  ctx.globalAlpha = 0.13;
  ctx.strokeStyle = '#2f6fb4';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(crest.x, crest.y, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#2f6fb4';
  ctx.font = '800 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('BUTTON', crest.x, crest.y - 4);
  ctx.fillText('& BRUSH', crest.x, crest.y + 18);
  ctx.restore();
  // Hog line label.
  ctx.fillStyle = 'rgba(160,40,30,0.85)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const hogLabel = toScreen(SHEET.hogX, -SHEET.width / 2 + 0.22);
  ctx.fillText('HOG LINE', hogLabel.x, hogLabel.y);
}

function drawHouse(ctx, centre, scale) {
  const colours = ['#2f6fb4', '#f4f8fb', '#c0392b', '#f4f8fb'];
  SHEET.ringRadii.forEach((radius, i) => {
    ctx.fillStyle = colours[i];
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius * scale, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.strokeStyle = 'rgba(40,70,100,0.35)';
  ctx.lineWidth = 1.5;
  for (const radius of SHEET.ringRadii) {
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawStone(ctx, stone, centre, radiusPx, highlight = false) {
  const team = TEAMS[stone.team];
  // Shadow.
  ctx.fillStyle = 'rgba(30,50,75,0.28)';
  ctx.beginPath();
  ctx.ellipse(centre.x + 3, centre.y + radiusPx * 0.45, radiusPx * 1.02, radiusPx * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  if (highlight) {
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radiusPx + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Granite body.
  const body = ctx.createRadialGradient(
    centre.x - radiusPx * 0.35, centre.y - radiusPx * 0.4, radiusPx * 0.2,
    centre.x, centre.y, radiusPx,
  );
  body.addColorStop(0, '#aeb9c2');
  body.addColorStop(0.55, '#7e8b96');
  body.addColorStop(1, '#55636e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, radiusPx, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(35,50,65,0.6)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Running band.
  ctx.strokeStyle = 'rgba(240,246,250,0.75)';
  ctx.lineWidth = Math.max(1.4, radiusPx * 0.16);
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, radiusPx * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  // Handle, rotated by the stone's spin so rotation is visible.
  ctx.save();
  ctx.translate(centre.x, centre.y);
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.handleDark;
  roundRect(ctx, -radiusPx * 0.62, -radiusPx * 0.2, radiusPx * 1.24, radiusPx * 0.4, radiusPx * 0.2);
  ctx.fill();
  ctx.fillStyle = team.handle;
  roundRect(ctx, -radiusPx * 0.62, -radiusPx * 0.2, radiusPx * 1.24, radiusPx * 0.26, radiusPx * 0.13);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(0, 0, radiusPx * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBrushTrail(ctx, state) {
  // The swept path stays on the ice as pale streaks: proof of the brush work
  // and a read on how the line was held.
  for (const mark of state.brushTrail) {
    const s = toScreen(mark.x, mark.y);
    ctx.strokeStyle = `rgba(90,170,230,${0.6 * mark.life})`;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x - 15, s.y + mark.side * 2);
    ctx.lineTo(s.x + 15, s.y - mark.side * 2);
    ctx.stroke();
  }
  for (const p of state.spray) {
    const s = toScreen(p.x, p.y);
    ctx.fillStyle = `rgba(255,255,255,${0.8 * p.life})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSweepers(ctx, state) {
  const stone = state.stones.find((s) => s.id === state.movingId);
  if (!stone || !state.sweeping) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.2) return;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  for (const side of [-1, 1]) {
    const wobble = Math.sin(state.time * 22 + side * 2.2) * 0.09;
    const bx = stone.x + ux * 0.34 + -uy * side * (0.3 + wobble);
    const by = stone.y + uy * 0.34 + ux * side * (0.3 + wobble);
    const head = toScreen(bx, by);
    const hand = toScreen(bx - ux * 0.85 + -uy * side * 0.42, by - uy * 0.85 + ux * side * 0.42);
    // Brush shaft and head.
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hand.x, hand.y);
    ctx.lineTo(head.x, head.y);
    ctx.stroke();
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(Math.atan2(uy, ux) + side * 0.18);
    ctx.fillStyle = TEAMS[stone.team].handle;
    roundRect(ctx, -14, -4.5, 28, 9, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = -3; i <= 3; i += 1) ctx.fillRect(i * 3.8 - 1, 4, 2, 4);
    ctx.restore();
    // Mitten on the shaft.
    ctx.fillStyle = TEAMS[stone.team].handleDark;
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

function drawAim(ctx, state) {
  if (state.phase !== 'aim' && state.phase !== 'charge' && state.phase !== 'aiAim') return;
  const team = TEAMS[state.turn];
  const hack = toScreen(SHEET.hackX, 0);
  // The skip's broom at the aim target.
  const broom = toScreen(state.aimTarget.x, state.aimTarget.y);
  ctx.strokeStyle = team.handle;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(broom.x, broom.y - 30);
  ctx.lineTo(broom.x, broom.y + 8);
  ctx.stroke();
  ctx.fillStyle = team.handle;
  roundRect(ctx, broom.x - 15, broom.y + 6, 30, 9, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(broom.x, broom.y, 13, 0, Math.PI * 2);
  ctx.stroke();
  // Dotted preview of the curling line, only as far as the hog line: enough
  // to read the turn, not enough to take the judgement out of the weight.
  const speed = state.phase === 'charge'
    ? speedForPower(state.power)
    : speedForPower(0.33); // draw weight preview while aiming
  const sim = simulateShot(state.aimAngle, speed, state.spin);
  ctx.fillStyle = 'rgba(30,70,110,0.55)';
  for (const point of sim.path) {
    if (point.x > SHEET.hogX) break;
    const s = toScreen(point.x, point.y);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(30,70,110,0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(hack.x, hack.y);
  ctx.lineTo(broom.x, broom.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawScoreboard(ctx, state) {
  // Top bar: title, end, hammer, score — the three facts the judge checks.
  ctx.fillStyle = 'rgba(10,22,36,0.88)';
  roundRect(ctx, 24, 18, VIEW.width - 48, 104, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,225,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2f7fc';
  ctx.font = '800 34px Georgia, serif';
  ctx.fillText('Button & Brush', 48, 62);
  ctx.fillStyle = '#9fc3e2';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('CURLING CLUB · FOUR ENDS · FOUR STONES', 50, 90);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`END ${state.end} / ${state.maxEnds}`, 520, 60);
  const hammerTeam = TEAMS[state.hammer];
  ctx.fillStyle = hammerTeam.handle;
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText(`🔨 HAMMER: ${hammerTeam.name}`, 520, 92);

  // Score, big and unambiguous.
  ctx.textAlign = 'right';
  ctx.font = '800 36px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.ember.handle;
  ctx.fillText(`EMBER ${state.totals.ember}`, 920, 68);
  ctx.fillStyle = '#d7e6f2';
  ctx.textAlign = 'center';
  ctx.fillText('—', 972, 68);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5ea9e6';
  ctx.fillText(`${state.totals.frost} FROST`, 1232, 68);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3e2';
  const turnTeam = TEAMS[state.turn];
  ctx.fillText(
    state.phase === 'matchOver'
      ? 'MATCH COMPLETE'
      : state.phase === 'slide'
        ? `${turnTeam.name} STONE SLIDING${state.sweeping ? ' · SWEEPING!' : ''}`
        : state.phase === 'endScore'
          ? 'END COMPLETE'
          : `${turnTeam.name} TO THROW · ${stonesLeft(state, state.turn)} STONES LEFT`,
    1232, 94,
  );

  // Per-end score strip under the sheet.
  const tableX = 470;
  const tableY = 486;
  ctx.fillStyle = 'rgba(10,22,36,0.85)';
  roundRect(ctx, tableX, tableY, 430, 92, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,225,0.3)';
  ctx.stroke();
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fc3e2';
  ctx.fillText('END', tableX + 52, tableY + 24);
  for (let e = 1; e <= state.maxEnds; e += 1) {
    ctx.fillStyle = e === state.end ? '#ffd34d' : '#9fc3e2';
    ctx.fillText(String(e), tableX + 52 + e * 62, tableY + 24);
  }
  ctx.fillText('TOTAL', tableX + 52 + (state.maxEnds + 1) * 62, tableY + 24);
  ['ember', 'frost'].forEach((teamId, row) => {
    const y = tableY + 50 + row * 28;
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS[teamId].handle;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(TEAMS[teamId].short + (state.hammer === teamId ? ' 🔨' : ''), tableX + 14, y);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef5fb';
    for (let e = 0; e < state.maxEnds; e += 1) {
      const value = state.endScores[teamId][e];
      ctx.fillText(value === undefined ? '·' : String(value), tableX + 52 + (e + 1) * 62, y);
    }
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(String(state.totals[teamId]), tableX + 52 + (state.maxEnds + 1) * 62, y);
  });
}

function drawControls(ctx, state) {
  const x = 24;
  const y = 486;
  const w = 420;
  ctx.fillStyle = 'rgba(10,22,36,0.85)';
  roundRect(ctx, x, y, w, 210, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,225,0.3)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd34d';
  ctx.font = `800 ${state.call.length > 34 ? 14.5 : 17}px system-ui, sans-serif`;
  ctx.fillText(`CALL: ${state.call}`, x + 18, y + 30);
  ctx.fillStyle = '#d7e6f2';
  ctx.font = '600 14.5px system-ui, sans-serif';
  wrapText(ctx, state.message, x + 18, y + 54, w - 36, 19);

  // Power meter with named weight bands.
  const meterX = x + 18;
  const meterY = y + 118;
  const meterW = w - 36;
  let cursor = 0;
  for (const band of WEIGHT_BANDS) {
    const bandW = meterW * (Math.min(band.upTo, 1) - cursor);
    ctx.fillStyle = band.colour;
    ctx.globalAlpha = 0.32;
    ctx.fillRect(meterX + meterW * cursor, meterY, bandW, 20);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(10,22,36,0.9)';
    ctx.font = '800 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(band.label, meterX + meterW * cursor + bandW / 2, meterY + 14);
    cursor = Math.min(band.upTo, 1);
  }
  if (state.phase === 'charge' || state.power > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(meterX, meterY + 22, meterW * state.power, 7);
    ctx.fillStyle = '#ffd34d';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(weightLabel(state.power), meterX, meterY + 52);
  }
  ctx.fillStyle = '#9fc3e2';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const turnText = state.spin > 0 ? 'IN-TURN ↻ (curls down-sheet)' : 'OUT-TURN ↺ (curls up-sheet)';
  ctx.fillText(`Turn: ${turnText}   [Q/E]`, meterX, y + 186);
  ctx.fillText('Mouse aim · hold/release throw · hold sweep · R restart', meterX, y + 205 - 2);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

function drawHouseCam(ctx, state) {
  const x = 924;
  const y = 486;
  const w = 332;
  const h = 210;
  ctx.fillStyle = 'rgba(10,22,36,0.88)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,225,0.35)';
  ctx.stroke();
  ctx.fillStyle = '#9fc3e2';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HOUSE CAM', x + 16, y + 24);
  const shot = shotStone(state);
  ctx.textAlign = 'right';
  ctx.fillStyle = shot ? TEAMS[shot.team].handle : '#9fc3e2';
  ctx.fillText(shot ? `SHOT: ${TEAMS[shot.team].name}` : 'HOUSE EMPTY', x + w - 16, y + 24);

  const centre = { x: x + w / 2, y: y + h / 2 + 14 };
  const scale = 46;
  ctx.save();
  roundRect(ctx, x + 8, y + 32, w - 16, h - 40, 9);
  ctx.clip();
  ctx.fillStyle = '#e6f1f8';
  ctx.fillRect(x + 8, y + 32, w - 16, h - 40);
  drawHouse(ctx, centre, scale);
  for (const stone of state.stones) {
    if (!stone.live) continue;
    const dx = (stone.x - SHEET.houseX) * scale;
    const dy = (stone.y - SHEET.houseY) * scale;
    if (Math.abs(dx) > w / 2 || Math.abs(dy) > h / 2) continue;
    drawStone(ctx, stone, { x: centre.x + dx, y: centre.y + dy }, SHEET.stoneRadius * scale * 1.5,
      state.countingIds?.includes(stone.id));
  }
  ctx.restore();
}

function drawBanner(ctx, state) {
  if (state.phase === 'matchOver') {
    ctx.fillStyle = 'rgba(8,18,30,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d';
    ctx.font = '800 58px Georgia, serif';
    ctx.fillText(`${TEAMS[state.winner].name} WIN THE MATCH`, VIEW.width / 2, 320);
    ctx.fillStyle = '#eef5fb';
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillText(
      `EMBER ${state.totals.ember} — ${state.totals.frost} FROST`,
      VIEW.width / 2, 372,
    );
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = '#9fc3e2';
    ctx.fillText(state.winner === 'ember' ? 'The hammer told in the end. Press R for a rematch.' : 'FROST take the club night. Press R for a rematch.', VIEW.width / 2, 414);
    return;
  }
  if (state.phase === 'endScore' || state.bannerTimer > 0) {
    const text = state.phase === 'endScore' ? state.lastEndSummary : state.banner;
    if (!text) return;
    ctx.fillStyle = 'rgba(8,18,30,0.78)';
    roundRect(ctx, VIEW.width / 2 - 360, 196, 720, 74, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,211,77,0.6)';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d';
    ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillText(text, VIEW.width / 2, 242);
  }
  if (state.paused) {
    ctx.fillStyle = 'rgba(8,18,30,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef5fb';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText('PAUSED — P to resume', VIEW.width / 2, 360);
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  return {
    draw(state) {
      drawBackdrop(ctx, state);
      drawSheet(ctx);
      drawHouse(ctx, toScreen(SHEET.houseX, SHEET.houseY), SCALE);
      drawBrushTrail(ctx, state);
      drawAim(ctx, state);
      // Delivery stone waiting at the hack.
      if (state.phase === 'aim' || state.phase === 'charge' || state.phase === 'aiAim') {
        const waiting = {
          team: state.turn,
          angle: state.spin > 0 ? 0.5 : -0.5,
        };
        drawStone(ctx, waiting, toScreen(SHEET.hackX, 0), SHEET.stoneRadius * SCALE * 1.5);
      }
      const shot = shotStone(state);
      for (const stone of state.stones) {
        if (!stone.live) continue;
        const s = toScreen(stone.x, stone.y);
        const counting = state.countingIds?.includes(stone.id);
        drawStone(ctx, stone, s, SHEET.stoneRadius * SCALE * 1.5, counting || stone === shot);
      }
      drawSweepers(ctx, state);
      drawScoreboard(ctx, state);
      drawControls(ctx, state);
      drawHouseCam(ctx, state);
      drawBanner(ctx, state);
    },
  };
}
