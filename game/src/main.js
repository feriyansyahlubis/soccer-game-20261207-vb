// Derby Kampung — main.js
// Boot + game loop + input. One job: wire the match to the browser.
// Reads ?seed=, ?demo=1, ?speed=N and ?shot=cover|shoot|celebrate|fulltime
// from the URL; the shot presets stage deterministic states for screenshots.

import { VIEW_H, VIEW_W } from './config.js';
import {
  applyShotPreset,
  createMatch,
  pauseGame,
  restartMatch,
  resumeGame,
  setPhase,
  startMatch,
  update,
} from './game.js';
import { drawScene } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261207);
const demo = params.get('demo') === '1';
const speed = Math.max(1, Math.min(16, Number(params.get('speed') || 1)));
const shot = params.get('shot') || '';
const freeze = params.get('freeze') === '1'; // render a staged state without advancing it

const match = createMatch({ seed, demo, speed });
if (shot) applyShotPreset(match, shot);

// Scale the 1280x720 view to the window, letterboxed.
function resize() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.width = Math.round(VIEW_W * scale * (window.devicePixelRatio || 1));
  canvas.height = Math.round(VIEW_H * scale * (window.devicePixelRatio || 1));
  canvas.style.width = `${Math.round(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.round(VIEW_H * scale)}px`;
  ctx.setTransform(canvas.width / VIEW_W, 0, 0, canvas.height / VIEW_H, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// ---- Input ---------------------------------------------------------------
const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  sprint: false,
  shootHeld: false,
  shootReleased: false,
  passPressed: false,
  mouseTarget: null,
  mousePass: null,
};

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
};

window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) {
    input[KEYMAP[e.code]] = true;
    e.preventDefault();
  }
  if (e.code === 'Space') {
    if (!e.repeat) input.shootHeld = true;
    e.preventDefault();
  }
  if (e.code === 'KeyX' && !e.repeat) input.passPressed = true;
  if (e.code === 'Enter') startFromTitle();
  if (e.code === 'KeyP') {
    if (match.phase === 'paused') resumeGame(match);
    else pauseGame(match);
  }
  if (e.code === 'KeyR') {
    if (match.phase === 'fulltime' || match.phase === 'paused' || match.phase === 'play') {
      restartMatch(match);
    }
  }
  if (e.code === 'KeyM') {
    const muted = match.sounds.toggleMute();
    announce(muted ? 'Suara mati' : 'Suara hidup');
  }
});

window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false;
  if (e.code === 'Space') {
    input.shootHeld = false;
    if (match.phase === 'play' && match.carrier === match.controlled) input.shootReleased = true;
  }
});

function canvasPos(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * VIEW_W,
    y: ((clientY - rect.top) / rect.height) * VIEW_H,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  match.sounds.unlock();
  const pos = canvasPos(e.clientX, e.clientY);
  if (match.phase === 'title') {
    startFromTitle();
    return;
  }
  if (match.phase === 'fulltime') {
    restartMatch(match);
    return;
  }
  if (match.phase === 'play') {
    if (match.carrier === match.controlled) {
      input.mousePass = pos; // click = pass toward that side
    } else {
      input.mouseTarget = pos; // click = run there
    }
  }
});

canvas.addEventListener('pointerup', () => {
  input.mouseTarget = null;
});

function startFromTitle() {
  if (match.phase !== 'title') return;
  match.sounds.unlock();
  match.sounds.click();
  startMatch(match);
  announce('Pertandingan dimulai. Kampung Merah melawan Biru Kota.');
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

// ---- Loop ----------------------------------------------------------------
let last = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fpsAccum += dt;
  fpsFrames++;
  if (!freeze) update(match, dt, input);
  drawScene(ctx, match);
  // Expose a tiny live probe for play-testing (no network, same page only).
  window.__derby = {
    phase: match.phase,
    clock: match.clock,
    score: { ...match.score },
    goals: match.goals.map((g) => ({ ...g })),
    shotLog: match.shotLog.map((g) => ({ ...g })),
    stats: { ...match.stats },
    carrier: match.carrier ? match.carrier.name : null,
    ball: { x: Math.round(match.ball.x), y: Math.round(match.ball.y), z: Math.round(match.ball.z || 0), vx: Math.round(match.ball.vx), vy: Math.round(match.ball.vy), kind: match.ball.kind || 'loose', lastKicker: match.ball.lastKicker ? match.ball.lastKicker.name : null },
    players: match.players.map((pl) => ({ name: pl.name, x: Math.round(pl.x), y: Math.round(pl.y), dec: pl.aiDecision ? (pl.aiDecision.action || 'move') : null })),
    controlled: match.controlled ? match.controlled.name : null,
    fps: fpsFrames > 0 ? Math.round(fpsFrames / Math.max(0.001, fpsAccum)) : 0,
  };
  requestAnimationFrame(frame);
}

// Demo mode starts the match by itself so the game can be watched / tested.
if (demo && match.phase === 'title') startMatch(match);
requestAnimationFrame(frame);
