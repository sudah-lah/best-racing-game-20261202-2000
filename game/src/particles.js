// particles.js — everything that makes speed visible without sound:
// skid marks that linger on the asphalt, tyre smoke, dust off the verge,
// sparks when a car scrapes the edge, and speed lines at full throttle.

export class Effects {
  constructor() {
    this.skids = [];   // {x1,y1,x2,y2,life} segments, drawn under the cars
    this.puffs = [];   // {x,y,vx,vy,r,life,maxLife,kind}
    this.lines = [];   // {x,y,angle,len,life} speed streaks in screen space
  }

  addSkid(x1, y1, x2, y2) {
    this.skids.push({ x1, y1, x2, y2, life: 1 });
    if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
  }

  addPuff(x, y, vx, vy, kind) {
    this.puffs.push({
      x, y, vx, vy,
      r: kind === 'smoke' ? 7 : 4,
      life: 1, maxLife: 1, kind,
    });
    if (this.puffs.length > 320) this.puffs.shift();
  }

  addSpeedLine(x, y, angle, len) {
    this.lines.push({ x, y, angle, len, life: 1 });
    if (this.lines.length > 60) this.lines.shift();
  }

  update(dt) {
    for (const s of this.skids) s.life -= dt * 0.06;
    this.skids = this.skids.filter((s) => s.life > 0);
    for (const p of this.puffs) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.6 * dt;
      p.r += dt * 16;
      p.life -= dt * (p.kind === 'smoke' ? 1.4 : 2.2);
    }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const l of this.lines) l.life -= dt * 3.2;
    this.lines = this.lines.filter((l) => l.life > 0);
  }

  drawGround(g) {
    // Skid marks lie on the road, under the cars.
    g.lineCap = 'round';
    for (const s of this.skids) {
      g.strokeStyle = `rgba(15,12,10,${0.5 * s.life})`;
      g.lineWidth = 7;
      g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
    }
    for (const p of this.puffs) {
      const a = 0.45 * p.life;
      g.fillStyle = p.kind === 'smoke' ? `rgba(235,230,220,${a})`
        : p.kind === 'dust' ? `rgba(200,170,120,${a})`
        : `rgba(255,200,80,${a})`;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
    }
  }

  drawScreen(g, viewW, viewH) {
    // Speed lines streak past the edges of the screen at high speed.
    for (const l of this.lines) {
      const a = 0.5 * l.life;
      g.strokeStyle = `rgba(255,255,255,${a})`;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(l.x, l.y);
      g.lineTo(l.x - Math.cos(l.angle) * l.len, l.y - Math.sin(l.angle) * l.len);
      g.stroke();
    }
  }
}
