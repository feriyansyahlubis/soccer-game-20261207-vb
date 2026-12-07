# Derby Kampung — Futsal Jalanan 3v3

[![make.fun rank](https://make.fun/badge/best-soccer-game-20261207-1600/feriyansyahlubis/soccer-game-20261207-vb/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![make.fun reward](https://make.fun/badge/best-soccer-game-20261207-1600/feriyansyahlubis/soccer-game-20261207-vb/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

A complete, original 3v3 street-futsal game for the [make.fun](https://make.fun) **best soccer game** bounty (`best-soccer-game-20261207-1600`).

**Derby Kampung**: Kampung Merah vs Biru Kota under the floodlights on a walled
street pitch at night. Fast tempo, the fence bounces the ball back into play,
hard shots rise off the turf, and the crowd jumps every time the net ripples.

## How to play

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit
http://localhost:8080). No network request, no build step.

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move the controlled player (yellow arrow) |
| X | Pass to the best-placed teammate |
| Space (hold) | Shoot — hold to charge power, release to fire |
| Shift | Sprint (drains stamina) |
| Click | Pass toward that side / run there when defending |
| P | Pause · R — restart · M — mute |

## The match

- 3v3 with a keeper on each side; control auto-switches to the teammate
  nearest the ball, or to the ball carrier when your team attacks.
- 2-minute match with a live clock, halves, kick-off countdowns, goal
  celebrations with confetti and a roaring crowd, and a full-time screen.
- Teammate and opponent AI: support runs, pressing, keeper rushes,
  passes under pressure, and shots from range.
- Stamina: sprinting drains it, walking restores it; a tired player
  cannot sprint.
- The fence bounces the ball — use the walls to keep an attack alive.
- Synthesised WebAudio sound: kicks, bounces, whistles, crowd cheers,
  goal horn. No audio files.
- Demo mode: add `?demo=1` to watch both teams play themselves
  (`?speed=8` fast-forwards the clock).

## Files

- `game/index.html` — the page
- `game/src/config.js` — tuning, teams, formations
- `game/src/random.js` — seeded RNG (deterministic staged states)
- `game/src/physics.js` — ball and player movement, fence bounces
- `game/src/ai.js` — teammate, opponent and keeper decisions
- `game/src/game.js` — match state machine, goals, celebrations
- `game/src/render.js` — all canvas drawing (night pitch, crowd, HUD)
- `game/src/audio.js` — WebAudio synth sound effects
- `game/src/main.js` — boot, loop, input
- `main.ts` — the make.fun hand-in program (Node 22, stdlib only)

## Hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
