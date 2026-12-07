// Derby Kampung — render.js
// All canvas drawing: night street pitch under floodlights, stands full of
// spectators, players, the ball, and every screen (title, HUD, goal banner,
// pause, full-time). One job: what the player sees.

import { GOAL_DEPTH, GOAL_MOUTH, PITCH, VIEW_H, VIEW_W } from './config.js';
import { goalMouth } from './physics.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawScene(ctx, state) {
  drawSky(ctx, state);
  drawStands(ctx, state);
  drawPitch(ctx, state);
  drawGoals(ctx);
  drawPlayers(ctx, state);
  drawBall(ctx, state);
  drawEffects(ctx, state);
  drawHud(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'goal') drawGoalBanner(ctx, state);
  if (state.phase === 'paused') drawPaused(ctx, state);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
  if (state.phase === 'kickoff') drawKickoffCountdown(ctx, state);
}

function drawSky(ctx, state) {
  // Night sky with a warm floodlight glow over the street pitch.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#0b1026');
  g.addColorStop(0.55, '#141b3d');
  g.addColorStop(1, '#1a1430');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Stars.
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (const s of state.stars) {
    ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(state.time * 0.7 + s.phase));
    ctx.fillRect(s.x, s.y, 2, 2);
  }
  ctx.globalAlpha = 1;
  // Floodlight glow cones from the four corner towers.
  for (const tower of state.towers) {
    const grad = ctx.createRadialGradient(tower.x, tower.y, 4, tower.x, tower.y, 260);
    grad.addColorStop(0, 'rgba(255,244,200,0.55)');
    grad.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, 260, 0, Math.PI * 2);
    ctx.fill();
    // Tower mast + lamp head.
    ctx.strokeStyle = '#2b2f45';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(tower.x, tower.y + 6);
    ctx.lineTo(tower.x, tower.y + 66);
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Kampung rooftops silhouette along the bottom.
  ctx.fillStyle = '#0d0f1e';
  for (const roof of state.roofs) {
    ctx.beginPath();
    ctx.moveTo(roof.x, VIEW_H);
    ctx.lineTo(roof.x, roof.y);
    ctx.lineTo(roof.x + roof.w / 2, roof.y - 16);
    ctx.lineTo(roof.x + roof.w, roof.y);
    ctx.lineTo(roof.x + roof.w, VIEW_H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,214,106,0.85)';
    ctx.fillRect(roof.x + roof.w * 0.3, roof.y + 12, 7, 9);
    ctx.fillRect(roof.x + roof.w * 0.6, roof.y + 12, 7, 9);
    ctx.fillStyle = '#0d0f1e';
  }
}

function drawStands(ctx, state) {
  // Spectator stands hugging the top and bottom of the pitch.
  for (const side of ['top', 'bottom']) {
    const y0 = side === 'top' ? 78 : PITCH.y + PITCH.h + 14;
    const h = 62;
    ctx.fillStyle = '#232a4a';
    roundRect(ctx, PITCH.x - 8, y0, PITCH.w + 16, h, 8);
    ctx.fill();
    ctx.fillStyle = '#2e3760';
    ctx.fillRect(PITCH.x - 8, y0 + h - 10, PITCH.w + 16, 10);
    // The crowd: dots that bounce when excitement is high.
    for (const fan of state.crowd) {
      if (fan.side !== side) continue;
      const bounce = Math.sin(state.time * 6 + fan.phase) * state.excitement * 7;
      const y = y0 + fan.row * 16 + 14 - Math.max(0, bounce);
      ctx.fillStyle = fan.color;
      ctx.beginPath();
      ctx.arc(fan.x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(fan.x, y - 1.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Advertising board with local flavour, below the pitch only.
    if (side === 'bottom') {
      ctx.fillStyle = '#f5f0e1';
      ctx.fillRect(PITCH.x - 8, y0 - 12, PITCH.w + 16, 8);
      ctx.fillStyle = '#16213e';
      ctx.font = 'bold 7px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WARUNG KOPI PAK DE  •  DERBY KAMPUNG  •  FUTSAL MALAM MINGGU', PITCH.x + PITCH.w / 2, y0 - 5);
    }
  }
}

function drawPitch(ctx, state) {
  // Worn street-futsal turf with mowing stripes and chalk markings.
  const { x, y, w, h } = PITCH;
  ctx.fillStyle = '#2e7d32';
  roundRect(ctx, x - 6, y - 6, w + 12, h + 12, 10);
  ctx.fill();
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    if (i % 2 === 0) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes, h);
  }
  // Centre light pool from the floodlights.
  const glow = ctx.createRadialGradient(x + w / 2, y + h / 2, 40, x + w / 2, y + h / 2, 620);
  glow.addColorStop(0, 'rgba(255,246,200,0.10)');
  glow.addColorStop(1, 'rgba(255,246,200,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(x, y, w, h);
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty areas and arcs, both ends.
  for (const dir of [1, -1]) {
    const gx = dir > 0 ? x : x + w;
    const bx = dir > 0 ? gx : gx - 118;
    ctx.strokeRect(bx, y + h / 2 - 118, 118, 236);
    ctx.beginPath();
    ctx.arc(gx + dir * 118, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx, y + h / 2, 78, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
  }
  // Corner arcs.
  ctx.lineWidth = 2;
  for (const [cx, cy, a0] of [
    [x, y, 0],
    [x + w, y, Math.PI / 2],
    [x + w, y + h, Math.PI],
    [x, y + h, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
  // Fence posts around the pitch (the ball bounces off them).
  ctx.fillStyle = '#3a4368';
  for (let fx = x; fx <= x + w; fx += 68) {
    ctx.fillRect(fx - 2, y - 12, 4, 6);
    ctx.fillRect(fx - 2, y + h + 6, 4, 6);
  }
}

function drawGoals(ctx) {
  const mouth = goalMouth();
  for (const dir of [1, -1]) {
    const gx = dir > 0 ? PITCH.x : PITCH.x + PITCH.w;
    const nx = dir > 0 ? gx - GOAL_DEPTH : gx;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(Math.min(gx, nx), mouth.top, GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let ny = mouth.top; ny <= mouth.bottom; ny += 12) {
      ctx.beginPath();
      ctx.moveTo(Math.min(gx, nx), ny);
      ctx.lineTo(Math.max(gx, nx), ny);
      ctx.stroke();
    }
    for (let nx2 = Math.min(gx, nx); nx2 <= Math.max(gx, nx); nx2 += 10) {
      ctx.beginPath();
      ctx.moveTo(nx2, mouth.top);
      ctx.lineTo(nx2, mouth.bottom);
      ctx.stroke();
    }
    // Posts + crossbar.
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(gx - 3, mouth.top - 3, 6, GOAL_MOUTH + 6);
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(gx - 3, mouth.top - 3, 6, 10);
    ctx.fillRect(gx - 3, mouth.bottom - 7, 6, 10);
  }
}

function drawPlayers(ctx, state) {
  for (const p of state.players) {
    const team = p.team;
    const controlled = state.controlled === p;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 12, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: shirt circle + head, facing direction tick.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.shirtDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f8d7a0';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.face) * 3, p.y - 4 + Math.sin(p.face) * 3, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // Shirt number.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 4);
    // Stamina ring under the controlled player.
    if (controlled) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.stamina / 100));
      ctx.stroke();
      // Selection arrow.
      ctx.fillStyle = '#ffd76a';
      const bob = Math.sin(state.time * 5) * 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 30 + bob);
      ctx.lineTo(p.x - 7, p.y - 40 + bob);
      ctx.lineTo(p.x + 7, p.y - 40 + bob);
      ctx.closePath();
      ctx.fill();
      // Name tag.
      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const tw = ctx.measureText(p.name).width + 10;
      roundRect(ctx, p.x - tw / 2, p.y - 58 + bob, tw, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(p.name, p.x, p.y - 50 + bob);
    }
  }
  ctx.textBaseline = 'alphabetic';
}

function drawBall(ctx, state) {
  const b = state.ball;
  const drawY = b.y - (b.z || 0);
  // Shadow stays on the turf, shrinks as the ball rises.
  const shScale = 1 - Math.min(0.5, (b.z || 0) / 160);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 5, 8 * shScale, 3.5 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ball: white with black patches, plus a motion trail when fast.
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 320) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x - (b.vx / speed) * 26, drawY - (b.vy / speed) * 26);
    ctx.lineTo(b.x, drawY);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, drawY, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(b.x - 2, drawY - 1, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x + 3, drawY + 2.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawEffects(ctx, state) {
  // Confetti burst on a goal.
  for (const c of state.confetti) {
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x, c.y, 5, 3);
  }
  // Shot charge bar above the controlled player while charging.
  if (state.charging > 0 && state.controlled) {
    const p = state.controlled;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, p.x - 26, p.y - 72, 52, 8, 4);
    ctx.fill();
    ctx.fillStyle = state.charging > 0.75 ? '#ef4444' : '#facc15';
    roundRect(ctx, p.x - 24, p.y - 70, 48 * state.charging, 4, 2);
    ctx.fill();
  }
}

function drawHud(ctx, state) {
  // Scoreboard: big, centred, readable at thumbnail size.
  const cx = VIEW_W / 2;
  ctx.fillStyle = 'rgba(8,12,28,0.88)';
  roundRect(ctx, cx - 250, 8, 500, 62, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#e63329';
  ctx.fillText('MERAH', cx - 168, 30);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${state.score.merah}  –  ${state.score.biru}`, cx, 30);
  ctx.fillStyle = '#60a5fa';
  ctx.fillText('BIRU', cx + 168, 30);
  // Clock + half, second line inside the board.
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#ffd76a';
  ctx.fillText(`${formatClock(state.clock)}  •  ${state.clock < 60 ? 'BABAK 1' : 'BABAK 2'}`, cx, 54);
  // Stamina + controls hint, bottom-left.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(8,12,28,0.75)';
  roundRect(ctx, 12, VIEW_H - 40, 320, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '13px sans-serif';
  ctx.fillText('WASD gerak  •  X umpan  •  SPASI tembak (tahan = keras)  •  SHIFT sprint  •  P jeda', 22, VIEW_H - 22);
  // Stamina bar for the controlled player, bottom-right.
  if (state.controlled) {
    ctx.fillStyle = 'rgba(8,12,28,0.75)';
    roundRect(ctx, VIEW_W - 212, VIEW_H - 40, 200, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('STAMINA', VIEW_W - 202, VIEW_H - 22);
    ctx.fillStyle = '#1e293b';
    roundRect(ctx, VIEW_W - 132, VIEW_H - 32, 110, 12, 6);
    ctx.fill();
    const st = state.controlled.stamina / 100;
    ctx.fillStyle = st > 0.5 ? '#22c55e' : st > 0.25 ? '#facc15' : '#ef4444';
    roundRect(ctx, VIEW_W - 130, VIEW_H - 30, 106 * st, 8, 4);
    ctx.fill();
  }
  ctx.textBaseline = 'alphabetic';
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(5,8,20,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('DERBY KAMPUNG', VIEW_W / 2, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Futsal jalanan 3 lawan 3 di bawah lampu sorot', VIEW_W / 2, 258);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Kampung Merah vs Biru Kota — 2 menit, dinding memantulkan bola,', VIEW_W / 2, 320);
  ctx.fillText('umpan cepat, tembakan keras, dan penonton yang ikut bersorak.', VIEW_W / 2, 346);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 20px sans-serif';
  const pulse = 0.7 + 0.3 * Math.sin(state.time * 4);
  ctx.globalAlpha = pulse;
  ctx.fillText('TEKAN ENTER atau KLIK untuk mulai', VIEW_W / 2, 420);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px sans-serif';
  ctx.fillText('WASD / panah — bergerak    X — umpan    SPASI — tembak (tahan untuk power)', VIEW_W / 2, 470);
  ctx.fillText('SHIFT — sprint (pakai stamina)    Klik — umpan ke arah klik    P — jeda    M — suara', VIEW_W / 2, 494);
  ctx.fillStyle = '#64748b';
  ctx.font = '13px sans-serif';
  ctx.fillText('Mode demo: tambahkan ?demo=1 di alamat untuk menonton kedua tim main sendiri.', VIEW_W / 2, 540);
}

function drawGoalBanner(ctx, state) {
  const t = state.phaseTime;
  const scale = t < 0.25 ? 0.6 + (t / 0.25) * 0.4 : 1;
  ctx.save();
  ctx.translate(VIEW_W / 2, 300);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillStyle = '#ffd76a';
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 10;
  ctx.strokeText('GOOOL!', 0, 0);
  ctx.fillText('GOOOL!', 0, 0);
  ctx.font = 'bold 26px sans-serif';
  ctx.fillStyle = '#ffffff';
  const scorer = state.lastScorer;
  ctx.fillText(
    scorer ? `${scorer.name} (${scorer.team.fullName}) — ${state.score.merah} : ${state.score.biru}` : '',
    0,
    48,
  );
  ctx.restore();
}

function drawKickoffCountdown(ctx, state) {
  ctx.fillStyle = 'rgba(5,8,20,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 54px sans-serif';
  const n = Math.ceil(3 - state.phaseTime);
  ctx.fillText(n > 0 ? String(n) : 'AYO!', VIEW_W / 2, 340);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#ffd76a';
  ctx.fillText(state.kickoffNote || 'Kick-off — Kampung Merah mulai', VIEW_W / 2, 390);
}

function drawPaused(ctx, state) {
  ctx.fillStyle = 'rgba(5,8,20,0.65)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText('JEDA', VIEW_W / 2, 330);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Tekan P untuk lanjut  •  R untuk mulai ulang', VIEW_W / 2, 380);
}

function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(5,8,20,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const m = state.score.merah;
  const b = state.score.biru;
  const verdict =
    m > b ? 'KAMPUNG MERAH MENANG!' : b > m ? 'BIRU KOTA MENANG!' : 'SERI — DERBY PANAS!';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('FULL-TIME', VIEW_W / 2, 240);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(verdict, VIEW_W / 2, 300);
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`MERAH ${m}  –  ${b} BIRU`, VIEW_W / 2, 368);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '17px sans-serif';
  ctx.fillText('Terima kasih sudah main di Derby Kampung.', VIEW_W / 2, 420);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 20px sans-serif';
  const pulse = 0.7 + 0.3 * Math.sin(state.time * 4);
  ctx.globalAlpha = pulse;
  ctx.fillText('Tekan R atau KLIK untuk main lagi', VIEW_W / 2, 480);
  ctx.globalAlpha = 1;
}
