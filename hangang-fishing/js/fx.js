// 이펙트: 물보라 파티클, 글자 팝업, 물결 링, 화면 흔들림
HG.fx = {
  parts: [],
  pops: [],
  rings: [],
  confettis: [],
  stars: [],
  shakeMag: 0,
  flashA: 0,

  reset() {
    this.parts.length = 0;
    this.pops.length = 0;
    this.rings.length = 0;
    this.shakeMag = 0;
  },

  splash(x, y, n = 12, s = 1, color = '#e9f7ff') {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + HG.U.rand(-1.1, 1.1);
      const v = HG.U.rand(60, 170) * s;
      this.parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        g: 420 * s, life: HG.U.rand(0.4, 0.8), max: 0.8,
        r: HG.U.rand(1.5, 3.5) * s, color,
      });
    }
    this.ring(x, y, s);
  },

  ring(x, y, s = 1) {
    this.rings.push({ x, y, s, t: 0, max: 0.9 });
  },

  // style: 'good' | 'bad' | 'info' | 'big'
  pop(text, x, y, style = 'info') {
    this.pops.push({ text, x, y, t: 0, max: style === 'big' ? 1.3 : 1.0, style });
  },

  // 화면 전체 하얗게 번쩍 (a: 0~1)
  flash(a = 0.4) {
    this.flashA = Math.max(this.flashA, a);
  },

  // 위에서 쏟아지는 색종이
  confetti(n = 70) {
    const L = HG.scene.L, U = HG.U;
    const cols = ['#ff5a3c', '#ffd23a', '#22a86b', '#2f7fd6', '#a855f7', '#ff7ab6'];
    for (let i = 0; i < n; i++) {
      this.confettis.push({
        x: U.rand(0, L.W), y: U.rand(-L.H * 0.3, -10),
        vx: U.rand(-40, 40), vy: U.rand(80, 200),
        rot: U.rand(0, 6), vr: U.rand(-8, 8),
        w: U.rand(5, 9), h: U.rand(8, 14), color: U.pick(cols), life: U.rand(2.5, 4),
      });
    }
  },

  // 반짝이 별이 퍼짐
  sparkle(x, y, n = 10, color = '#fff3a0', spread = 1) {
    const U = HG.U;
    for (let i = 0; i < n; i++) {
      const a = U.rand(0, U.TAU), v = U.rand(40, 150) * spread;
      this.stars.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: U.rand(3, 7), life: U.rand(0.5, 1), max: 1, color });
    }
  },

  shake(mag) {
    this.shakeMag = Math.max(this.shakeMag, mag);
  },

  update(dt) {
    for (const p of this.parts) {
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < r.max);
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter((p) => p.t < p.max);
    this.shakeMag = Math.max(0, this.shakeMag - dt * 30);
    this.flashA = Math.max(0, this.flashA - dt * 4);
    for (const c of this.confettis) {
      c.x += (c.vx + Math.sin(c.rot) * 30) * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      c.life -= dt;
    }
    this.confettis = this.confettis.filter((c) => c.life > 0);
    for (const s of this.stars) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.94;
      s.vy *= 0.94;
      s.life -= dt;
    }
    this.stars = this.stars.filter((s) => s.life > 0);
  },

  // 맨 위 레이어 (카드·UI 위): 색종이, 번쩍임. 흔들림 없이 그림
  drawOverlay(ctx, W, H) {
    const U = HG.U;
    for (const c of this.confettis) {
      ctx.save();
      ctx.globalAlpha = U.clamp(c.life, 0, 1);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.scale(1, Math.abs(Math.cos(c.rot * 1.3)) + 0.2);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    if (this.flashA > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${this.flashA * 0.8})`;
      ctx.fillRect(-20, -20, W + 40, H + 40);
    }
  },

  shakeOffset() {
    if (this.shakeMag <= 0) return { x: 0, y: 0 };
    return { x: HG.U.rand(-1, 1) * this.shakeMag, y: HG.U.rand(-1, 1) * this.shakeMag };
  },

  drawWater(ctx) {
    ctx.lineWidth = 1.5;
    for (const r of this.rings) {
      const k = r.t / r.max;
      ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, (6 + 34 * k) * r.s, (2 + 10 * k) * r.s, 0, 0, HG.U.TAU);
      ctx.stroke();
    }
  },

  drawTop(ctx) {
    const U = HG.U;
    for (const p of this.parts) {
      ctx.globalAlpha = U.clamp(p.life / 0.3, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, U.TAU);
      ctx.fill();
    }
    for (const s of this.stars) {
      ctx.globalAlpha = U.clamp(s.life / 0.4, 0, 1);
      ctx.fillStyle = s.color;
      this._star4(ctx, s.x, s.y, s.r * (0.6 + 0.4 * Math.sin(s.life * 20)));
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this.pops) {
      const k = p.t / p.max;
      const scale = k < 0.15 ? U.easeOutBack(k / 0.15) : 1;
      const y = p.y - 40 * U.easeOutCubic(k);
      ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      const size = { good: 24, bad: 22, info: 18, big: 34 }[p.style];
      const fill = { good: '#ffe14d', bad: '#ff6b5a', info: '#ffffff', big: '#ffe14d' }[p.style];
      ctx.save();
      ctx.translate(p.x, y);
      ctx.scale(scale, scale);
      ctx.font = U.font(size, 900);
      U.strokeText(ctx, p.text, 0, 0, fill, '#1d2a3a', 5);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  },

  _star4(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 2);
    ctx.lineTo(x + r * 0.45, y - r * 0.45);
    ctx.lineTo(x + r * 2, y);
    ctx.lineTo(x + r * 0.45, y + r * 0.45);
    ctx.lineTo(x, y + r * 2);
    ctx.lineTo(x - r * 0.45, y + r * 0.45);
    ctx.lineTo(x - r * 2, y);
    ctx.lineTo(x - r * 0.45, y - r * 0.45);
    ctx.closePath();
    ctx.fill();
  },
};
