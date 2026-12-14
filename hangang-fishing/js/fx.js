// 이펙트: 물보라 파티클, 글자 팝업, 물결 링, 화면 흔들림
HG.fx = {
  parts: [],
  pops: [],
  rings: [],
  shakeMag: 0,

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
};
