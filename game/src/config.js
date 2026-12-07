// Derby Kampung — config.js
// All tuning constants and team definitions for the 3v3 street futsal match.
// One job: numbers and names. No drawing, no logic.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Playable pitch rectangle (inside the fence). Goals sit on the left/right edges.
export const PITCH = { x: 96, y: 150, w: 1088, h: 440 };
export const GOAL_MOUTH = 150; // goal opening height, px
export const GOAL_DEPTH = 30; // net depth behind the goal line, px

// Match length in real seconds (the clock shows it as a full match).
export const MATCH_SECONDS = 120;

// Player tuning.
export const PLAYER_R = 13;
export const WALK_SPEED = 215;
export const SPRINT_SPEED = 315;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 26; // per second while sprinting
export const STAMINA_REGEN = 14; // per second while not sprinting
export const STAMINA_TIRED_BELOW = 25; // below this, sprint is refused

// Ball tuning.
export const BALL_R = 7;
export const BALL_FRICTION = 0.42; // per-second exponential damping of velocity
export const BALL_WALL_BOUNCE = 0.62;
export const PASS_SPEED = 430;
export const SHOT_SPEED_MIN = 560;
export const SHOT_SPEED_MAX = 950;
export const SHOT_CHARGE_TIME = 0.9; // seconds of holding shoot to reach full power
export const DRIBBLE_KICK = 260; // small nudge a carrier gives the ball each step

// AI tuning.
export const AI_REACT = 0.12; // seconds between AI decisions
export const AI_SHOOT_RANGE = 420; // px from goal centre where AI starts shooting
export const AI_PASS_PRESSURE = 70; // px: nearest opponent closer than this triggers a pass
export const AI_PASS_COOLDOWN = 1.1; // seconds between AI passes (stops pass ping-pong)
export const KEEPER_LINE = 26; // px in front of the goal line the keeper guards

// Crowd.
export const CROWD_COUNT = 132;

// Teams: Kampung Merah (the player, attacks right) vs Biru Kota (attacks left).
export const TEAMS = {
  merah: {
    id: 'merah',
    name: 'MERAH',
    fullName: 'Kampung Merah',
    shirt: '#e63329',
    shirtDark: '#a81f18',
    shorts: '#ffffff',
    skin: ['#8d5524', '#c68642', '#6b4423'],
    attacks: 1, // +x direction
  },
  biru: {
    id: 'biru',
    name: 'BIRU',
    fullName: 'Biru Kota',
    shirt: '#2563eb',
    shirtDark: '#1a41a0',
    shorts: '#0f172a',
    skin: ['#f1c27d', '#8d5524', '#e0ac69'],
    attacks: -1,
  },
};

// Player names (original, invented for this game).
export const SQUADS = {
  merah: ['Bagas', 'Rian', 'Dimas'],
  biru: ['Fajar', 'Ilham', 'Tegar'],
};

// Formation offsets relative to the team's own goal, in pitch fractions.
export const FORMATION = [
  { x: 0.1, y: 0.5 }, // keeper
  { x: 0.38, y: 0.28 }, // winger
  { x: 0.38, y: 0.72 }, // winger
];
