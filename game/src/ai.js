// Derby Kampung — ai.js
// Team brains: how the outfield players and the keeper decide where to run,
// when to pass and when to shoot. One job: decisions. Movement stays in physics.js.

import {
  AI_PASS_COOLDOWN,
  AI_PASS_PRESSURE,
  AI_SHOOT_RANGE,
  GOAL_DEPTH,
  KEEPER_LINE,
  PITCH,
  SPRINT_SPEED,
  WALK_SPEED,
} from './config.js';
import { dist, goalMouth, movePlayerToward } from './physics.js';

export function goalCentre(team) {
  const mouth = goalMouth();
  // The goal a team attacks: merah attacks +x (right), biru attacks -x (left).
  const x = team.attacks > 0 ? PITCH.x + PITCH.w : PITCH.x;
  return { x, y: mouth.cy };
}

export function ownGoalCentre(team) {
  const mouth = goalMouth();
  const x = team.attacks > 0 ? PITCH.x : PITCH.x + PITCH.w;
  return { x, y: mouth.cy };
}

// Where a player should stand when their team does NOT have the ball.
export function supportSpot(player, ball, team, mates) {
  const idx = player.slot; // 0 = keeper, 1/2 = wingers
  if (idx === 0) {
    const g = ownGoalCentre(team);
    const dir = team.attacks > 0 ? 1 : -1;
    return { x: g.x + dir * KEEPER_LINE, y: clampY(ball.y * 0.55 + g.y * 0.45) };
  }
  // Wingers: one goal-side of the ball, one in space up the pitch — but
  // never standing on the shooting lane, or the ball carrier's shot dies
  // on their own teammate's feet. Each winger holds a lane offset from the
  // straight line between the ball and the goal they attack.
  const up = team.attacks > 0 ? 1 : -1;
  const behind = ball.x - up * 130;
  const ahead = ball.x + up * 190;
  const x = idx === 1 ? behind : ahead;
  const target = goalCentre(team);
  const t = Math.abs(target.x - ball.x) > 1 ? (x - ball.x) / (target.x - ball.x) : 0;
  const lineY = ball.y + (target.y - ball.y) * t;
  const off = idx === 1 ? -80 : 80;
  return { x: clampX(x), y: clampY(lineY + off) };
}

function clampX(x) {
  return Math.max(PITCH.x + 20, Math.min(PITCH.x + PITCH.w - 20, x));
}
function clampY(y) {
  return Math.max(PITCH.y + 24, Math.min(PITCH.y + PITCH.h - 24, y));
}

// Decide one AI player's movement + actions for this tick.
// `ctx` carries the match state the AI may read: ball, players, teams, carrier.
export function decideAi(player, ctx, dt) {
  const { ball, carrier, players } = ctx;
  const team = player.team;
  const mates = players.filter((p) => p.teamId === player.teamId && p !== player);
  const foes = players.filter((p) => p.teamId !== player.teamId);
  const nearestFoe = foes.reduce((best, f) => {
    const d = dist(f.x, f.y, player.x, player.y);
    return !best || d < best.d ? { f, d } : best;
  }, null);

  const hasBall = carrier === player;
  const myTeamHasBall = carrier && carrier.teamId === player.teamId;

  // A pass is in flight and nobody owns the ball: the teammate it is meant
  // for runs to meet it instead of watching it roll to the fence.
  if (!carrier && ball.kind === 'pass' && player.slot !== 0) {
    const ix = ball.x + ball.vx * 0.3;
    const iy = ball.y + ball.vy * 0.3;
    const myD = dist(player.x, player.y, ix, iy);
    const mateD = Math.min(
      ...mates.filter((m) => m.slot !== 0).map((m) => dist(m.x, m.y, ix, iy)),
      Infinity,
    );
    if (myD <= mateD) {
      return { move: { x: clampX(ix), y: clampY(iy) }, speed: SPRINT_SPEED, action: 'none' };
    }
  }

  if (player.slot === 0) {
    // ---- Keeper: guard the line, rush a close loose ball, smother shots. ----
    const g = ownGoalCentre(team);
    const dir = team.attacks > 0 ? 1 : -1;
    const ballDist = dist(ball.x, ball.y, g.x, g.y);
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const shotComing =
      ballSpeed > 380 &&
      ((dir > 0 && ball.vx < 0) || (dir < 0 && ball.vx > 0)) &&
      ballDist < 520;
    if (hasBall) {
      // Hold briefly, then distribute to the most open winger.
      if (ctx.time - ctx.lastPassAt > AI_PASS_COOLDOWN) {
        return { action: 'pass', speed: WALK_SPEED };
      }
      const g = ownGoalCentre(team);
      const dir = team.attacks > 0 ? 1 : -1;
      return { move: { x: g.x + dir * KEEPER_LINE, y: clampY(ball.y * 0.55 + g.y * 0.45) }, speed: WALK_SPEED, action: 'none' };
    }
    if (shotComing) {
      // Reaction time: the keeper is human and needs a beat to read the shot.
      if (!player.shotSeenAt) player.shotSeenAt = ctx.time;
      if (ctx.time - player.shotSeenAt < 0.45) {
        const guardY = clampY(ball.y * 0.55 + g.y * 0.45);
        return { move: { x: g.x + dir * KEEPER_LINE, y: guardY }, speed: WALK_SPEED, action: 'none' };
      }
      // Then shuffle across the line to where the ball will cross it.
      // The keeper stays near the line (max 90px out) — he dives, he does
      // not charge halfway up the pitch to smother every shot.
      let ty = ball.y;
      if (Math.abs(ball.vx) > 50) {
        const t = (g.x - ball.x) / ball.vx;
        if (t > 0 && t < 1.2) ty = clampY(ball.y + ball.vy * t);
      }
      const cx = g.x + dir * Math.min(90, Math.abs(ball.x - g.x));
      return { move: { x: cx, y: ty }, speed: 180, action: 'none' };
    }
    if (ballDist < 170 && !carrier) {
      // Rush a close loose ball.
      return { move: { x: ball.x, y: ball.y }, speed: SPRINT_SPEED, action: 'none' };
    }
    player.shotSeenAt = 0;
    const guardY = clampY(ball.y * 0.55 + g.y * 0.45);
    return { move: { x: g.x + dir * KEEPER_LINE, y: guardY }, speed: WALK_SPEED, action: 'none' };
  }

  if (hasBall) {
    // ---- Ball carrier: dribble up the pitch, pass under pressure, shoot in range. ----
    const target = goalCentre(team);
    const dGoal = dist(player.x, player.y, target.x, target.y);
    const pressured = nearestFoe && nearestFoe.d < AI_PASS_PRESSURE;
    if (dGoal < AI_SHOOT_RANGE) {
      // Aim at the far corner from the keeper.
      const mouth = goalMouth();
      const keeper = foes.find((f) => f.slot === 0);
      const aimY =
        keeper && keeper.y < mouth.cy ? mouth.bottom - 10 : mouth.top + 10;
      // Shooters are human: aim wobbles, and a wobbled shot can kiss the post.
      const wobble = (Math.random() * 2 - 1) * 26;
      return { action: 'shoot', aim: { x: target.x, y: aimY + wobble }, power: 0.65 + Math.min(0.35, (AI_SHOOT_RANGE - dGoal) / AI_SHOOT_RANGE) };
    }
    if (pressured && ctx.time - ctx.lastPassAt > AI_PASS_COOLDOWN && mates.length > 0) {
      // Pass to the mate with the most space — but only if someone is open.
      let bestMate = null;
      let bestScore = -Infinity;
      for (const m of mates) {
        const foeD = Math.min(...foes.map((f) => dist(f.x, f.y, m.x, m.y)));
        if (foeD < 110) continue; // marked: not a useful outlet
        const forward = (m.x - player.x) * team.attacks;
        const score = foeD + forward * 0.4;
        if (score > bestScore) {
          bestScore = score;
          bestMate = m;
        }
      }
      if (bestMate) {
        return { action: 'pass', target: bestMate, speed: WALK_SPEED };
      }
      // No open mate: shield and dribble away from the press instead.
    }
    // Dribble: toward goal, steering around the nearest defender.
    let tx = target.x;
    let ty = target.y;
    if (nearestFoe && nearestFoe.d < 110) {
      const away = player.y < nearestFoe.f.y ? -1 : 1;
      ty = clampY(player.y + away * 130);
      tx = player.x + team.attacks * 160;
    }
    return { move: { x: clampX(tx), y: clampY(ty) }, speed: SPRINT_SPEED, action: 'dribble' };
  }

  if (myTeamHasBall) {
    // ---- Support run: get open, ahead of the ball if possible. ----
    const spot = supportSpot(player, ball, team, mates);
    return { move: spot, speed: WALK_SPEED, action: 'none' };
  }

  // ---- Defending: closest outfielder presses the carrier, the other covers. ----
  const carrierPos = carrier ? { x: carrier.x, y: carrier.y } : { x: ball.x, y: ball.y };
  const myDist = dist(player.x, player.y, carrierPos.x, carrierPos.y);
  const mateDist = Math.min(...mates.filter((m) => m.slot !== 0).map((m) => dist(m.x, m.y, carrierPos.x, carrierPos.y)));
  if (myDist <= mateDist) {
    // Press: run straight at the ball carrier (or the loose ball). Aiming
    // past the ball toward our own goal made two pressers run into each
    // other and stall around a loose ball.
    return { move: { x: carrierPos.x, y: carrierPos.y }, speed: SPRINT_SPEED, action: 'none' };
  }
  // Cover: drop between the ball and our goal — a step off the direct
  // shooting lane, so a well-placed shot can beat the cover as well as the
  // keeper instead of dying on a defender's feet every time.
  const g = ownGoalCentre(team);
  const cx = ball.x + (g.x - ball.x) * 0.35;
  const cy = ball.y + (g.y - ball.y) * 0.35;
  const dx = g.x - ball.x;
  const dy = g.y - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  const side = player.slot === 1 ? 1 : -1;
  const ox = (-dy / len) * 48 * side;
  const oy = (dx / len) * 48 * side;
  return { move: { x: clampX(cx + ox), y: clampY(cy + oy) }, speed: WALK_SPEED, action: 'none' };
}

// Apply an AI decision: move the player and return any action to perform.
export function applyDecision(player, decision, dt) {
  if (decision.move) {
    movePlayerToward(player, decision.move.x, decision.move.y, decision.speed, dt);
  }
  return decision.action || 'none';
}
