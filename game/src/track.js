// track.js — turns a loop of control points into a drivable circuit:
// a dense resampled centreline, curvature per sample, distance lookups,
// sector gates for lap validation, and a pre-rendered picture of the track.

import { mulberry32, range } from './rng.js';

const SAMPLE_STEP = 14; // world units between resampled centreline points

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function resampleLoop(points, step) {
  const n = points.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i];
    const p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const count = Math.max(4, Math.round(segLen / step));
    for (let k = 0; k < count; k++) dense.push(catmullRom(p0, p1, p2, p3, k / count));
  }
  return dense;
}

export class Track {
  constructor(def, worldW, worldH) {
    this.def = def;
    this.width = def.width;
    this.halfWidth = def.width / 2;
    this.worldW = worldW;
    this.worldH = worldH;
    const pts = resampleLoop(def.points, SAMPLE_STEP);
    this.pts = pts;
    this.count = pts.length;
    // Cumulative distance along the loop, and heading + curvature per sample.
    this.dist = new Float64Array(this.count + 1);
    this.heading = new Float64Array(this.count);
    this.curve = new Float64Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const a = pts[i], b = pts[(i + 1) % this.count];
      this.dist[i + 1] = this.dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    this.length = this.dist[this.count];
    for (let i = 0; i < this.count; i++) {
      const a = pts[(i - 1 + this.count) % this.count], b = pts[(i + 1) % this.count];
      this.heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
      let dh = this.heading[(i + 1) % this.count] - this.heading[i];
      while (dh > Math.PI) dh -= 2 * Math.PI;
      while (dh < -Math.PI) dh += 2 * Math.PI;
      this.curve[i] = dh / SAMPLE_STEP;
    }
    // Four sector gates (at 1/4, 1/2, 3/4 of the lap) validate laps: a lap
    // only counts after the car passed every gate in order, so cutting a
    // corner can never skip the lap.
    this.gates = [0.25, 0.5, 0.75].map((f) => Math.floor(f * this.count));
    this.decor = this.scatterDecor();
    this.picture = this.renderPicture();
  }

  // Nearest centreline sample to (x, y), by coarse grid then local refine.
  // Cars move a little per frame, so callers pass their last index as a hint.
  nearest(x, y, hint = 0) {
    const span = 40;
    let best = hint, bestD = Infinity;
    for (let k = -span; k <= span; k++) {
      const i = (hint + k + this.count) % this.count;
      const dx = this.pts[i][0] - x, dy = this.pts[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    // If the hint was stale (teleport / race start), fall back to a full scan.
    if (bestD > (this.halfWidth + 240) ** 2) {
      for (let i = 0; i < this.count; i++) {
        const dx = this.pts[i][0] - x, dy = this.pts[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    return best;
  }

  // Signed lateral offset from the centreline: negative = left of travel.
  lateral(x, y, idx) {
    const h = this.heading[idx];
    const dx = x - this.pts[idx][0], dy = y - this.pts[idx][1];
    return -Math.sin(h) * dx + Math.cos(h) * dy;
  }

  progressOf(idx) {
    return this.dist[idx];
  }

  // Distance along the track from sample a to sample b, going forward.
  forwardDist(a, b) {
    let d = this.dist[b] - this.dist[a];
    if (d < 0) d += this.length;
    return d;
  }

  // The racing line: centreline shifted toward the inside of the corner
  // ahead, so AI cars brake late, cut the apex and look like they race.
  racePoint(idx, ahead, laneOffset) {
    const j = (idx + ahead) % this.count;
    const k = Math.min(this.count - 1, idx + ahead + 26);
    const curvature = this.curve[k % this.count];
    const shift = Math.max(-1, Math.min(1, curvature * 900)) * this.halfWidth * 0.45;
    const h = this.heading[j];
    const lat = laneOffset + shift;
    return [this.pts[j][0] - Math.sin(h) * lat, this.pts[j][1] + Math.cos(h) * lat, this.heading[j]];
  }

  // A safe speed for the corner `ahead` samples down the road.
  cornerSpeed(idx, ahead, topSpeed) {
    let worst = 0;
    for (let s = 0; s < ahead; s++) {
      worst = Math.max(worst, Math.abs(this.curve[(idx + s) % this.count]));
    }
    if (worst < 0.0006) return topSpeed;
    // v = sqrt(a_lat / curvature); lateral grip ~ 950 units/s^2.
    return Math.min(topSpeed, Math.sqrt(950 / worst));
  }

  // The fastest the car may go *now* given the corners ahead: each corner
  // allows sqrt(a_lat / curvature) at the corner itself, and the car may
  // approach it faster by what braking (decel) can scrub off over the
  // distance to it. This keeps cars fast on the straight and braking late,
  // instead of crawling for a corner half a lap away.
  brakingSpeed(idx, topSpeed) {
    const decel = 520;
    let limit = topSpeed;
    for (let s = 4; s < 60; s += 2) {
      const c = Math.abs(this.curve[(idx + s) % this.count]);
      if (c < 0.0006) continue;
      const vCorner = Math.sqrt(950 / c);
      const dist = s * SAMPLE_STEP;
      limit = Math.min(limit, Math.sqrt(vCorner * vCorner + 2 * decel * dist));
    }
    return limit;
  }

  scatterDecor() {
    const rng = mulberry32(this.def.id === 'teluk-senja' ? 20261202 : 77031);
    const items = [];
    const isOnTrack = (x, y) => this.nearest(x, y, 0) >= 0 &&
      Math.abs(this.lateral(x, y, this.nearest(x, y, 0))) < this.halfWidth + 90;
    for (let i = 0; i < 900; i++) {
      const x = range(rng, 60, this.worldW - 60);
      const y = range(rng, 60, this.worldH - 60);
      if (isOnTrack(x, y)) continue;
      items.push({ x, y, r: range(rng, 3, 9), kind: rng() < 0.5 ? 'bush' : 'palm', rot: rng() * Math.PI * 2 });
    }
    return items;
  }

  renderPicture() {
    const cv = document.createElement('canvas');
    cv.width = this.worldW; cv.height = this.worldH;
    const g = cv.getContext('2d');
    // Ground: dusk sand for the bay circuit, worn city blocks for Kota Tua.
    if (this.def.ground === 'sand') {
      const grad = g.createLinearGradient(0, 0, this.worldW, this.worldH);
      grad.addColorStop(0, '#c9a06a'); grad.addColorStop(0.55, '#b98d55'); grad.addColorStop(1, '#a67c4e');
      g.fillStyle = grad; g.fillRect(0, 0, this.worldW, this.worldH);
      g.fillStyle = '#7fb3d5'; // the bay, top-right corner of the map
      g.beginPath(); g.ellipse(this.worldW - 150, 120, 560, 300, 0.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath(); g.ellipse(this.worldW - 320, 200, 420, 60, 0.5, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = '#5d6b52'; g.fillRect(0, 0, this.worldW, this.worldH);
      g.fillStyle = '#6d7a63';
      for (let x = 120; x < this.worldW; x += 420) {
        for (let y = 120; y < this.worldH; y += 380) {
          g.fillRect(x, y, 300, 250);
        }
      }
      g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 10;
      for (let x = 0; x <= this.worldW; x += 420) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, this.worldH); g.stroke(); }
      for (let y = 0; y <= this.worldH; y += 380) { g.beginPath(); g.moveTo(0, y); g.lineTo(this.worldW, y); g.stroke(); }
    }
    // Scenery.
    for (const d of this.decor) {
      g.save(); g.translate(d.x, d.y); g.rotate(d.rot);
      if (d.kind === 'palm') {
        g.fillStyle = '#7a5230'; g.fillRect(-3, -3, 6, 6);
        g.fillStyle = '#3f7d3a';
        for (let a = 0; a < 6; a++) {
          g.save(); g.rotate((a / 6) * Math.PI * 2);
          g.beginPath(); g.ellipse(12, 0, 14, 5, 0, 0, Math.PI * 2); g.fill(); g.restore();
        }
      } else {
        g.fillStyle = '#4a7a3f';
        g.beginPath(); g.arc(0, 0, d.r, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#5d8f4c';
        g.beginPath(); g.arc(-d.r * 0.3, -d.r * 0.3, d.r * 0.6, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
    // Asphalt ribbon with red/white kerbs.
    const trace = () => {
      g.beginPath();
      g.moveTo(this.pts[0][0], this.pts[0][1]);
      for (let i = 1; i < this.count; i++) g.lineTo(this.pts[i][0], this.pts[i][1]);
      g.closePath();
    };
    g.lineJoin = 'round'; g.lineCap = 'round';
    trace(); g.strokeStyle = '#e8e4da'; g.lineWidth = this.width + 26; g.stroke();
    trace(); g.strokeStyle = '#c33'; g.lineWidth = this.width + 14;
    g.setLineDash([46, 46]); g.stroke(); g.setLineDash([]);
    trace(); g.strokeStyle = '#3a3f4a'; g.lineWidth = this.width; g.stroke();
    trace(); g.strokeStyle = '#454b58'; g.lineWidth = this.width - 14; g.stroke();
    // Centre dashes.
    trace(); g.strokeStyle = 'rgba(240,235,220,0.85)'; g.lineWidth = 5;
    g.setLineDash([34, 44]); g.stroke(); g.setLineDash([]);
    // Start/finish: chequered band across the road at sample 0.
    const p0 = this.pts[0], h0 = this.heading[0];
    const nx = -Math.sin(h0), ny = Math.cos(h0);
    const cell = this.width / 8;
    for (let r = -2; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        g.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        const cx = p0[0] + nx * (c - 4) * cell + Math.cos(h0) * r * 10;
        const cy = p0[1] + ny * (c - 4) * cell + Math.sin(h0) * r * 10;
        g.save(); g.translate(cx, cy); g.rotate(h0);
        g.fillRect(-cell / 2, -5, cell, 10); g.restore();
      }
    }
    // Corner name boards.
    g.font = 'bold 34px system-ui, sans-serif';
    g.textAlign = 'center';
    for (const c of this.def.corners) {
      const idx = Math.floor(c.at * this.count);
      const p = this.pts[idx];
      g.fillStyle = 'rgba(20,16,32,0.75)';
      const w = g.measureText(c.name).width + 28;
      g.beginPath(); g.roundRect(p[0] - w / 2, p[1] - this.halfWidth - 78, w, 44, 8); g.fill();
      g.fillStyle = '#ffe9a8'; g.fillText(c.name, p[0], p[1] - this.halfWidth - 48);
    }
    return cv;
  }
}
