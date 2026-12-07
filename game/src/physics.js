// Derby Kampung — physics.js
// Ball and player movement: friction, fence bounces, goal-mouth openings,
// dribbling and shot height. One job: how things move.

import {
  BALL_FRICTION,
  BALL_R,
  BALL_WALL_BOUNCE,
  GOAL_DEPTH,
  GOAL_MOUTH,
  PITCH,
  PLAYER_R,
} from './config.js';

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function goalMouth() {
  const cy = PITCH.y + PITCH.h / 2;
  return { top: cy - GOAL_MOUTH / 2, bottom: cy + GOAL_MOUTH / 2, cy };
}

// Step the ball one frame. Returns 'goal-left' | 'goal-right' when the ball
// crosses a goal line inside the mouth, 'bounce' when it hits the fence,
// 'post' when it clips a goal post, or null.
export function stepBall(ball, dt, onBounce) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Height (for rising shots): gravity pulls z back to 0.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 520 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
      if (Math.abs(ball.vx) + Math.abs(ball.vy) > 300 && onBounce) onBounce('land');
    }
  }
  const damp = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const mouth = goalMouth();
  const left = PITCH.x;
  const right = PITCH.x + PITCH.w;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.h;

  // Goal detection first: the ball may cross the line inside the mouth.
  if (ball.x - BALL_R <= left - GOAL_DEPTH && ball.y > mouth.top && ball.y < mouth.bottom) {
    return 'goal-left';
  }
  if (ball.x + BALL_R >= right + GOAL_DEPTH && ball.y > mouth.top && ball.y < mouth.bottom) {
    return 'goal-right';
  }

  // Fence: the pitch is walled, so the ball bounces — except through the mouths.
  const inMouthY = ball.y > mouth.top + 2 && ball.y < mouth.bottom - 2;
  if (ball.x - BALL_R < left) {
    if (inMouthY && ball.x - BALL_R > left - GOAL_DEPTH) {
      // Inside the net channel: let it travel to the back of the net.
    } else if (Math.abs(ball.y - mouth.top) < BALL_R + 4 || Math.abs(ball.y - mouth.bottom) < BALL_R + 4) {
      ball.x = left + BALL_R;
      ball.vx = Math.abs(ball.vx) * BALL_WALL_BOUNCE;
      if (onBounce) onBounce('post');
      return 'post';
    } else {
      ball.x = left + BALL_R;
      ball.vx = Math.abs(ball.vx) * BALL_WALL_BOUNCE;
      if (onBounce) onBounce('wall');
      return 'bounce';
    }
  }
  if (ball.x + BALL_R > right) {
    if (inMouthY && ball.x + BALL_R < right + GOAL_DEPTH) {
      // Inside the net channel.
    } else if (Math.abs(ball.y - mouth.top) < BALL_R + 4 || Math.abs(ball.y - mouth.bottom) < BALL_R + 4) {
      ball.x = right - BALL_R;
      ball.vx = -Math.abs(ball.vx) * BALL_WALL_BOUNCE;
      if (onBounce) onBounce('post');
      return 'post';
    } else {
      ball.x = right - BALL_R;
      ball.vx = -Math.abs(ball.vx) * BALL_WALL_BOUNCE;
      if (onBounce) onBounce('wall');
      return 'bounce';
    }
  }
  if (ball.y - BALL_R < top) {
    ball.y = top + BALL_R;
    ball.vy = Math.abs(ball.vy) * BALL_WALL_BOUNCE;
    if (onBounce) onBounce('wall');
    return 'bounce';
  }
  if (ball.y + BALL_R > bottom) {
    ball.y = bottom - BALL_R;
    ball.vy = -Math.abs(ball.vy) * BALL_WALL_BOUNCE;
    if (onBounce) onBounce('wall');
    return 'bounce';
  }
  return null;
}

// Move a player toward (tx, ty) at the given speed, clamped inside the pitch
// (keepers may step a little into their net channel).
export function movePlayerToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return;
  const step = Math.min(d, speed * dt);
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  p.face = Math.atan2(dy, dx);
  const m = PLAYER_R;
  p.x = clamp(p.x, PITCH.x - GOAL_DEPTH + m, PITCH.x + PITCH.w + GOAL_DEPTH - m);
  p.y = clamp(p.y, PITCH.y + m, PITCH.y + PITCH.h - m);
}

// Push two overlapping players apart so they cannot stand inside each other.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// A player traps a loose ball that rolls within reach (a rising ball can
// still be caught while it is low enough to reach).
export function tryTrap(player, ball) {
  if (ball.z > 40) return false;
  if (dist(player.x, player.y, ball.x, ball.y) < PLAYER_R + BALL_R + 6) {
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
    ball.x = player.x + Math.cos(player.face) * (PLAYER_R + BALL_R + 1);
    ball.y = player.y + Math.sin(player.face) * (PLAYER_R + BALL_R + 1);
    return true;
  }
  return false;
}
