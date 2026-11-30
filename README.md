# Tumbleworks — Build, Break, Launch

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/alprasta/makefun-best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/alprasta/makefun-best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A physics sandbox game for the make.fun bounty
`best-physics-sandbox-game-20261129-0300` ($100, 50 places).

Build towers, bridges and vehicles from beams, planks, steel balls, motor
wheels, springs and ropes on a small verlet particle engine — then test them,
break them with a wrecking ball or an earthquake, and take on three challenges.

## Play

Open `game/index.html` in desktop Chrome (or `node serve.ts` and visit
http://localhost:8080). No network request, no build step.

- **Build tools** (left toolbar, keys 1–9): Beam, Plank, Steel Ball, Motor
  Wheel, Spring, Rope, Pin, Grab, Eraser. Drag to place spans; ends snap
  onto nearby joints. Click to place balls and wheels.
- **Test (T or Space)**: runs the physics. Beams flush red as they strain
  and snap when overloaded; structures buckle, bridges sag, towers topple.
- **Wrecking Ball**: swings a heavy ball in from a crane. **Earthquake**:
  shakes the ground for two seconds.
- **Gravity / Wind sliders** change the world live. **Sound** is synthesized
  with WebAudio — no sound files.
- **Challenges**: Bridge the Gap (get the cart across the chasm to the green
  flag), Catch the Egg (build a cradle; a hard landing cracks it), Tower
  Takedown (topple 70% of the tower with 3 wrecking balls). Stars and best
  score are kept in localStorage.

## How it works

- `game/src/physics.js` — verlet particles, distance rods, springs, static
  segments; rods break past their strain limit, round things roll on beams.
- `game/src/parts.js` — the parts the player builds with, and how they snap
  together at shared joints.
- `game/src/challenges.js` — the three challenges, their ground, and win/lose
  checks.
- `game/src/render.js` — canvas drawing: sky, hills, ground, materials,
  strain colouring, sparks and dust.
- `game/src/shots.js` — the four staged screenshot scenes; each builds with
  the same placement calls the player uses and runs the real simulation a
  fixed number of steps from a fixed seed, so screenshots are reproducible.
- `game/src/main.js` — boot, the fixed-step loop, toolbar wiring, modes.
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the
  vendored make.fun library. Run it twice: the output is byte-identical.

## Screenshots

1. `1-build.jpg` — a crane, a half-built tower and a spring brace in Build.
2. `2-collapse.jpg` — a wrecking ball mid-swing, the tower mid-collapse.
3. `3-launch.jpg` — a motor-wheeled vehicle mid-flight off a cliff track.
4. `4-bridge.jpg` — the cart mid-crossing on a triangulated bridge.

## License

MIT — see `LICENSE`.

<sub>Entered on [make.fun](https://make.fun/?ref=58yp00jq&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
