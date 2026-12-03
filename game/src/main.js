// Senja GP — main.js
// One job: the game loop and the state machine. Menu, countdown,
// racing, pause and results all live here, with the sound synth
// and the camera that follows the player's car.

import { TRACKS, CARS, AI_DRIVERS, RACE, UI } from "./config.js";
import {
  sampleTrack,
  createCar,
  updateCar,
  aiControl,
  resolveCollisions,
  rankCars,
  formatTime,
} from "./physics.js";
import { createInput } from "./input.js";
import { makeRng, clamp } from "./random.js";
import {
  drawWorld,
  drawHud,
  drawMenu,
  drawCountdown,
  drawPaused,
  drawResults,
} from "./render.js";

// ---------------------------------------------------------------------------
// Sound: a tiny WebAudio synth. No audio files, no network.
// ---------------------------------------------------------------------------

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 60;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 900;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
    } catch (err) {
      this.ctx = null;
    }
  }

  setEngine(speed, topSpeed, racing) {
    if (!this.ctx || this.muted) return;
    const frac = clamp(Math.abs(speed) / topSpeed, 0, 1);
    this.engineOsc.frequency.value = 55 + frac * 220;
    this.engineGain.gain.value = racing ? 0.03 + frac * 0.035 : 0.0;
  }

  blip(freq, seconds, type, volume) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume || 0.08, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      this.ctx.currentTime + seconds,
    );
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + seconds);
  }

  countLight(n) {
    this.blip(n >= 3 ? 880 : 440, 0.12, "square", 0.06);
  }

  crash() {
    this.blip(90, 0.25, "sawtooth", 0.12);
  }

  finish() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.3, "triangle", 0.1), i * 130);
    });
  }
}

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------

function placeCarAtProgress(car, track, progress) {
  const idx = Math.floor(
    ((progress % track.totalLength) / track.totalLength) * track.count,
  );
  const p = track.samples.points[idx % track.count];
  const angle = p.angle;
  const px = Math.cos(angle);
  const py = Math.sin(angle);
  const side = car.gridSlot % 2 === 0 ? -42 : 42;
  car.x = p.x - py * side;
  car.y = p.y + px * side;
  car.angle = angle;
  car.progress = progress;
  car.lastSample = idx % track.count;
  car.lap = Math.floor(progress / track.totalLength) + 1;
  car.speed = 320 + car.gridSlot * 12;
}

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.input = createInput(canvas);
    this.sound = new SoundEngine();
    this.rng = makeRng((Date.now() % 2147483647) || 7);
    this.state = "menu";
    this.trackIndex = 0;
    this.carIndex = 1;
    this.track = null;
    this.cars = [];
    this.rankedCars = [];
    this.raceTime = 0;
    this.countdownMs = 0;
    this.countdownLights = 0;
    this.particles = [];
    this.camera = { x: 0, y: 0 };
    this.lastTime = 0;
    this.finishedAnnounced = false;
    this.demoAuto = false;
    this.shot = new URLSearchParams(window.location.search).get("shot") || "";
  }

  get trackDef() {
    return TRACKS[this.trackIndex];
  }

  get carDef() {
    return CARS[this.carIndex];
  }

  rankOf(car) {
    const found = this.rankedCars.find((e) => e.car === car);
    return found ? found.rank : this.cars.length;
  }

  startRace() {
    const def = this.trackDef;
    this.track = {
      def,
      samples: sampleTrack(def.controlPoints, 36),
    };
    const cars = [];
    cars.push(
      createCar(this.track.samples, this.carDef, this.carDef.color, "KAMU", true, 0),
    );
    cars[0].dark = this.carDef.dark;
    const shuffled = this.rng.shuffle(AI_DRIVERS.slice());
    for (let i = 0; i < RACE.aiCount; i += 1) {
      const driver = shuffled[i];
      const carDef = CARS[driver.car];
      const car = createCar(
        this.track.samples,
        carDef,
        driver.color,
        driver.name,
        false,
        i + 1,
      );
      car.dark = carDef.dark;
      cars.push(car);
    }
    this.cars = cars;
    this.raceTime = 0;
    this.countdownMs = 0;
    this.countdownLights = 0;
    this.particles = [];
    this.finishedAnnounced = false;
    this.updateRanks();
    this.state = "countdown";
    this.sound.ensure();
  }

  updateRanks() {
    this.rankedCars = rankCars(this.cars);
  }

  updateCamera() {
    const player = this.cars[0];
    const tx = clamp(
      player.x - UI.canvasWidth / 2,
      0,
      4200 - UI.canvasWidth,
    );
    const ty = clamp(
      player.y - UI.canvasHeight / 2,
      0,
      3000 - UI.canvasHeight,
    );
    this.camera.x += (tx - this.camera.x) * 0.12;
    this.camera.y += (ty - this.camera.y) * 0.12;
  }

  spawnParticles(car, dt) {
    if (car.drifting && Math.abs(car.speed) > 200) {
      for (let i = 0; i < 2; i += 1) {
        this.particles.push({
          x: car.x - Math.cos(car.angle) * 22 + this.rng.range(-8, 8),
          y: car.y - Math.sin(car.angle) * 22 + this.rng.range(-8, 8),
          size: this.rng.range(4, 9),
          life: 0.5,
          maxLife: 0.5,
          color: "#cfd2d6",
        });
      }
    }
    if (car.offRoad && Math.abs(car.speed) > 150) {
      this.particles.push({
        x: car.x + this.rng.range(-14, 14),
        y: car.y + this.rng.range(-14, 14),
        size: this.rng.range(5, 10),
        life: 0.4,
        maxLife: 0.4,
        color: "#c9a86a",
      });
    }
    if (car.nitroBoosting) {
      this.particles.push({
        x: car.x - Math.cos(car.angle) * 30,
        y: car.y - Math.sin(car.angle) * 30,
        size: this.rng.range(3, 6),
        life: 0.3,
        maxLife: 0.3,
        color: "#ff9f1c",
      });
    }
    for (const p of this.particles) p.life -= dt;
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  stepRace(dt) {
    this.raceTime += dt;
    const total = this.cars.length;
    this.updateRanks();
    for (const car of this.cars) {
      const rank = this.rankOf(car);
      let control;
      if (car.isPlayer && !this.demoAuto) {
        const axis = this.input.axis();
        control = {
          steer: axis.steer,
          throttle: axis.throttle,
          drift: this.input.isDown("drift"),
          nitro: this.input.isDown("nitro"),
        };
      } else {
        control = aiControl(car, this.track.samples, this.raceTime, rank, total);
      }
      car.nitroBoosting = control.nitro && car.nitro > 0 && car.speed > 60;
      const before = car.speed;
      updateCar(car, this.track.samples, dt, control, this.raceTime);
      if (before - car.speed > 260) this.sound.crash();
      this.spawnParticles(car, dt);
    }
    resolveCollisions(this.cars);
    this.updateRanks();
    const player = this.cars[0];
    this.sound.setEngine(player.speed, player.carDef.topSpeed, true);
    if (player.finished && !this.finishedAnnounced) {
      this.finishedAnnounced = true;
      this.sound.finish();
    }
    if (this.cars.every((c) => c.finished)) {
      this.state = "finished";
      this.sound.setEngine(0, 1, false);
    }
  }

  update(dt) {
    const input = this.input;
    if (input.wasPressed("mute")) {
      this.sound.muted = !this.sound.muted;
    }
    if (this.state === "menu") {
      if (input.wasPressed("carPrev")) {
        this.carIndex = (this.carIndex + CARS.length - 1) % CARS.length;
      }
      if (input.wasPressed("carNext")) {
        this.carIndex = (this.carIndex + 1) % CARS.length;
      }
      if (input.wasPressed("trackPrev") || input.wasPressed("trackNext")) {
        this.trackIndex = (this.trackIndex + 1) % TRACKS.length;
      }
      if (input.mouse.clicked) {
        const m = input.mouse;
        if (m.x > 140 && m.x < 600 && m.y > 240 && m.y < 500) {
          this.trackIndex = (this.trackIndex + 1) % TRACKS.length;
        } else if (m.x > 680 && m.x < 1140 && m.y > 240 && m.y < 500) {
          this.carIndex = (this.carIndex + 1) % CARS.length;
        } else if (m.y > 520 && m.y < 580) {
          this.startRace();
        }
      }
      if (input.wasPressed("confirm")) this.startRace();
      return;
    }
    if (this.state === "countdown") {
      this.countdownMs += dt * 1000;
      const lights = Math.min(3, Math.floor(this.countdownMs / RACE.countdownStepMs) + 1);
      if (lights !== this.countdownLights) {
        this.countdownLights = lights;
        this.sound.countLight(lights);
      }
      if (this.countdownMs >= RACE.countdownStepMs * 3) {
        this.state = "racing";
        this.sound.countLight(4);
      }
      return;
    }
    if (this.state === "racing") {
      if (input.wasPressed("pause")) {
        this.state = "paused";
        return;
      }
      if (input.wasPressed("restart")) {
        this.startRace();
        return;
      }
      this.stepRace(dt);
      return;
    }
    if (this.state === "paused") {
      if (input.wasPressed("pause") || input.wasPressed("confirm")) {
        this.state = "racing";
      }
      if (input.wasPressed("restart")) this.startRace();
      return;
    }
    if (this.state === "finished") {
      if (input.wasPressed("confirm")) {
        this.startRace();
      }
      if (input.wasPressed("restart") || input.wasPressed("back")) {
        this.state = "menu";
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, UI.canvasWidth, UI.canvasHeight);
    if (this.state === "menu") {
      drawMenu(ctx, this);
      return;
    }
    drawWorld(ctx, this);
    drawHud(ctx, this);
    if (this.state === "countdown") drawCountdown(ctx, this);
    if (this.state === "paused") drawPaused(ctx);
    if (this.state === "finished") drawResults(ctx, this);
  }

  frame(time) {
    const dt = Math.min(0.033, Math.max(0.001, (time - this.lastTime) / 1000 || 0.016));
    this.lastTime = time;
    this.update(dt);
    if (this.state !== "menu") this.updateCamera();
    this.draw();
    this.input.endFrame();
    requestAnimationFrame((t) => this.frame(t));
  }

  // Screenshot modes, driven by ?shot= in the URL. They use the same
  // code paths as play, so the screenshots are real renders.
  applyShotMode() {
    if (this.shot === "race") {
      this.demoAuto = true;
      this.startRace();
      this.state = "racing";
      this.countdownLights = 3;
      this.raceTime = 26.4;
      const total = this.track.samples.totalLength;
      this.cars.forEach((car, i) => {
        placeCarAtProgress(car, this.track.samples, total * 0.35 + (7 - i) * 46);
        car.lapStartTime = 0;
      });
      this.updateRanks();
      this.updateCamera();
      this.camera.x = clamp(this.cars[0].x - UI.canvasWidth / 2, 0, 4200 - UI.canvasWidth);
      this.camera.y = clamp(this.cars[0].y - UI.canvasHeight / 2, 0, 3000 - UI.canvasHeight);
    } else if (this.shot === "finish") {
      this.demoAuto = true;
      this.startRace();
      this.state = "finished";
      this.raceTime = 148.2;
      const total = this.track.samples.totalLength;
      const order = [0, 3, 1, 5, 2, 6, 4, 7];
      this.cars.forEach((car, i) => {
        placeCarAtProgress(car, this.track.samples, total * 3 - 20 - order[i] * 30);
        car.finished = true;
        car.finishTime = 142.4 + order[i] * 3.7;
        car.bestLap = 44.1 + order[i] * 1.3;
      });
      this.updateRanks();
    } else if (this.shot === "countdown") {
      this.startRace();
      this.countdownLights = 2;
      this.countdownMs = RACE.countdownStepMs * 2;
    }
  }

  run() {
    this.applyShotMode();
    requestAnimationFrame((t) => {
      this.lastTime = t;
      this.frame(t);
    });
  }
}

const canvas = document.getElementById("game");
canvas.width = UI.canvasWidth;
canvas.height = UI.canvasHeight;
const game = new Game(canvas);
window.__senja = game;
window.__senjaFormatTime = formatTime;
game.run();
