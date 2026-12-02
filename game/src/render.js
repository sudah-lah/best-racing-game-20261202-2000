// render.js — everything the player sees, drawn on one canvas:
// the world (camera + pre-rendered track + cars + effects), the HUD
// (position, lap, speed, nitro, minimap, messages), and the menu,
// countdown, pause and results screens. No DOM UI: what a screenshot
// shows is exactly what the player sees.

import { VIEW_W, VIEW_H, LAPS } from './config.js';

export function kmh(speed) {
  return Math.round(Math.abs(speed) * 0.62);
}

export function formatTime(t) {
  if (!t || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function bodyPath(g, shape, len, wid) {
  const l = len / 2, w = wid / 2;
  g.beginPath();
  if (shape === 'dart') {
    g.moveTo(l, 0);
    g.lineTo(l * 0.35, -w); g.lineTo(-l * 0.75, -w * 0.9);
    g.lineTo(-l, -w * 0.55); g.lineTo(-l, w * 0.55);
    g.lineTo(-l * 0.75, w * 0.9); g.lineTo(l * 0.35, w);
  } else if (shape === 'brute') {
    g.moveTo(l * 0.9, -w * 0.7);
    g.lineTo(l, -w * 0.4); g.lineTo(l, w * 0.4);
    g.lineTo(l * 0.9, w * 0.7); g.lineTo(-l, w * 0.8);
    g.lineTo(-l, -w * 0.8);
  } else { // wedge
    g.moveTo(l, -w * 0.45); g.lineTo(l, w * 0.45);
    g.lineTo(-l * 0.55, w); g.lineTo(-l, w * 0.75);
    g.lineTo(-l, -w * 0.75); g.lineTo(-l * 0.55, -w);
  }
  g.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.buttons = []; // {id, x, y, w, h} rebuilt every menu frame
  }

  // ---- world ---------------------------------------------------------
  drawWorld(state) {
    const g = this.g;
    const cam = state.camera;
    g.save();
    g.clearRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle = '#160f24';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.translate(VIEW_W / 2, VIEW_H / 2);
    g.scale(cam.zoom, cam.zoom);
    g.translate(-cam.x, -cam.y);
    const track = state.track;
    // Fill beyond the pre-rendered picture with the ground colour, so the
    // frame never shows the void when the camera nears the world's edge.
    g.fillStyle = track.def.ground === 'sand' ? '#b98d55' : '#5d6b52';
    g.fillRect(cam.x - VIEW_W, cam.y - VIEW_H, VIEW_W * 2, VIEW_H * 2);
    g.drawImage(track.picture, 0, 0);
    state.effects.drawGround(g);
    for (const car of state.cars) this.drawCar(g, car, car === state.playerCar);
    g.restore();
    state.effects.drawScreen(g, VIEW_W, VIEW_H);
    // Sunset vignette: the frame darkens at the edges as speed rises.
    const speedRatio = Math.min(1, Math.abs(state.playerCar.speed) / 700);
    const vg = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45,
      VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
    vg.addColorStop(0, 'rgba(20,10,30,0)');
    vg.addColorStop(1, `rgba(20,10,30,${0.12 + speedRatio * 0.28})`);
    g.fillStyle = vg;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  drawCar(g, car, isPlayer) {
    const spec = car.spec;
    g.save();
    g.translate(car.x, car.y);
    // Soft shadow, offset down-right so the car reads as sitting on the road.
    g.fillStyle = 'rgba(0,0,0,0.30)';
    g.beginPath();
    g.ellipse(4, 6, spec.length * 0.52, spec.width * 0.55, car.angle, 0, Math.PI * 2);
    g.fill();
    g.rotate(car.angle);
    // Wheels: they turn with the steering on the front axle.
    g.fillStyle = '#141414';
    const wl = spec.length * 0.28, ww = 6;
    const steer = car.steer * 0.42;
    for (const [wx, wy, front] of [
      [wl, -spec.width / 2 - 2, true], [wl, spec.width / 2 + 2, true],
      [-wl, -spec.width / 2 - 2, false], [-wl, spec.width / 2 + 2, false],
    ]) {
      g.save();
      g.translate(wx, wy);
      if (front) g.rotate(steer);
      g.fillRect(-8, -ww / 2, 16, ww);
      g.restore();
    }
    bodyPath(g, spec.shape, spec.length, spec.width);
    g.fillStyle = spec.body;
    g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.stroke();
    // Centre stripe + nose accent.
    g.fillStyle = spec.trim;
    g.fillRect(-spec.length * 0.1, -3, spec.length * 0.55, 6);
    g.fillStyle = spec.accent;
    g.beginPath();
    g.arc(spec.length * 0.42, 0, 4, 0, Math.PI * 2);
    g.fill();
    // Cockpit + spoiler.
    g.fillStyle = '#101826';
    g.beginPath();
    g.ellipse(-spec.length * 0.05, 0, spec.length * 0.16, spec.width * 0.26, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = spec.trim;
    g.fillRect(-spec.length / 2 - 2, -spec.width / 2 - 1, 5, spec.width + 2);
    // Player marker: a white ring + chevron so the eye finds its own car.
    if (isPlayer) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.5;
      g.beginPath();
      g.ellipse(0, 0, spec.length * 0.62, spec.width * 0.72, 0, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(spec.length * 0.75, -9); g.lineTo(spec.length * 0.75 + 12, 0);
      g.lineTo(spec.length * 0.75, 9); g.lineTo(spec.length * 0.75 + 5, 0);
      g.closePath(); g.fill();
    }
    g.restore();
    // Name tag above rivals, so the field feels like people, not dots.
    if (!isPlayer && car.name) {
      g.save();
      g.font = 'bold 13px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = 'rgba(10,8,18,0.65)';
      const w = g.measureText(car.name).width + 12;
      g.beginPath(); g.roundRect(car.x - w / 2, car.y - spec.width - 26, w, 19, 5); g.fill();
      g.fillStyle = '#fff';
      g.fillText(car.name, car.x, car.y - spec.width - 12);
      g.restore();
    }
  }

  // ---- HUD -----------------------------------------------------------
  drawHUD(state) {
    const g = this.g;
    const p = state.playerCar;
    // After the finish, positions by distance tie at 3 laps; the results
    // table's rank is the real one, so the HUD shows that instead.
    const pos = state.mode === 'finished' && state.results
      ? state.results.findIndex((r) => r.isPlayer) + 1
      : state.positions.indexOf(p) + 1;
    const lap = Math.min(LAPS, p.lap + 1);
    g.save();
    g.textBaseline = 'alphabetic';
    // Top-left: position + lap.
    this.panel(g, 18, 16, 250, 96);
    g.textAlign = 'left';
    g.fillStyle = '#ffe9a8';
    g.font = '900 44px system-ui, sans-serif';
    g.fillText(`P${pos}`, 36, 62);
    g.fillStyle = '#fff';
    g.font = '700 22px system-ui, sans-serif';
    g.fillText(`/ ${state.cars.length}`, 108, 60);
    g.fillStyle = '#cfe3ff';
    g.font = '700 20px system-ui, sans-serif';
    g.fillText(p.finished ? 'FINISH' : `LAP ${lap}/${LAPS}`, 36, 94);
    if (p.lap === LAPS - 1 && !p.finished) {
      g.fillStyle = '#ff5d8f';
      g.font = '900 20px system-ui, sans-serif';
      g.fillText('FINAL LAP', 150, 94);
    }
    // Top-centre: race time + best lap.
    this.panel(g, VIEW_W / 2 - 150, 16, 300, 62);
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.font = '700 26px system-ui, sans-serif';
    g.fillText(formatTime(state.raceTime), VIEW_W / 2, 44);
    g.fillStyle = '#9fb4d8';
    g.font = '600 15px system-ui, sans-serif';
    g.fillText(`BEST ${formatTime(p.bestLap)}   LAST ${formatTime(p.lastLap)}`, VIEW_W / 2, 66);
    // Top-right: track name.
    this.panel(g, VIEW_W - 268, 16, 250, 62);
    g.fillStyle = '#ffe9a8';
    g.font = '800 19px system-ui, sans-serif';
    g.fillText(state.track.def.name, VIEW_W - 143, 42);
    g.fillStyle = '#9fb4d8';
    g.font = '600 14px system-ui, sans-serif';
    g.fillText(state.track.def.sub, VIEW_W - 143, 64);
    // Bottom-right: speed + nitro.
    this.panel(g, VIEW_W - 268, VIEW_H - 118, 250, 100);
    g.textAlign = 'right';
    g.fillStyle = '#fff';
    g.font = '900 52px system-ui, sans-serif';
    g.fillText(String(kmh(p.speed)), VIEW_W - 96, VIEW_H - 56);
    g.fillStyle = '#9fb4d8';
    g.font = '700 16px system-ui, sans-serif';
    g.fillText('km/h', VIEW_W - 36, VIEW_H - 56);
    g.fillStyle = '#2ec4b6';
    g.fillRect(VIEW_W - 250, VIEW_H - 40, 214 * (p.nitro / 100), 10);
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 1;
    g.strokeRect(VIEW_W - 250, VIEW_H - 40, 214, 10);
    g.fillStyle = '#2ec4b6';
    g.font = '800 13px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillText(p.nitroOn ? 'NITRO!' : 'NITRO [SHIFT]', VIEW_W - 250, VIEW_H - 48);
    if (p.drifting) {
      g.fillStyle = '#ffd23e';
      g.font = '900 18px system-ui, sans-serif';
      g.fillText('DRIFT +NITRO', VIEW_W - 250, VIEW_H - 84);
    }
    this.drawMinimap(state);
    // Centre messages.
    if (p.wrongWay && !p.finished) this.banner(g, '⚠ ARAH SALAH — PUTAR BALIK', '#ff5d5d');
    if (state.flash) this.banner(g, state.flash, '#ffd23e');
    if (p.offTrack) {
      g.textAlign = 'center';
      g.fillStyle = 'rgba(255,93,93,0.9)';
      g.font = '800 17px system-ui, sans-serif';
      g.fillText('OFF TRACK — GRIP HILANG', VIEW_W / 2, VIEW_H - 140);
    }
    g.restore();
  }

  panel(g, x, y, w, h) {
    g.fillStyle = 'rgba(12,10,24,0.62)';
    g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 1; g.stroke();
  }

  banner(g, text, color) {
    g.textAlign = 'center';
    g.font = '900 30px system-ui, sans-serif';
    const w = g.measureText(text).width + 44;
    this.panel(g, VIEW_W / 2 - w / 2, 96, w, 52);
    g.fillStyle = color;
    g.fillText(text, VIEW_W / 2, 132);
  }

  drawMinimap(state) {
    const g = this.g;
    const mw = 218, mh = 148, mx = 18, my = VIEW_H - 166;
    this.panel(g, mx, my, mw, mh);
    const track = state.track;
    const sx = (mw - 24) / track.worldW, sy = (mh - 24) / track.worldH;
    const s = Math.min(sx, sy);
    const ox = mx + (mw - track.worldW * s) / 2, oy = my + (mh - track.worldH * s) / 2;
    g.save();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 5; g.lineJoin = 'round';
    g.beginPath();
    track.pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(ox + x * s, oy + y * s) : g.lineTo(ox + x * s, oy + y * s)));
    g.closePath(); g.stroke();
    for (const car of state.cars) {
      const isPlayer = car === state.playerCar;
      g.fillStyle = isPlayer ? '#ffffff' : car.spec.body;
      g.beginPath();
      g.arc(ox + car.x * s, oy + car.y * s, isPlayer ? 6 : 4, 0, Math.PI * 2);
      g.fill();
      if (isPlayer) {
        g.strokeStyle = '#111'; g.lineWidth = 2; g.stroke();
      }
    }
    g.restore();
  }

  // ---- countdown -----------------------------------------------------
  drawCountdown(state) {
    const g = this.g;
    const lit = state.countdownLit; // 0..3 red lights, 4 = GO
    g.save();
    g.textAlign = 'center';
    const cx = VIEW_W / 2, cy = 150;
    this.panel(g, cx - 190, cy - 30, 380, 110);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = i < lit && lit < 4 ? '#ff2e2e' : (lit === 4 ? '#37e07a' : '#3a2a2a');
      g.beginPath(); g.arc(cx - 110 + i * 110, cy + 25, 34, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3; g.stroke();
    }
    g.fillStyle = '#fff';
    g.font = '900 26px system-ui, sans-serif';
    g.fillText(lit >= 4 ? 'GO! GAS!' : 'SIAP-SIAP…', cx, cy + 88);
    g.restore();
  }

  // ---- menu ----------------------------------------------------------
  drawMenu(state, input) {
    const g = this.g;
    this.buttons = [];
    g.save();
    const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, '#2b1055'); grad.addColorStop(0.55, '#7597de');
    grad.addColorStop(0.75, '#ff8c42'); grad.addColorStop(1, '#ff5d8f');
    g.fillStyle = grad; g.fillRect(0, 0, VIEW_W, VIEW_H);
    // Sun + skyline silhouette.
    g.fillStyle = '#ffd23e';
    g.beginPath(); g.arc(VIEW_W - 230, 150, 74, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,210,62,0.25)';
    g.beginPath(); g.arc(VIEW_W - 230, 150, 110, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1c1030';
    for (let x = 0; x < VIEW_W; x += 90) {
      const h = 60 + ((x * 37) % 120);
      g.fillRect(x, VIEW_H - h - 150, 70, h + 150);
    }
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.font = '900 84px system-ui, sans-serif';
    g.fillText('SENJA GP', VIEW_W / 2, 128);
    g.fillStyle = '#ffe9a8';
    g.font = '700 24px system-ui, sans-serif';
    g.fillText('Sunset Grand Prix — balapan 8 mobil, 3 lap, di ujung senja', VIEW_W / 2, 168);
    // Track cards.
    g.textAlign = 'left';
    g.font = '800 18px system-ui, sans-serif';
    g.fillStyle = '#fff';
    g.fillText('PILIH TREK', 90, 218);
    state.trackDefs.forEach((t, i) => {
      const x = 90 + i * 330, y = 232, w = 310, h = 96;
      const sel = state.selectedTrack === i;
      g.fillStyle = sel ? 'rgba(255,210,62,0.92)' : 'rgba(12,10,24,0.6)';
      g.beginPath(); g.roundRect(x, y, w, h, 12); g.fill();
      g.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,0.25)';
      g.lineWidth = sel ? 3 : 1; g.stroke();
      g.fillStyle = sel ? '#1c1030' : '#fff';
      g.font = '900 22px system-ui, sans-serif';
      g.fillText(t.name, x + 18, y + 36);
      g.font = '600 15px system-ui, sans-serif';
      g.fillStyle = sel ? '#4a3410' : '#cfe3ff';
      g.fillText(t.sub, x + 18, y + 62);
      g.font = '700 14px system-ui, sans-serif';
      g.fillText(`Lebar ${t.width} · ${t.corners.length} tikungan bernama`, x + 18, y + 84);
      this.buttons.push({ id: `track:${i}`, x, y, w, h });
    });
    // Car cards.
    g.fillStyle = '#fff';
    g.font = '800 18px system-ui, sans-serif';
    g.fillText('PILIH MOBIL', 90, 372);
    state.carDefs.forEach((c, i) => {
      const x = 90 + i * 330, y = 386, w = 310, h = 118;
      const sel = state.selectedCar === i;
      g.fillStyle = sel ? 'rgba(255,210,62,0.92)' : 'rgba(12,10,24,0.6)';
      g.beginPath(); g.roundRect(x, y, w, h, 12); g.fill();
      g.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,0.25)';
      g.lineWidth = sel ? 3 : 1; g.stroke();
      // Little top-down car preview drawn with the same body shapes.
      g.save();
      g.translate(x + 52, y + 58); g.rotate(Math.PI / 2);
      bodyPath(g, c.shape, 56, 28);
      g.fillStyle = c.body; g.fill();
      g.fillStyle = c.trim; g.fillRect(-6, -3, 30, 6);
      g.restore();
      g.fillStyle = sel ? '#1c1030' : '#fff';
      g.font = '900 22px system-ui, sans-serif';
      g.fillText(c.name, x + 96, y + 42);
      g.font = '600 15px system-ui, sans-serif';
      g.fillStyle = sel ? '#4a3410' : '#cfe3ff';
      g.fillText(c.tag, x + 96, y + 66);
      g.font = '700 14px system-ui, sans-serif';
      g.fillText(`Top ${Math.round(c.topSpeed * 0.62)} km/h · Aksel ${c.accel} · Handling ${c.handling.toFixed(2)}`, x + 96, y + 90);
      this.buttons.push({ id: `car:${i}`, x, y, w, h });
    });
    // Start button + controls.
    const bx = VIEW_W / 2 - 170, by = 540, bw = 340, bh = 64;
    g.fillStyle = '#e8452c';
    g.beginPath(); g.roundRect(bx, by, bw, bh, 14); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff';
    g.font = '900 28px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('▶  MULAI BALAPAN', VIEW_W / 2, by + 42);
    this.buttons.push({ id: 'start', x: bx, y: by, w: bw, h: bh });
    g.font = '600 16px system-ui, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fillText('↑/W gas · ↓/S rem · ←/→ belok · SPASI drift · SHIFT nitro · P jeda · R ulang · M suara', VIEW_W / 2, 646);
    g.fillText('8 pembalap · 3 lap · drift mengisi nitro · tikungan menghadiahi yang mengerem lebih awal', VIEW_W / 2, 674);
    g.restore();
  }

  menuClick(input) {
    if (!input.mouse.clicked) return null;
    for (const b of this.buttons) {
      if (input.mouse.x >= b.x && input.mouse.x <= b.x + b.w &&
          input.mouse.y >= b.y && input.mouse.y <= b.y + b.h) return b.id;
    }
    return null;
  }

  // ---- results -------------------------------------------------------
  drawResults(state) {
    const g = this.g;
    g.save();
    g.fillStyle = 'rgba(10,8,20,0.55)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    const x = VIEW_W / 2 - 330, y = 74, w = 660, h = 560;
    this.panel(g, x, y, w, h);
    g.textAlign = 'center';
    const playerRank = state.results.findIndex((r) => r.isPlayer) + 1;
    g.fillStyle = '#ffd23e';
    g.font = '900 40px system-ui, sans-serif';
    g.fillText(playerRank === 1 ? '🏆 JUARA SENJA GP!' : `FINISH — P${playerRank} dari 8`, VIEW_W / 2, y + 56);
    g.fillStyle = '#cfe3ff';
    g.font = '600 17px system-ui, sans-serif';
    g.fillText(`${state.track.def.name} · ${state.carDefs[state.selectedCar].name} · 3 lap`, VIEW_W / 2, y + 86);
    g.textAlign = 'left';
    g.font = '700 18px system-ui, sans-serif';
    const rows = state.results;
    rows.forEach((r, i) => {
      const ry = y + 118 + i * 40;
      if (r.isPlayer) {
        g.fillStyle = 'rgba(255,210,62,0.22)';
        g.beginPath(); g.roundRect(x + 16, ry - 24, w - 32, 34, 8); g.fill();
      }
      g.fillStyle = i === 0 ? '#ffd23e' : '#fff';
      g.fillText(`${i + 1}.`, x + 30, ry);
      g.fillStyle = r.color;
      g.beginPath(); g.arc(x + 92, ry - 6, 8, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff';
      g.fillText(r.name, x + 112, ry);
      g.textAlign = 'right';
      g.fillText(r.time ? formatTime(r.time) : 'DNF', x + w - 30, ry);
      g.textAlign = 'left';
    });
    const p = state.playerCar;
    g.textAlign = 'center';
    g.fillStyle = '#9fb4d8';
    g.font = '600 16px system-ui, sans-serif';
    g.fillText(`Waktu kamu ${formatTime(p.finishTime)} · Lap terbaik ${formatTime(p.bestLap)}`, VIEW_W / 2, y + 118 + 8 * 40 + 16);
    g.fillStyle = '#fff';
    g.font = '800 18px system-ui, sans-serif';
    g.fillText('Tekan R untuk balapan lagi · Enter kembali ke menu', VIEW_W / 2, y + 118 + 8 * 40 + 46);
    g.restore();
  }

  drawPaused() {
    const g = this.g;
    g.save();
    g.fillStyle = 'rgba(10,8,20,0.6)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.font = '900 48px system-ui, sans-serif';
    g.fillText('JEDA', VIEW_W / 2, VIEW_H / 2 - 10);
    g.font = '600 20px system-ui, sans-serif';
    g.fillStyle = '#cfe3ff';
    g.fillText('P lanjut · R mulai ulang · Enter ke menu', VIEW_W / 2, VIEW_H / 2 + 30);
    g.restore();
  }
}
