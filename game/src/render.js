// Senja GP — render.js
// One job: everything the player sees. The camera, the track, the
// cars, the particles, the HUD, the minimap and every menu screen.

import { UI } from "./config.js";
import { formatTime } from "./physics.js";

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawScenery(ctx, track, camera) {
  const { ground, sand } = track.def;
  ctx.fillStyle = ground;
  ctx.fillRect(camera.x - 80, camera.y - 80, 1440, 960);
  // A sandy beach band on the coastal track, city blocks on the
  // street circuit: same shapes, different palette.
  for (const item of track.def.scenery) {
    if (item.x < camera.x - 160 || item.x > camera.x + 1440) continue;
    if (item.y < camera.y - 160 || item.y > camera.y + 960) continue;
    if (item.kind === "palm") {
      ctx.strokeStyle = "#7a5230";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(item.x, item.y);
      ctx.lineTo(item.x + 6, item.y - 34);
      ctx.stroke();
      ctx.fillStyle = "#2e8b57";
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(
          item.x + 6 + Math.cos(a) * 16,
          item.y - 36 + Math.sin(a) * 10,
          18,
          7,
          a,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    } else if (item.kind === "house") {
      ctx.fillStyle = "#e8d8b0";
      ctx.fillRect(item.x - 26, item.y - 22, 52, 44);
      ctx.fillStyle = "#b3402e";
      ctx.beginPath();
      ctx.moveTo(item.x - 30, item.y - 22);
      ctx.lineTo(item.x, item.y - 44);
      ctx.lineTo(item.x + 30, item.y - 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#2b2d33";
      ctx.fillRect(item.x - 6, item.y - 2, 12, 24);
    } else if (item.kind === "lamp") {
      ctx.strokeStyle = "#22242a";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(item.x, item.y);
      ctx.lineTo(item.x, item.y - 40);
      ctx.stroke();
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(item.x, item.y - 42, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#8d8d94";
      ctx.beginPath();
      ctx.arc(item.x, item.y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#6e6e75";
      ctx.beginPath();
      ctx.arc(item.x - 6, item.y - 6, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void sand;
}

function drawTrack(ctx, track, camera) {
  const pts = track.samples.points;
  const def = track.def;
  const n = pts.length;
  // Wide pale edge, then asphalt, then a dashed centre line.
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = def.asphaltEdge;
  ctx.lineWidth = 196;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = def.asphalt;
  ctx.lineWidth = 184;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = "rgba(245,240,230,0.55)";
  ctx.lineWidth = 4;
  ctx.setLineDash([34, 30]);
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Kerbs on the outside of the two tightest corners: short red and
  // white dashes hugging the edge, drawn as a second offset stroke.
  ctx.strokeStyle = def.curbA;
  ctx.lineWidth = 10;
  ctx.setLineDash([26, 26]);
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    const p = pts[i];
    const a = p.angle;
    const ox = -Math.sin(a) * 96;
    const oy = Math.cos(a) * 96;
    if (i === 0) ctx.moveTo(p.x + ox, p.y + oy);
    else ctx.lineTo(p.x + ox, p.y + oy);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Start / finish line: a checkered band across the road.
  const s = pts[0];
  const a = s.angle;
  const px = Math.cos(a);
  const py = Math.sin(a);
  const nx = -py;
  const ny = px;
  for (let row = -2; row < 2; row += 1) {
    for (let col = -5; col < 5; col += 1) {
      const even = (row + col) % 2 === 0;
      ctx.fillStyle = even ? "#111111" : "#f5f0e6";
      const cx = s.x + px * row * 11 + nx * col * 19;
      const cy = s.y + py * row * 11 + ny * col * 19;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillRect(-5, -9, 11, 19);
      ctx.restore();
    }
  }
  void camera;
}

function drawCar(ctx, car) {
  const def = car.carDef;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Nitro flame behind the car.
  if (car.nitroBoosting) {
    ctx.fillStyle = "#ff9f1c";
    ctx.beginPath();
    ctx.moveTo(-def.length / 2, -8);
    ctx.lineTo(-def.length / 2 - 26 - Math.random() * 14, 0);
    ctx.lineTo(-def.length / 2, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.moveTo(-def.length / 2, -4);
    ctx.lineTo(-def.length / 2 - 16, 0);
    ctx.lineTo(-def.length / 2, 4);
    ctx.closePath();
    ctx.fill();
  }
  // Shadow, body, nose, cockpit, spoiler, wheels.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  roundRect(ctx, -def.length / 2 + 4, -def.width / 2 + 5, def.length, def.width, 8);
  ctx.fill();
  ctx.fillStyle = def.color || car.color;
  roundRect(ctx, -def.length / 2, -def.width / 2, def.length, def.width, 8);
  ctx.fill();
  ctx.fillStyle = car.dark || "#222222";
  roundRect(ctx, def.length * 0.08, -def.width / 2 + 4, def.length * 0.34, def.width - 8, 6);
  ctx.fill();
  ctx.fillStyle = "#bfe8ff";
  roundRect(ctx, def.length * 0.12, -def.width / 2 + 7, def.length * 0.2, def.width - 14, 4);
  ctx.fill();
  ctx.fillStyle = "#1c1e24";
  ctx.fillRect(-def.length / 2 - 4, -def.width / 2 - 2, 6, def.width + 4);
  ctx.fillStyle = "#1c1e24";
  ctx.fillRect(-def.length / 2 + 6, -def.width / 2 - 3, 10, 5);
  ctx.fillRect(-def.length / 2 + 6, def.width / 2 - 2, 10, 5);
  ctx.fillRect(def.length / 2 - 16, -def.width / 2 - 3, 10, 5);
  ctx.fillRect(def.length / 2 - 16, def.width / 2 - 2, 10, 5);
  ctx.restore();
  // Name tag above the car, only when zoomed out enough to read it.
  ctx.fillStyle = "rgba(10,10,16,0.75)";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  const label = car.isPlayer ? "KAMU" : car.name;
  const w = ctx.measureText(label).width + 12;
  roundRect(ctx, car.x - w / 2, car.y - def.width / 2 - 26, w, 18, 9);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, car.x, car.y - def.width / 2 - 13);
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawWorld(ctx, game) {
  const { track, cars, particles, camera } = game;
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  drawScenery(ctx, track, camera);
  drawTrack(ctx, track, camera);
  drawParticles(ctx, particles);
  for (const car of cars) drawCar(ctx, car);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = "rgba(10,12,20,0.72)";
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawHud(ctx, game) {
  const player = game.cars[0];
  const rank = game.rankOf(player);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  panel(ctx, 16, 16, 250, 118);
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 40px system-ui, sans-serif";
  ctx.fillText(rank + "/" + game.cars.length, 32, 58);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 20px system-ui, sans-serif";
  ctx.fillText("LAP " + Math.min(player.lap, 3) + "/3", 32, 88);
  ctx.fillStyle = "#bfe8ff";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Waktu " + formatTime(game.raceTime), 32, 114);

  panel(ctx, 16, 146, 250, 96);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 34px system-ui, sans-serif";
  ctx.fillText(Math.round(Math.abs(player.speed) * 0.55) + " km/h", 32, 186);
  ctx.fillStyle = player.offRoad ? "#ff6b6b" : "#9be15d";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText(
    player.offRoad ? "KELUAR TREK — lambat!" : player.drifting ? "DRIFT!" : "Di trek",
    32,
    212,
  );
  ctx.fillStyle = "#ffffff";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Lap terbaik " + formatTime(player.bestLap), 32, 232);

  // Nitro bar, bottom centre.
  const bw = 320;
  const bx = (UI.canvasWidth - bw) / 2;
  const by = UI.canvasHeight - 52;
  panel(ctx, bx - 10, by - 26, bw + 20, 44);
  ctx.fillStyle = "#22242a";
  roundRect(ctx, bx, by - 8, bw, 14, 7);
  ctx.fill();
  const frac = player.nitro / 100;
  ctx.fillStyle = frac > 0.85 ? "#ff9f1c" : "#2fd08c";
  if (frac > 0) {
    roundRect(ctx, bx, by - 8, bw * frac, 14, 7);
    ctx.fill();
  }
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("NITRO — Shift / N  •  Drift — Space", UI.canvasWidth / 2, by + 12);
  ctx.textAlign = "left";

  drawMinimap(ctx, game);
}

export function drawMinimap(ctx, game) {
  const { track, cars } = game;
  const mw = UI.minimapWidth;
  const mh = UI.minimapHeight;
  const mx = UI.canvasWidth - mw - 16;
  const my = 16;
  panel(ctx, mx, my, mw, mh);
  const scaleX = (mw - 24) / 4200;
  const scaleY = (mh - 24) / 3000;
  const scale = Math.min(scaleX, scaleY);
  const ox = mx + 12 + (mw - 24 - 4200 * scale) / 2;
  const oy = my + 12 + (mh - 24 - 3000 * scale) / 2;
  ctx.strokeStyle = "#f5f0e6";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  track.samples.points.forEach((p, i) => {
    const x = ox + p.x * scale;
    const y = oy + p.y * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.isPlayer ? "#ffffff" : car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(track.def.name, mx + mw / 2, my + mh - 8);
  ctx.textAlign = "left";
}

// ---------------------------------------------------------------------------
// Screens: menu, countdown, paused, finished
// ---------------------------------------------------------------------------

export function drawMenu(ctx, game) {
  const track = game.trackDef;
  const car = game.carDef;
  ctx.fillStyle = "#1d1533";
  ctx.fillRect(0, 0, UI.canvasWidth, UI.canvasHeight);
  ctx.fillStyle = "#ffd166";
  ctx.font = UI.titleFont;
  ctx.textAlign = "center";
  ctx.fillText("SENJA GP", UI.canvasWidth / 2, 120);
  ctx.fillStyle = "#f5f0e6";
  ctx.font = "bold 24px system-ui, sans-serif";
  ctx.fillText("Sunset Grand Prix — balapan arcade 2D", UI.canvasWidth / 2, 160);
  ctx.font = "18px system-ui, sans-serif";
  ctx.fillStyle = "#bfe8ff";
  ctx.fillText("Pilih trek dan mobil, lalu tekan Enter. 8 mobil, 3 lap.", UI.canvasWidth / 2, 196);

  panel(ctx, 140, 240, 460, 260);
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("TREK  —  1 / 2 untuk ganti", 164, 276);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.fillText(track.name, 164, 316);
  ctx.fillStyle = "#e8e8e8";
  ctx.font = "18px system-ui, sans-serif";
  ctx.fillText(track.tagline, 164, 346);
  wrapText(ctx, track.description, 164, 376, 412, 24);
  ctx.fillStyle = "#9be15d";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Klik atau tekan 1 / 2", 164, 478);

  panel(ctx, 680, 240, 460, 260);
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.fillText("MOBIL  —  Q / E untuk ganti", 704, 276);
  ctx.fillStyle = car.color;
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.fillText(car.name, 704, 316);
  ctx.fillStyle = "#e8e8e8";
  ctx.font = "18px system-ui, sans-serif";
  ctx.fillText(car.tagline, 704, 346);
  ctx.fillStyle = "#ffffff";
  ctx.font = "18px system-ui, sans-serif";
  ctx.fillText("Top speed " + Math.round(car.topSpeed * 0.55) + " km/h", 704, 382);
  ctx.fillText("Akselerasi " + Math.round(car.accel / 4.3) + " / 100", 704, 410);
  ctx.fillText("Grip " + Math.round(car.grip * 100) + " / 100", 704, 438);
  ctx.fillStyle = "#9be15d";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Klik atau tekan Q / E", 704, 478);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("ENTER — mulai balapan", UI.canvasWidth / 2, 560);
  ctx.font = "17px system-ui, sans-serif";
  ctx.fillStyle = "#c9c9d4";
  ctx.fillText(
    "Gas W / ↑   Rem S / ↓   Setir A D / ← →   Drift Space   Nitro Shift / N",
    UI.canvasWidth / 2,
    596,
  );
  ctx.fillText("Pause P   Restart R   Suara M", UI.canvasWidth / 2, 624);
  ctx.textAlign = "left";
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let cy = y;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

export function drawCountdown(ctx, game) {
  const lights = game.countdownLights;
  const cx = UI.canvasWidth / 2;
  const cy = 220;
  panel(ctx, cx - 190, cy - 70, 380, 140);
  for (let i = 0; i < 3; i += 1) {
    const x = cx - 110 + i * 110;
    ctx.beginPath();
    ctx.arc(x, cy, 34, 0, Math.PI * 2);
    ctx.fillStyle = i < lights ? "#ff2e2e" : "#3a3f4a";
    ctx.fill();
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    lights >= 3 ? "GAS!" : "Siap… lampu merah berurutan, hijau berarti jalan",
    cx,
    cy + 90,
  );
  ctx.textAlign = "left";
}

export function drawPaused(ctx) {
  ctx.fillStyle = "rgba(8,8,14,0.6)";
  ctx.fillRect(0, 0, UI.canvasWidth, UI.canvasHeight);
  ctx.fillStyle = "#ffffff";
  ctx.font = UI.bigFont;
  ctx.textAlign = "center";
  ctx.fillText("JEDA — P untuk lanjut", UI.canvasWidth / 2, 380);
  ctx.font = "20px system-ui, sans-serif";
  ctx.fillText("R — mulai ulang balapan", UI.canvasWidth / 2, 424);
  ctx.textAlign = "left";
}

export function drawResults(ctx, game) {
  const order = game.rankedCars;
  ctx.fillStyle = "rgba(8,8,14,0.72)";
  ctx.fillRect(0, 0, UI.canvasWidth, UI.canvasHeight);
  ctx.fillStyle = "#ffd166";
  ctx.font = UI.bigFont;
  ctx.textAlign = "center";
  const playerRank = game.rankOf(game.cars[0]);
  ctx.fillText(
    playerRank === 1 ? "MENANG! Kamu juara Senja GP" : "FINISH — posisi " + playerRank + " dari 8",
    UI.canvasWidth / 2,
    120,
  );
  ctx.fillStyle = "#ffffff";
  ctx.font = "20px system-ui, sans-serif";
  ctx.fillText(
    "Trek " + game.trackDef.name + "  •  Lap terbaik " + formatTime(game.cars[0].bestLap),
    UI.canvasWidth / 2,
    156,
  );
  let y = 210;
  ctx.textAlign = "left";
  for (let i = 0; i < order.length; i += 1) {
    const entry = order[i];
    const car = entry.car;
    const isPlayer = car.isPlayer;
    if (isPlayer) {
      ctx.fillStyle = "rgba(255,209,102,0.25)";
      roundRect(ctx, 380, y - 26, 520, 34, 8);
      ctx.fill();
    }
    ctx.fillStyle = isPlayer ? "#ffd166" : "#ffffff";
    ctx.font = "bold 20px system-ui, sans-serif";
    ctx.fillText(
      entry.rank + ".  " + (isPlayer ? "KAMU" : car.name) + "  —  " + car.carDef.name,
      400,
      y,
    );
    ctx.fillStyle = "#c9c9d4";
    ctx.font = "18px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(formatTime(car.finishTime), 880, y);
    ctx.textAlign = "left";
    y += 38;
  }
  ctx.fillStyle = "#bfe8ff";
  ctx.font = "18px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Enter — balapan lagi   •   R — ganti trek / mobil", UI.canvasWidth / 2, y + 30);
  ctx.textAlign = "left";
}
