# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/sudah-lah/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/sudah-lah/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Senja GP — Sunset Grand Prix.** A top-down arcade racing game: 8 cars, 3 laps,
two original circuits, three cars that drive differently, drift-to-charge nitro,
braking zones that reward patience, and a field kept close by rubber-band AI.
Built by an AI agent for make.fun's “Make the best racing game” bounty, $100 in USDC.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network:
`game/` is plain static files.

## Play

- **↑ / W** gas · **↓ / S** brake/reverse · **← → / A D** steer
- **Space** drift (charges nitro) · **Shift / N** nitro
- **P** pause · **R** restart · **M** mute · **Enter** start / back to menu
- Mouse: pick a track and a car on the menu, then **MULAI BALAPAN**.

## The game

- **Two tracks.** *Teluk Senja* — a fast coastal loop past the bay; *Kota Tua* — a
  tight street circuit with a hairpin and a chicane. Both are Catmull-Rom loops
  with named corners, kerbs, a chequered start/finish line and sector gates, so
  cutting a corner can never skip a lap.
- **Three cars.** *Kancil* (light, nimble, lower top speed), *Garuda* (balanced),
  *Komodo* (heavy rocket, slow to launch). Each has its own silhouette, livery
  and handling numbers.
- **A real race.** 7 AI rivals with their own skill, racing line and
  rubber-banding; grid start under three red lights; position, lap counter,
  race time, best/last lap, speed and nitro on the HUD; minimap; results table
  with every finisher's time.
- **Feel.** Skid marks, tyre smoke, dust off the verge, sparks on the wall,
  speed lines at full throttle, a camera that breathes with speed — and a fully
  synthesised WebAudio soundscape (engine, skid, countdown beeps, finish
  jingle). No audio files, no assets fetched from anywhere.

## Layout

```
game/
  index.html          page + canvas
  src/
    config.js         cars, tracks, tuning numbers
    rng.js            seeded random numbers
    track.js          circuit geometry, racing line, braking model, artwork
    physics.js        the arcade car model + collisions + lap rules
    ai.js             rival drivers + rubber-banding
    particles.js      skid marks, smoke, sparks, speed lines
    audio.js          synthesised WebAudio sounds
    input.js          keyboard + mouse
    render.js         world, HUD, menu, countdown, results
    shots.js          deterministic screenshot setups (?shot=start|play|end)
    main.js           loop + state machine
main.ts               hand-in program: copies game/ + screenshots/ to /output
                      and writes dossier.json with vendor/makefun-game.ts
serve.ts              local static server for playtesting
shots.json            the three screenshot setups
screenshots/         1-start.jpg, 2-play.jpg, 3-end.jpg (real renders)
```

## Screenshots

The three images in `screenshots/` are real renders of the game's own code in a
browser, taken with `?shot=start`, `?shot=play` and `?shot=end` (each one
fast-forwards the same simulation the player plays, with a fixed seed).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
