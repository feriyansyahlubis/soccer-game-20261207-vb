// Derby Kampung — game.js
// The match itself: state machine (title → kickoff → play → goal → full-time),
// scoring, possession, passing, shooting, stamina and celebrations.
// One job: the rules of the match. Drawing lives in render.js.

import {
  BALL_R,
  CROWD_COUNT,
  DRIBBLE_KICK,
  FORMATION,
  GOAL_DEPTH,
  MATCH_SECONDS,
  PASS_SPEED,
  PITCH,
  PLAYER_R,
  SHOT_CHARGE_TIME,
  SHOT_SPEED_MAX,
  SHOT_SPEED_MIN,
  SPRINT_SPEED,
  SQUADS,
  STAMINA_DRAIN,
  STAMINA_MAX,
  STAMINA_REGEN,
  STAMINA_TIRED_BELOW,
  TEAMS,
  WALK_SPEED,
} from './config.js';
import { makeRng, range } from './random.js';
import { applyDecision, decideAi, goalCentre, ownGoalCentre } from './ai.js';
import { dist, goalMouth, movePlayerToward, separatePlayers, stepBall, tryTrap } from './physics.js';
import { SoundBank } from './audio.js';

export const PHASES = ['title', 'kickoff', 'play', 'goal', 'paused', 'fulltime'];

export function createMatch(options = {}) {
  const seed = options.seed ?? 20261207;
  const rng = makeRng(seed);
  const state = {
    seed,
    rng,
    time: 0, // wall-clock time since boot, for animation
    clock: 0, // match clock, seconds
    phase: 'title',
    phaseTime: 0,
    pausedFrom: null,
    score: { merah: 0, biru: 0 },
    players: [],
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
    carrier: null,
    controlled: null,
    charging: 0,
    lastScorer: null,
    kickoffNote: '',
    excitement: 0.25,
    crowd: [],
    stars: [],
    towers: [],
    roofs: [],
    confetti: [],
    sounds: new SoundBank(),
    demo: !!options.demo,
    speed: options.speed || 1,
    goals: [], // log of goals for the self-test
    stats: { passes: 0, shots: 0, tackles: 0 },
    shotLog: [], // outcome of every shot: goal / saved by X / post / wall / died
    shotInFlight: null,
    lastPassAt: -10, // match time of the last pass (AI pass cooldown)
    aiTimer: 0,
  };

  // Stars.
  for (let i = 0; i < 70; i++) {
    state.stars.push({ x: range(rng, 0, 1280), y: range(rng, 0, 120), phase: range(rng, 0, 6) });
  }
  // Floodlight towers at the four corners.
  state.towers = [
    { x: 30, y: 96 },
    { x: 1250, y: 96 },
    { x: 30, y: 660 },
    { x: 1250, y: 660 },
  ];
  // Rooftops along the bottom edge.
  let rx = 0;
  while (rx < 1280) {
    const w = range(rng, 90, 170);
    state.roofs.push({ x: rx, w, y: 690 });
    rx += w + range(rng, 4, 22);
  }
  // Crowd: two stands, each fan with a seat, a colour and a bounce phase.
  const crowdColors = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0', '#fb923c'];
  for (let i = 0; i < CROWD_COUNT; i++) {
    const side = i % 2 === 0 ? 'top' : 'bottom';
    state.crowd.push({
      side,
      x: range(rng, PITCH.x + 10, PITCH.x + PITCH.w - 10),
      row: Math.floor(rng() * 3),
      color: crowdColors[Math.floor(rng() * crowdColors.length)],
      phase: range(rng, 0, Math.PI * 2),
    });
  }

  buildSquads(state);
  resetBallToCentre(state);
  return state;
}

function buildSquads(state) {
  state.players = [];
  for (const teamId of ['merah', 'biru']) {
    const team = TEAMS[teamId];
    SQUADS[teamId].forEach((name, i) => {
      state.players.push({
        name,
        number: i + 1 + (teamId === 'biru' ? 3 : 0),
        teamId,
        team,
        slot: i, // 0 keeper, 1/2 wingers
        x: 0,
        y: 0,
        face: team.attacks > 0 ? 0 : Math.PI,
        stamina: STAMINA_MAX,
        sprinting: false,
        aiDecision: null,
        aiCooldown: 0,
        shotSeenAt: 0,
      });
    });
  }
}

export function placeFormation(state, kickingTeamId) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const p of state.players) {
    const f = FORMATION[p.slot];
    const dir = p.team.attacks;
    // Formation is given from the team's own goal outward.
    const gx = dir > 0 ? PITCH.x : PITCH.x + PITCH.w;
    p.x = gx + dir * (PITCH.w * f.x);
    p.y = PITCH.y + PITCH.h * f.y;
    p.face = dir > 0 ? 0 : Math.PI;
    p.stamina = STAMINA_MAX;
  }
  // Kicking team's winger takes the centre spot for the kick-off.
  const kicker = state.players.find((p) => p.teamId === kickingTeamId && p.slot === 1);
  kicker.x = PITCH.x + PITCH.w / 2 - 24 * (TEAMS[kickingTeamId].attacks > 0 ? 1 : -1);
  kicker.y = cy;
  state.controlled = kicker;
  state.carrier = kicker;
}

function resetBallToCentre(state) {
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = PITCH.y + PITCH.h / 2;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
}

export function startMatch(state) {
  state.score = { merah: 0, biru: 0 };
  state.clock = 0;
  state.goals = [];
  state.stats = { passes: 0, shots: 0, tackles: 0 };
  state.excitement = 0.25;
  state.confetti = [];
  startKickoff(state, 'merah', 'Kick-off — Kampung Merah mulai');
}

export function startKickoff(state, kickingTeamId, note) {
  placeFormation(state, kickingTeamId);
  resetBallToCentre(state);
  state.kickoffNote = note;
  setPhase(state, 'kickoff');
}

export function setPhase(state, phase) {
  state.phase = phase;
  state.phaseTime = 0;
}

export function pauseGame(state) {
  if (state.phase !== 'play' && state.phase !== 'kickoff') return;
  state.pausedFrom = state.phase;
  setPhase(state, 'paused');
}

export function resumeGame(state) {
  if (state.phase !== 'paused') return;
  setPhase(state, state.pausedFrom || 'play');
}

export function restartMatch(state) {
  startMatch(state);
}

// ---- Actions ---------------------------------------------------------------

export function doPass(state, player, target) {
  if (!target) return false;
  const tx = target.x;
  const ty = target.y;
  const dx = tx - state.ball.x;
  const dy = ty - state.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const lead = 0.25; // lead the receiver a little
  const mx = target.x + Math.cos(target.face) * 20 * lead;
  const my = target.y + Math.sin(target.face) * 20 * lead;
  const ldx = mx - state.ball.x;
  const ldy = my - state.ball.y;
  const ld = Math.hypot(ldx, ldy) || 1;
  const speed = Math.min(PASS_SPEED + d * 0.4, 620);
  state.ball.vx = (ldx / ld) * speed;
  state.ball.vy = (ldy / ld) * speed;
  state.ball.vz = 0;
  state.ball.z = 0;
  state.ball.kind = 'pass';
  state.ball.lastKicker = player;
  state.ball.kickAt = state.time;
  state.carrier = null;
  state.stats.passes++;
  state.lastPassAt = state.time;
  state.sounds.kick(0.4);
  return true;
}

export function doShoot(state, player, power, aim) {
  const goal = aim || goalCentre(player.team);
  const dx = goal.x - state.ball.x;
  const dy = goal.y - state.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = SHOT_SPEED_MIN + (SHOT_SPEED_MAX - SHOT_SPEED_MIN) * power;
  state.ball.vx = (dx / d) * speed;
  state.ball.vy = (dy / d) * speed;
  // A hard shot rises off the turf — but stays low enough to be saved.
  state.ball.vz = 80 + power * 160;
  state.ball.z = 1;
  state.ball.kind = 'shot';
  state.ball.lastKicker = player;
  state.ball.kickAt = state.time;
  state.carrier = null;
  state.stats.shots++;
  state.shotInFlight = { team: player.teamId, clock: state.clock };
  state.sounds.kick(power);
  return true;
}

function bestPassTarget(state, player) {
  const mates = state.players.filter((p) => p.teamId === player.teamId && p !== player);
  if (mates.length === 0) return null;
  // Best = most forward mate with the most space.
  let best = mates[0];
  let bestScore = -Infinity;
  for (const m of mates) {
    const foeD = Math.min(...state.players.filter((p) => p.teamId !== player.teamId).map((f) => dist(f.x, f.y, m.x, m.y)));
    const forward = (m.x - player.x) * player.team.attacks;
    const score = foeD + forward * 0.5;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

// ---- Update ----------------------------------------------------------------

export function update(state, dt, input) {
  state.time += dt;
  state.excitement = Math.max(0.25, state.excitement - dt * 0.12);
  updateConfetti(state, dt);

  if (state.phase === 'title') return;
  if (state.phase === 'paused') return;

  if (state.phase === 'kickoff') {
    state.phaseTime += dt * state.speed;
    idleWiggle(state, dt);
    if (state.phaseTime >= 1.6) {
      setPhase(state, 'play');
      state.sounds.whistle();
    }
    return;
  }

  if (state.phase === 'goal') {
    state.phaseTime += dt * state.speed;
    celebrateUpdate(state, dt);
    if (state.phaseTime >= 3.2) {
      const conceding = state.lastScorer.teamId === 'merah' ? 'biru' : 'merah';
      startKickoff(state, conceding, `Kick-off — ${TEAMS[conceding].fullName} mulai`);
    }
    return;
  }

  if (state.phase === 'fulltime') return;

  // ---- play ----
  const step = dt * state.speed;
  state.clock += step;
  if (state.clock >= MATCH_SECONDS) {
    state.clock = MATCH_SECONDS;
    setPhase(state, 'fulltime');
    state.sounds.whistle(true);
    return;
  }

  // Human input (or demo: the controlled player is AI-driven too).
  const ctrl = state.controlled;
  if (ctrl && state.carrier === ctrl) {
    state.charging = input.shootHeld ? Math.min(1, state.charging + dt / SHOT_CHARGE_TIME) : 0;
  } else {
    state.charging = 0;
  }

  updateHuman(state, dt, input);
  updateAiPlayers(state, dt);
  updateCarrier(state, dt);
  updateBallAndPossession(state, dt);
  separatePlayers(state.players);
  autoSwitchControl(state);
}

function idleWiggle(state, dt) {
  // Tiny pre-kickoff shuffle so the scene feels alive.
  for (const p of state.players) {
    p.face += Math.sin(state.time * 2 + p.number) * 0.002;
  }
}

function updateHuman(state, dt, input) {
  const ctrl = state.controlled;
  if (!ctrl) return;
  const sprinting = input.sprint && ctrl.stamina > 0;
  const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (input.mouseTarget && state.carrier !== ctrl) {
    // Click-to-move when chasing the ball.
    const dx = input.mouseTarget.x - ctrl.x;
    const dy = input.mouseTarget.y - ctrl.y;
    if (Math.hypot(dx, dy) > 24) {
      mx = dx / Math.hypot(dx, dy);
      my = dy / Math.hypot(dx, dy);
    }
  }
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my) || 1;
    ctrl.x += (mx / len) * speed * dt;
    ctrl.y += (my / len) * speed * dt;
    ctrl.face = Math.atan2(my / len, mx / len);
    ctrl.x = Math.max(PITCH.x - GOAL_DEPTH + PLAYER_R, Math.min(PITCH.x + PITCH.w + GOAL_DEPTH - PLAYER_R, ctrl.x));
    ctrl.y = Math.max(PITCH.y + PLAYER_R, Math.min(PITCH.y + PITCH.h - PLAYER_R, ctrl.y));
    ctrl.sprinting = sprinting;
  } else {
    ctrl.sprinting = false;
  }
  // Stamina.
  if (ctrl.sprinting) {
    ctrl.stamina = Math.max(0, ctrl.stamina - STAMINA_DRAIN * dt);
  } else {
    ctrl.stamina = Math.min(STAMINA_MAX, ctrl.stamina + STAMINA_REGEN * dt);
  }
  if (ctrl.stamina <= STAMINA_TIRED_BELOW) ctrl.sprinting = false;

  // Actions on the ball.
  if (state.carrier === ctrl) {
    if (input.passPressed) {
      doPass(state, ctrl, bestPassTarget(state, ctrl));
      input.passPressed = false;
    }
    if (input.shootReleased) {
      doShoot(state, ctrl, Math.max(0.25, state.charging));
      state.charging = 0;
      input.shootReleased = false;
    }
    if (input.mousePass) {
      // Click beyond the ball: pass toward the click point's nearest mate.
      const mates = state.players.filter((p) => p.teamId === ctrl.teamId && p !== ctrl);
      let best = mates[0];
      let bestD = Infinity;
      for (const m of mates) {
        const d = dist(m.x, m.y, input.mousePass.x, input.mousePass.y);
        if (d < bestD) {
          bestD = d;
          best = m;
        }
      }
      doPass(state, ctrl, best);
      input.mousePass = null;
    }
  }
}

function updateAiPlayers(state, dt) {
  state.aiTimer -= dt;
  const decide = state.aiTimer <= 0;
  if (decide) state.aiTimer = 0.12;
  const ctx = { ball: state.ball, carrier: state.carrier, players: state.players, time: state.time, lastPassAt: state.lastPassAt };
  for (const p of state.players) {
    const isHuman = p === state.controlled && !state.demo;
    if (isHuman) continue;
    if (decide || !p.aiDecision) {
      p.aiDecision = decideAi(p, ctx, dt);
    }
    const action = applyDecision(p, p.aiDecision, dt);
    if (action === 'pass' && state.carrier === p) {
      const target = p.aiDecision.target || bestPassTarget(state, p);
      doPass(state, p, target);
      p.aiDecision = null;
    } else if (action === 'shoot' && state.carrier === p) {
      doShoot(state, p, p.aiDecision.power ?? 0.7, p.aiDecision.aim);
      p.aiDecision = null;
    } else if (action === 'dribble' && state.carrier === p) {
      // Nudge the ball along while dribbling.
      state.ball.vx = Math.cos(p.face) * DRIBBLE_KICK;
      state.ball.vy = Math.sin(p.face) * DRIBBLE_KICK;
    }
    // AI stamina: sprinting drains, walking regens.
    const sprinting = p.aiDecision && p.aiDecision.speed >= SPRINT_SPEED;
    p.stamina = sprinting
      ? Math.max(0, p.stamina - STAMINA_DRAIN * dt)
      : Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);
  }
}

function updateCarrier(state, dt) {
  const carrier = state.carrier;
  if (!carrier) return;
  // The ball rides just in front of the carrier.
  const bx = carrier.x + Math.cos(carrier.face) * (PLAYER_R + BALL_R + 2);
  const by = carrier.y + Math.sin(carrier.face) * (PLAYER_R + BALL_R + 2);
  state.ball.x = bx;
  state.ball.y = by;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
}

function updateBallAndPossession(state, dt) {
  if (state.carrier) return;
  const result = stepBall(state.ball, dt, (kind) => {
    if (kind === 'wall' || kind === 'post') {
      state.sounds.bounce();
      state.ball.kind = 'loose';
    }
  });
  if (result === 'goal-left' || result === 'goal-right') {
    onGoal(state, result === 'goal-left' ? 'biru' : 'merah');
    return;
  }
  if ((result === 'bounce' || result === 'post') && state.shotInFlight) {
    state.shotLog.push({ outcome: result, team: state.shotInFlight.team, clock: state.clock });
    state.shotInFlight = null;
  }
  // Possession: the nearest player in reach traps a loose ball. A fast SHOT
  // is hard to trap — a rocket only stops if it is right at your feet — but
  // a pass is meant to be received, so it traps at normal reach.
  const ballSpeed = Math.hypot(state.ball.vx, state.ball.vy);
  const reach = state.ball.kind === 'shot' && ballSpeed > 400 ? 16 : PLAYER_R + BALL_R + 8;
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    // The kicker cannot catch his own kick while it is still at his feet:
    // without this, a hard shot is re-trapped by its shooter on the next
    // frame, before it has travelled beyond trap reach. The grace lasts
    // 0.35 s — after that he may win the ball back like anyone else, so a
    // loose ball can never sit untrapped beside its kicker.
    if (p === state.ball.lastKicker && state.time - (state.ball.kickAt || 0) < 0.35) continue;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best && bestD < reach) {
    if (tryTrap(best, state.ball)) {
      state.ball.kind = 'held';
      if (state.shotInFlight) {
        state.shotLog.push({ outcome: `saved:${best.name}`, team: state.shotInFlight.team, clock: state.clock });
        state.shotInFlight = null;
      }
      const prev = state.carrier;
      state.carrier = best;
      if (prev && prev.teamId !== best.teamId) state.stats.tackles++;
    }
  } else if (state.shotInFlight && Math.hypot(state.ball.vx, state.ball.vy) < 8) {
    state.shotLog.push({ outcome: 'died', team: state.shotInFlight.team, clock: state.clock });
    state.shotInFlight = null;
  }
}

function onGoal(state, scoringTeamId) {
  if (state.shotInFlight) {
    state.shotLog.push({ outcome: 'goal', team: state.shotInFlight.team, clock: state.clock });
    state.shotInFlight = null;
  }
  const scorer = state.carrier || state.players.find((p) => p.teamId === scoringTeamId && p.slot === 1);
  state.score[scoringTeamId]++;
  state.lastScorer = scorer;
  state.goals.push({ team: scoringTeamId, clock: state.clock, scorer: scorer ? scorer.name : '?' });
  state.excitement = 1;
  state.sounds.goalHorn();
  spawnConfetti(state, scoringTeamId);
  state.carrier = null;
  setPhase(state, 'goal');
}

function spawnConfetti(state, teamId) {
  const goal = goalCentre(TEAMS[teamId]);
  const colors = teamId === 'merah' ? ['#e63329', '#ffd76a', '#ffffff'] : ['#2563eb', '#ffd76a', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: goal.x + (state.rng() - 0.5) * 120,
      y: goal.y + (state.rng() - 0.5) * 160,
      vx: (state.rng() - 0.5) * 160,
      vy: -40 - state.rng() * 160,
      color: colors[Math.floor(state.rng() * colors.length)],
      life: 2.2,
    });
  }
}

function updateConfetti(state, dt) {
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 260 * dt;
    c.life -= dt;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < 740);
}

function celebrateUpdate(state, dt) {
  // Scorer runs to the corner, teammates chase, crowd bounces.
  const scorer = state.lastScorer;
  if (scorer) {
    const corner = { x: scorer.team.attacks > 0 ? PITCH.x + PITCH.w - 60 : PITCH.x + 60, y: PITCH.y + 60 };
    movePlayerToward(scorer, corner.x, corner.y, SPRINT_SPEED, dt);
  }
  for (const p of state.players) {
    if (p === scorer) continue;
    if (p.teamId === state.lastScorer.teamId) {
      movePlayerToward(p, scorer.x, scorer.y, WALK_SPEED, dt);
    }
  }
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = PITCH.y + PITCH.h / 2;
}

function autoSwitchControl(state) {
  if (state.demo) {
    // In demo mode the "controlled" player is just whoever has the ball's mate.
    if (state.carrier && state.carrier.teamId === 'merah') state.controlled = state.carrier;
    return;
  }
  if (state.carrier && state.carrier.teamId === 'merah') {
    state.controlled = state.carrier;
    return;
  }
  if (!state.carrier) {
    // Defending / loose ball: control the red player nearest the ball.
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.teamId !== 'merah' || p.slot === 0) continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) state.controlled = best;
  }
}

// ---- Staged states for screenshots (real renders of the game code) --------
// `shot` presets place the match in a photogenic, deterministic state.
export function applyShotPreset(state, shot) {
  if (shot === 'cover') {
    startMatch(state);
    setPhase(state, 'play');
    state.clock = 72; // 01:12
    state.score = { merah: 1, biru: 0 };
    // Mid-attack: red winger dribbling toward the blue goal, blue pressing.
    const red = state.players.filter((p) => p.teamId === 'merah');
    const blue = state.players.filter((p) => p.teamId === 'biru');
    red[0].x = PITCH.x + 60; red[0].y = PITCH.y + PITCH.h / 2; // keeper
    red[1].x = PITCH.x + PITCH.w * 0.62; red[1].y = PITCH.y + PITCH.h * 0.42; red[1].face = 0;
    red[2].x = PITCH.x + PITCH.w * 0.45; red[2].y = PITCH.y + PITCH.h * 0.78;
    blue[0].x = PITCH.x + PITCH.w - 60; blue[0].y = PITCH.y + PITCH.h / 2; // keeper
    blue[1].x = PITCH.x + PITCH.w * 0.72; blue[1].y = PITCH.y + PITCH.h * 0.55; blue[1].face = Math.PI;
    blue[2].x = PITCH.x + PITCH.w * 0.52; blue[2].y = PITCH.y + PITCH.h * 0.3;
    state.controlled = red[1];
    state.carrier = red[1];
    state.ball.x = red[1].x + 22;
    state.ball.y = red[1].y + 4;
    state.excitement = 0.55;
    return;
  }
  if (shot === 'shoot') {
    startMatch(state);
    setPhase(state, 'play');
    state.clock = 96; // 01:36
    state.score = { merah: 1, biru: 1 };
    const red = state.players.filter((p) => p.teamId === 'merah');
    const blue = state.players.filter((p) => p.teamId === 'biru');
    red[0].x = PITCH.x + 60; red[0].y = PITCH.y + PITCH.h / 2;
    red[1].x = PITCH.x + PITCH.w * 0.78; red[1].y = PITCH.y + PITCH.h * 0.5; red[1].face = 0;
    red[2].x = PITCH.x + PITCH.w * 0.6; red[2].y = PITCH.y + PITCH.h * 0.72;
    blue[0].x = PITCH.x + PITCH.w - 30; blue[0].y = PITCH.y + PITCH.h * 0.58; blue[0].face = Math.PI;
    blue[1].x = PITCH.x + PITCH.w * 0.82; blue[1].y = PITCH.y + PITCH.h * 0.3; blue[1].face = Math.PI;
    blue[2].x = PITCH.x + PITCH.w * 0.66; blue[2].y = PITCH.y + PITCH.h * 0.62;
    state.controlled = red[1];
    state.carrier = null;
    // A rising shot already on its way to the top corner.
    state.ball.x = PITCH.x + PITCH.w * 0.84;
    state.ball.y = PITCH.y + PITCH.h * 0.42;
    state.ball.z = 26;
    state.ball.vx = 640;
    state.ball.vy = -70;
    state.ball.vz = 160;
    state.charging = 0.9;
    state.excitement = 0.8;
    return;
  }
  if (shot === 'celebrate') {
    startMatch(state);
    state.score = { merah: 2, biru: 1 };
    state.clock = 105;
    const scorer = state.players.find((p) => p.teamId === 'merah' && p.slot === 1);
    state.lastScorer = scorer;
    scorer.x = PITCH.x + PITCH.w - 90;
    scorer.y = PITCH.y + 90;
    const mates = state.players.filter((p) => p.teamId === 'merah' && p !== scorer);
    mates[0].x = PITCH.x + 90; mates[0].y = PITCH.y + PITCH.h / 2;
    mates[1].x = PITCH.x + PITCH.w - 200; mates[1].y = PITCH.y + 160;
    const blue = state.players.filter((p) => p.teamId === 'biru');
    blue[0].x = PITCH.x + PITCH.w - 40; blue[0].y = PITCH.y + PITCH.h / 2;
    blue[1].x = PITCH.x + PITCH.w * 0.6; blue[1].y = PITCH.y + PITCH.h * 0.7;
    blue[2].x = PITCH.x + PITCH.w * 0.5; blue[2].y = PITCH.y + PITCH.h * 0.3;
    state.controlled = scorer;
    state.excitement = 1;
    spawnConfetti(state, 'merah');
    setPhase(state, 'goal');
    state.phaseTime = 0.9;
    return;
  }
  if (shot === 'fulltime') {
    startMatch(state);
    state.score = { merah: 3, biru: 2 };
    state.clock = MATCH_SECONDS;
    setPhase(state, 'fulltime');
    return;
  }
}
