// 물고기: 종 고르기 + 코믹한 얼굴 그리기 (전부 Canvas 도형)

HG.fish = {
  // 지역 물고기 중 던진 거리(d)로 등장 가능한 것만 골라 가중치 랜덤
  roll(regionId, d) {
    const region = CONFIG.regions.find((r) => r.id === regionId);
    const pool = region.fish
      .map((id) => ({ id, sp: CONFIG.fish[id] }))
      .filter((f) => d >= f.sp.minDist)
      .map((f) => ({ ...f, w: f.sp.rarity }));
    const chosen = HG.U.weighted(pool);
    const sp = chosen.sp;
    // 멀리 던질수록 무거운 개체 쪽으로 치우침
    const bias = HG.U.clamp(1.6 - d * 1.1, 0.5, 1.6);
    const t = Math.pow(Math.random(), bias);
    const kg = HG.U.lerp(sp.weight[0], sp.weight[1], t);
    const v = this.rollVariant();
    return {
      id: chosen.id,
      v,
      sp: this.variantSp(chosen.id, v),
      kg: Math.round(kg * 100) / 100,
      size: t, // 0~1 상대 크기 (그리기용)
      quote: HG.U.pick(sp.quotes),
    };
  },

  /**
   * 물고기 그리기. 머리가 왼쪽을 봄.
   * o: { len, rot, flip, wag(-1~1 꼬리), face(표정 덮어쓰기), alpha, blink }
   */
  // ── 변종 ──
  // 변종 고르기 (CONFIG.variants 의 chance 대로)
  rollVariant() {
    let r = Math.random();
    for (const [k, v] of Object.entries(CONFIG.variants)) {
      if ((r -= v.chance) < 0) return k;
    }
    return 'normal';
  },

  _vcache: {},
  // 변종 색으로 바꾼 종 데이터 (sp._v 에 변종 이름)
  variantSp(id, v) {
    const sp = CONFIG.fish[id] || CONFIG.bosses[id];
    if (!v || v === 'normal') return sp;
    const key = id + ':' + v;
    if (this._vcache[key]) return this._vcache[key];
    const lk = { ...sp.look };
    if (v === 'golden') {
      Object.assign(lk, { colorTop: '#c98a00', color: '#ffd23a', belly: '#fff3b0', fin: '#f0a800', outline: '#5a3a00' });
    } else if (v === 'rare') {
      for (const k of ['colorTop', 'color', 'belly', 'fin']) lk[k] = this._hue(lk[k], 165, 1.25);
    }
    const out = { ...sp, look: lk, _v: v, name: CONFIG.variants[v].prefix + sp.name };
    this._vcache[key] = out;
    return out;
  },

  // 16진 색의 색상(hue)을 돌림
  _hue(hex, deg, sat = 1) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (mx + mn) / 2;
    if (mx !== mn) {
      const d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    h = (h + deg / 360) % 1;
    s = Math.min(1, s * sat + 0.1);
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t) => {
      t = (t + 1) % 1;
      return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    };
    const to = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
    return '#' + to(f(h + 1 / 3)) + to(f(h)) + to(f(h - 1 / 3));
  },

  /**
   * 물고기 그리기 (+ 변종이면 반짝이)
   * o.silhouette: 도감에서 아직 못 잡은 종 (검은 그림자)
   */
  draw(ctx, sp, x, y, o = {}) {
    if (o.silhouette) sp = this._silhouette(sp);
    const v = sp._v;
    const L = o.len || 100;
    const t = o.t != null ? o.t : performance.now() / 1000;
    if (v === 'golden' || v === 'rare') {
      const g = ctx.createRadialGradient(x, y, L * 0.1, x, y, L * 0.75);
      const c = v === 'golden' ? '255,215,80' : '120,220,255';
      g.addColorStop(0, `rgba(${c},0.45)`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, L * 0.75, 0, HG.U.TAU);
      ctx.fill();
    }
    this._drawRaw(ctx, sp, x, y, o);
    if (v === 'golden' || v === 'rare') {
      ctx.save();
      ctx.fillStyle = v === 'golden' ? '#fffbe0' : '#e6fbff';
      for (let i = 0; i < 5; i++) {
        const a = i * 1.9 + t * 0.7;
        const k = (Math.sin(t * 3 + i * 2.3) + 1) / 2;
        const px = x + Math.cos(a) * L * 0.45, py = y + Math.sin(a * 1.3) * L * 0.22;
        const r = L * 0.05 * k;
        ctx.beginPath();
        ctx.moveTo(px, py - r * 2);
        ctx.lineTo(px + r * 0.5, py - r * 0.5);
        ctx.lineTo(px + r * 2, py);
        ctx.lineTo(px + r * 0.5, py + r * 0.5);
        ctx.lineTo(px, py + r * 2);
        ctx.lineTo(px - r * 0.5, py + r * 0.5);
        ctx.lineTo(px - r * 2, py);
        ctx.lineTo(px - r * 0.5, py - r * 0.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  },

  _silhouette(sp) {
    if (sp._sil) return sp._sil;
    const c = '#33475b';
    const lk = { ...sp.look, colorTop: c, color: c, belly: '#3d5468', fin: c, outline: '#1d2a3a', pattern: 'none', lure: false };
    sp._sil = { ...sp, look: lk, _v: null };
    return sp._sil;
  },

  _drawRaw(ctx, sp, x, y, o = {}) {
    const U = HG.U;
    const L = o.len || 100;
    const lk = sp.look;
    const H = L * lk.bodyH;
    const lw = Math.max(1.5, L * 0.03);
    const face = o.face || lk.face;

    ctx.save();
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    if (o.flip) ctx.scale(-1, 1);
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = lk.outline;
    ctx.lineWidth = lw;

    // 물고기 모양이 아닌 녀석들 (문어, 오징어, 게 …)
    const special = { octopus: 1, squid: 1, crab: 1, jelly: 1, blob: 1, isopod: 1, eldritch: 1 };
    if (special[lk.body]) {
      const ph = o.t != null ? o.t : performance.now() / 1000;
      this['_' + lk.body](ctx, L, lk, o, lw, face, ph);
      ctx.restore();
      return;
    }

    // 꼬리
    ctx.save();
    ctx.translate(L * 0.4, 0);
    ctx.rotate((o.wag || 0) * 0.45);
    ctx.fillStyle = lk.fin;
    ctx.beginPath();
    ctx.moveTo(-L * 0.04, 0);
    ctx.quadraticCurveTo(L * 0.12, -H * 0.1, L * 0.26, -H * 0.58);
    ctx.quadraticCurveTo(L * 0.17, 0, L * 0.26, H * 0.58);
    ctx.quadraticCurveTo(L * 0.12, H * 0.1, -L * 0.04, 0);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 등지느러미
    ctx.fillStyle = lk.fin;
    ctx.beginPath();
    if (lk.fins === 'spiky') {
      const n = 6;
      ctx.moveTo(-L * 0.2, -H * 0.42);
      for (let i = 0; i <= n; i++) {
        const px = U.lerp(-L * 0.2, L * 0.3, i / n);
        const base = -H * (0.47 - Math.abs(i / n - 0.4) * 0.25);
        ctx.lineTo(px - L * 0.03, base - H * 0.42);
        ctx.lineTo(px + L * 0.04, base);
      }
    } else if (lk.fins === 'fringe' || lk.fins === 'crest') {
      // 몸통 테두리를 따라 이어진 지느러미 (광어/산갈치)
      const k = lk.fins === 'crest' ? 2.6 : 0.22;
      ctx.ellipse(0, 0, L * 0.47, H / 2 + Math.min(H * k, L * 0.06), 0, Math.PI * 1.08, Math.PI * 1.95);
      ctx.lineTo(0, 0);
    } else {
      ctx.moveTo(-L * 0.18, -H * 0.4);
      ctx.quadraticCurveTo(-L * 0.02, -H * 0.95, L * 0.26, -H * 0.32);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 배지느러미
    ctx.beginPath();
    if (lk.fins === 'fringe') {
      ctx.ellipse(0, 0, L * 0.47, H / 2 + Math.min(H * 0.22, L * 0.06), 0, Math.PI * 0.05, Math.PI * 0.92);
      ctx.lineTo(0, 0);
    } else {
      ctx.moveTo(-L * 0.02, H * 0.42);
      ctx.quadraticCurveTo(L * 0.06, H * 0.8, L * 0.16, H * 0.38);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 몸통
    const g = ctx.createLinearGradient(0, -H / 2, 0, H / 2);
    g.addColorStop(0, lk.colorTop);
    g.addColorStop(0.45, lk.color);
    g.addColorStop(1, lk.belly);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.47, H / 2, 0, 0, U.TAU);
    ctx.fill();

    // 무늬 (몸통 안으로 클립)
    ctx.save();
    ctx.clip();
    if (lk.pattern === 'scales') {
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = lw * 0.6;
      const s = L * 0.075;
      for (let row = -2; row <= 2; row++) {
        for (let col = -1; col <= 5; col++) {
          const px = -L * 0.05 + col * s + (row % 2 ? s / 2 : 0);
          const py = row * s * 0.8;
          ctx.beginPath();
          ctx.arc(px, py, s * 0.55, -Math.PI / 2, Math.PI / 2);
          ctx.stroke();
        }
      }
    } else if (lk.pattern === 'stripes') {
      // 고등어 무늬
      ctx.strokeStyle = 'rgba(10,30,40,0.55)';
      ctx.lineWidth = lw * 0.9;
      for (let i = 0; i < 8; i++) {
        const px = -L * 0.12 + i * L * 0.07;
        ctx.beginPath();
        ctx.moveTo(px, -H * 0.5);
        ctx.quadraticCurveTo(px + L * 0.04, -H * 0.3, px, -H * 0.05);
        ctx.stroke();
      }
    } else if (lk.pattern === 'stripe1') {
      // 노란 옆줄 (방어)
      ctx.fillStyle = 'rgba(240,200,60,0.8)';
      ctx.fillRect(-L * 0.5, -H * 0.06, L, H * 0.12);
    } else if (lk.pattern === 'spots') {
      ctx.fillStyle = 'rgba(40,30,10,0.55)';
      const rnd = U.seeded(7);
      for (let i = 0; i < 14; i++) {
        const px = U.lerp(-L * 0.12, L * 0.42, rnd());
        const py = U.lerp(-H * 0.4, H * 0.25, rnd());
        ctx.beginPath();
        ctx.ellipse(px, py, L * (0.02 + rnd() * 0.025), L * (0.015 + rnd() * 0.02), rnd() * 3, 0, U.TAU);
        ctx.fill();
      }
    }
    // 하이라이트
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(-L * 0.05, -H * 0.24, L * 0.28, H * 0.1, -0.05, 0, U.TAU);
    ctx.fill();
    ctx.restore();

    // 몸통 외곽선
    ctx.strokeStyle = lk.outline;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.47, H / 2, 0, 0, U.TAU);
    ctx.stroke();

    // 아가미 선
    ctx.beginPath();
    ctx.arc(-L * 0.08, 0, H * 0.42, Math.PI * 0.72, Math.PI * 1.28);
    ctx.stroke();

    // 옆지느러미
    ctx.fillStyle = lk.fin;
    ctx.beginPath();
    ctx.moveTo(-L * 0.12, H * 0.08);
    ctx.quadraticCurveTo(L * 0.02, H * 0.05, L * 0.04, H * 0.28);
    ctx.quadraticCurveTo(-L * 0.06, H * 0.26, -L * 0.12, H * 0.08);
    ctx.fill();
    ctx.stroke();

    // 가시 (복어)
    if (lk.spikes) {
      ctx.strokeStyle = lk.outline;
      ctx.lineWidth = lw * 0.8;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * U.TAU;
        const ex = Math.cos(a) * L * 0.47, ey = Math.sin(a) * H / 2;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex * 1.12, ey * 1.14);
        ctx.stroke();
      }
      ctx.lineWidth = lw;
    }

    // 초롱 (아귀)
    if (lk.lure) {
      const lx = -L * 0.5, ly = -H * 0.85;
      ctx.beginPath();
      ctx.moveTo(-L * 0.24, -H * 0.45);
      ctx.quadraticCurveTo(-L * 0.3, -H * 1.0, lx, ly);
      ctx.stroke();
      const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, L * 0.12);
      glow.addColorStop(0, 'rgba(255,250,170,0.95)');
      glow.addColorStop(1, 'rgba(255,250,170,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, L * 0.12, 0, U.TAU);
      ctx.fill();
      ctx.fillStyle = '#fff9b0';
      ctx.beginPath();
      ctx.arc(lx, ly, L * 0.04, 0, U.TAU);
      ctx.fill();
      ctx.stroke();
    }

    // 수염 (잉어/메기)
    if (lk.whiskers === 'long') {
      ctx.lineWidth = lw * 0.9;
      ctx.beginPath();
      ctx.moveTo(-L * 0.44, H * 0.0);
      ctx.bezierCurveTo(-L * 0.6, -H * 0.2, -L * 0.7, H * 0.4, -L * 0.6, H * 0.8);
      ctx.moveTo(-L * 0.42, H * 0.1);
      ctx.bezierCurveTo(-L * 0.52, H * 0.3, -L * 0.5, H * 0.7, -L * 0.42, H * 0.9);
      ctx.stroke();
      ctx.lineWidth = lw;
    } else if (lk.whiskers) {
      ctx.beginPath();
      ctx.moveTo(-L * 0.44, H * 0.1);
      ctx.quadraticCurveTo(-L * 0.52, H * 0.3, -L * 0.46, H * 0.46);
      ctx.moveTo(-L * 0.4, H * 0.13);
      ctx.quadraticCurveTo(-L * 0.43, H * 0.32, -L * 0.36, H * 0.42);
      ctx.stroke();
    }

    const er0 = Math.min(L * 0.09, H * 0.5);
    if (lk.twoEyes) this._eye(ctx, -L * 0.14, -H * 0.24, er0 * 0.85, face, lk, lw, o);
    this._face(ctx, L, H, lw, face, lk, o, { ex: -L * 0.28, ey: -H * (lk.twoEyes ? 0.18 : 0.1), er: er0, mx: -L * 0.45, my: H * 0.08 });
    if (lk.teeth) {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) {
        const tx = -L * 0.45 + i * L * 0.025;
        ctx.beginPath();
        ctx.moveTo(tx, H * 0.06);
        ctx.lineTo(tx + L * 0.012, H * 0.2);
        ctx.lineTo(tx + L * 0.024, H * 0.06);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  },

  // 눈 하나 (흰자 + 눈동자 + 눈꺼풀)
  _eye(ctx, ex, ey, er, face, lk, lw, o) {
    const U = HG.U;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = lk.outline;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, U.TAU);
    ctx.fill();
    ctx.stroke();
    let pr = er * 0.55, pdx = -er * 0.25, pdy = 0;
    if (face === 'shock') { pr = er * 0.3; pdx = 0; }
    if (face === 'sad') { pdy = er * 0.25; }
    ctx.fillStyle = '#1b1b22';
    ctx.beginPath();
    ctx.arc(ex + pdx, ey + pdy, pr, 0, U.TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex + pdx - pr * 0.35, ey + pdy - pr * 0.4, pr * 0.35, 0, U.TAU);
    ctx.fill();
    if (face === 'smug' || o.blink) {
      ctx.fillStyle = lk.colorTop;
      ctx.beginPath();
      ctx.arc(ex, ey, er + lw * 0.2, Math.PI, 0);
      if (o.blink) ctx.arc(ex, ey, er + lw * 0.2, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = lk.outline;
      ctx.beginPath();
      ctx.moveTo(ex - er, ey);
      ctx.lineTo(ex + er, ey);
      ctx.stroke();
    }
  },

  // pos: { ex, ey, er (눈), mx, my (입 시작점) }
  _face(ctx, L, H, lw, face, lk, o, pos) {
    const U = HG.U;
    const ex = pos.ex, ey = pos.ey, er = pos.er;

    // 볼터치
    ctx.fillStyle = 'rgba(255,110,120,0.35)';
    ctx.beginPath();
    ctx.ellipse(ex - er * 0.1, ey + er * 1.6, er * 0.7, er * 0.4, 0, 0, U.TAU);
    ctx.fill();

    this._eye(ctx, ex, ey, er, face, lk, lw, o);

    // 눈썹
    ctx.strokeStyle = lk.outline;
    ctx.lineWidth = lw * 1.3;
    ctx.beginPath();
    if (face === 'angry') {
      ctx.moveTo(ex - er * 1.1, ey - er * 1.5);
      ctx.lineTo(ex + er * 0.9, ey - er * 0.95);
    } else if (face === 'sad') {
      ctx.moveTo(ex - er * 1.0, ey - er * 1.0);
      ctx.lineTo(ex + er * 0.9, ey - er * 1.5);
    } else if (face === 'shock') {
      ctx.moveTo(ex - er * 0.9, ey - er * 1.7);
      ctx.quadraticCurveTo(ex, ey - er * 2.1, ex + er * 0.9, ey - er * 1.6);
    } else {
      ctx.moveTo(ex - er * 0.9, ey - er * 1.35);
      ctx.lineTo(ex + er * 0.9, ey - er * 1.45);
    }
    ctx.stroke();
    ctx.lineWidth = lw;

    // 입
    const mx = pos.mx, my = pos.my;
    ctx.strokeStyle = lk.outline;
    if (face === 'shock') {
      ctx.fillStyle = '#5a1a22';
      ctx.beginPath();
      ctx.ellipse(mx + L * 0.03, my, L * 0.035, L * 0.05, 0, 0, U.TAU);
      ctx.fill();
      ctx.stroke();
      // 땀방울
      ctx.fillStyle = '#9fe0ff';
      ctx.beginPath();
      const sx = ex + er * 1.6, sy = ey - er * 1.2;
      ctx.moveTo(sx, sy - er * 0.7);
      ctx.quadraticCurveTo(sx + er * 0.55, sy + er * 0.1, sx, sy + er * 0.4);
      ctx.quadraticCurveTo(sx - er * 0.55, sy + er * 0.1, sx, sy - er * 0.7);
      ctx.fill();
      ctx.stroke();
    } else if (face === 'smug') {
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.quadraticCurveTo(mx + L * 0.06, my + L * 0.04, mx + L * 0.1, my - L * 0.02);
      ctx.stroke();
    } else if (face === 'angry') {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(mx, my - L * 0.015);
      ctx.lineTo(mx + L * 0.09, my - L * 0.03);
      ctx.lineTo(mx + L * 0.08, my + L * 0.03);
      ctx.lineTo(mx + L * 0.005, my + L * 0.03);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 이빨
      ctx.beginPath();
      ctx.moveTo(mx + L * 0.03, my - L * 0.02);
      ctx.lineTo(mx + L * 0.03, my + L * 0.03);
      ctx.moveTo(mx + L * 0.06, my - L * 0.025);
      ctx.lineTo(mx + L * 0.055, my + L * 0.03);
      ctx.lineWidth = lw * 0.6;
      ctx.stroke();
      ctx.lineWidth = lw;
    } else if (face === 'sad') {
      ctx.beginPath();
      ctx.moveTo(mx, my + L * 0.02);
      ctx.quadraticCurveTo(mx + L * 0.05, my - L * 0.03, mx + L * 0.1, my + L * 0.02);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + L * 0.07, my + L * 0.01);
      ctx.stroke();
    }
  },
  // ── 물고기 모양이 아닌 녀석들 ──────────────────────────────
  _grad(ctx, lk, y0, y1) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, lk.colorTop);
    g.addColorStop(0.5, lk.color);
    g.addColorStop(1, lk.belly);
    return g;
  },

  // 굵은 외곽선 있는 곡선 다리
  _limb(ctx, pts, w, lk, lw) {
    for (const pass of [0, 1]) {
      ctx.strokeStyle = pass ? lk.color : lk.outline;
      ctx.lineWidth = pass ? w : w + lw * 2;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      ctx.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]);
      ctx.stroke();
    }
  },

  _octopus(ctx, L, lk, o, lw, face, ph) {
    const U = HG.U;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const bx = U.lerp(-L * 0.24, L * 0.3, i / 7);
      const sw = Math.sin(ph * 4 + i * 1.3) * L * 0.08;
      const curl = (i % 2 ? 1 : -1) * L * 0.1;
      this._limb(ctx, [bx, L * 0.02, bx + sw, L * 0.2, bx - sw, L * 0.34, bx + curl, L * 0.42], L * 0.07, lk, lw);
    }
    ctx.fillStyle = this._grad(ctx, lk, -L * 0.4, L * 0.1);
    ctx.strokeStyle = lk.outline;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(L * 0.05, -L * 0.14, L * 0.3, L * 0.27, 0, 0, U.TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(L * 0.12, -L * 0.28, L * 0.12, L * 0.06, -0.4, 0, U.TAU);
    ctx.fill();
    this._eye(ctx, L * 0.12, -L * 0.04, L * 0.06, face, lk, lw, o);
    this._face(ctx, L, L * 0.6, lw, face, lk, o, { ex: -L * 0.08, ey: -L * 0.05, er: L * 0.07, mx: -L * 0.04, my: L * 0.08 });
  },

  _squid(ctx, L, lk, o, lw, face, ph) {
    const U = HG.U;
    ctx.lineCap = 'round';
    // 다리 8 + 긴 촉수 2
    for (let i = 0; i < 10; i++) {
      const long = i >= 8;
      const by = U.lerp(-L * 0.07, L * 0.07, (i % 8) / 7);
      const ex = long ? -L * 0.62 : -L * 0.46;
      const sw = Math.sin(ph * 5 + i) * L * 0.05;
      this._limb(ctx, [-L * 0.16, by, -L * 0.3, by + sw, -L * 0.38, by * 1.6 - sw, ex, by * 2 + sw], long ? L * 0.025 : L * 0.04, lk, lw);
      if (long) {
        ctx.fillStyle = lk.color;
        ctx.strokeStyle = lk.outline;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.ellipse(ex, by * 2 + sw, L * 0.045, L * 0.025, 0, 0, U.TAU);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.lineWidth = lw;
    ctx.strokeStyle = lk.outline;
    // 몸통(외투막) + 지느러미
    ctx.fillStyle = lk.fin;
    ctx.beginPath();
    ctx.moveTo(L * 0.3, 0);
    ctx.lineTo(L * 0.5, -L * 0.16);
    ctx.lineTo(L * 0.5, L * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = this._grad(ctx, lk, -L * 0.15, L * 0.15);
    ctx.beginPath();
    ctx.moveTo(-L * 0.12, -L * 0.13);
    ctx.quadraticCurveTo(L * 0.3, -L * 0.17, L * 0.5, 0);
    ctx.quadraticCurveTo(L * 0.3, L * 0.17, -L * 0.12, L * 0.13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 머리
    ctx.fillStyle = lk.color;
    ctx.beginPath();
    ctx.ellipse(-L * 0.15, 0, L * 0.09, L * 0.11, 0, 0, U.TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(120,40,20,0.35)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(L * (0.02 + i * 0.07), L * (i % 2 ? 0.05 : -0.04), L * 0.018, 0, U.TAU);
      ctx.fill();
    }
    this._face(ctx, L, L * 0.4, lw, face, lk, o, { ex: -L * 0.16, ey: -L * 0.03, er: L * 0.06, mx: -L * 0.24, my: L * 0.06 });
  },

  _crab(ctx, L, lk, o, lw, face, ph) {
    const U = HG.U;
    ctx.lineCap = 'round';
    // 다리
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const sx = side * L * (0.2 + i * 0.04), sy = L * (0.02 + i * 0.03);
        const kx = side * L * (0.38 + i * 0.03), ky = sy - L * 0.06 + Math.sin(ph * 8 + i) * L * 0.015;
        this._limb(ctx, [sx, sy, kx, ky, kx, ky, kx + side * L * 0.05, ky + L * 0.12], L * 0.03, { ...lk, color: lk.fin }, lw);
      }
    }
    // 집게
    for (const side of [-1, 1]) {
      const cx = side * L * 0.34, cy = -L * 0.24 + Math.sin(ph * 6 + side) * L * 0.02;
      this._limb(ctx, [side * L * 0.18, -L * 0.06, side * L * 0.26, -L * 0.12, cx, cy + L * 0.1, cx, cy + L * 0.05], L * 0.045, { ...lk, color: lk.fin }, lw);
      ctx.fillStyle = lk.fin;
      ctx.strokeStyle = lk.outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(cx, cy, L * 0.09, L * 0.065, side * 0.3, 0, U.TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(cx + side * L * 0.02, cy - L * 0.02);
      ctx.lineTo(cx - side * L * 0.06, cy - L * 0.09);
      ctx.lineTo(cx - side * L * 0.01, cy - L * 0.01);
      ctx.fill();
      ctx.stroke();
    }
    // 등딱지
    ctx.fillStyle = this._grad(ctx, lk, -L * 0.2, L * 0.2);
    ctx.beginPath();
    ctx.moveTo(-L * 0.42, -L * 0.04);
    ctx.quadraticCurveTo(-L * 0.3, -L * 0.22, 0, -L * 0.2);
    ctx.quadraticCurveTo(L * 0.3, -L * 0.22, L * 0.42, -L * 0.04);
    ctx.quadraticCurveTo(L * 0.3, L * 0.16, 0, L * 0.16);
    ctx.quadraticCurveTo(-L * 0.3, L * 0.16, -L * 0.42, -L * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 눈자루
    ctx.lineWidth = lw * 1.2;
    ctx.beginPath();
    ctx.moveTo(-L * 0.08, -L * 0.18);
    ctx.lineTo(-L * 0.09, -L * 0.25);
    ctx.moveTo(L * 0.08, -L * 0.18);
    ctx.lineTo(L * 0.09, -L * 0.25);
    ctx.stroke();
    this._eye(ctx, L * 0.09, -L * 0.28, L * 0.05, face, lk, lw, o);
    this._face(ctx, L, L * 0.5, lw, face, lk, o, { ex: -L * 0.09, ey: -L * 0.28, er: L * 0.05, mx: -L * 0.05, my: -L * 0.02 });
  },

  _jelly(ctx, L, lk, o, lw, face, ph) {
    const U = HG.U;
    ctx.save();
    ctx.globalAlpha *= 0.9;
    ctx.lineCap = 'round';
    ctx.strokeStyle = lk.fin;
    ctx.lineWidth = L * 0.02;
    for (let i = 0; i < 7; i++) {
      const bx = U.lerp(-L * 0.24, L * 0.24, i / 6);
      ctx.beginPath();
      ctx.moveTo(bx, L * 0.04);
      for (let k = 1; k <= 6; k++) {
        ctx.lineTo(bx + Math.sin(ph * 3 + i + k) * L * 0.04, L * 0.04 + k * L * 0.075);
      }
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(0, -L * 0.08, L * 0.05, 0, -L * 0.08, L * 0.45);
    glow.addColorStop(0, 'rgba(220,200,255,0.5)');
    glow.addColorStop(1, 'rgba(220,200,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -L * 0.08, L * 0.45, 0, U.TAU);
    ctx.fill();
    // 갓
    ctx.fillStyle = this._grad(ctx, lk, -L * 0.35, L * 0.05);
    ctx.strokeStyle = lk.outline;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(-L * 0.32, L * 0.04);
    ctx.bezierCurveTo(-L * 0.34, -L * 0.42, L * 0.34, -L * 0.42, L * 0.32, L * 0.04);
    for (let i = 0; i < 6; i++) {
      const x0 = L * 0.32 - (i * L * 0.64) / 6;
      ctx.quadraticCurveTo(x0 - L * 0.053, L * 0.12, x0 - L * 0.107, L * 0.04);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    this._eye(ctx, L * 0.1, -L * 0.12, L * 0.055, face, lk, lw, o);
    this._face(ctx, L, L * 0.6, lw, face, lk, o, { ex: -L * 0.1, ey: -L * 0.12, er: L * 0.055, mx: -L * 0.05, my: -L * 0.02 });
  },

  _blob(ctx, L, lk, o, lw, face, ph) {
    const U = HG.U;
    ctx.fillStyle = lk.fin;
    ctx.beginPath();
    ctx.moveTo(L * 0.38, 0);
    ctx.lineTo(L * 0.52, -L * 0.1 + Math.sin(ph * 6) * L * 0.02);
    ctx.lineTo(L * 0.52, L * 0.1 + Math.sin(ph * 6) * L * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = this._grad(ctx, lk, -L * 0.3, L * 0.3);
    ctx.beginPath();
    ctx.moveTo(-L * 0.4, -L * 0.05);
    ctx.bezierCurveTo(-L * 0.38, -L * 0.36, L * 0.3, -L * 0.3, L * 0.42, 0);
    ctx.bezierCurveTo(L * 0.3, L * 0.3, -L * 0.2, L * 0.36, -L * 0.4, L * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    this._eye(ctx, -L * 0.08, -L * 0.13, L * 0.045, face, lk, lw, o);
    this._face(ctx, L, L * 0.7, lw, face, lk, o, { ex: -L * 0.26, ey: -L * 0.13, er: L * 0.045, mx: -L * 0.3, my: L * 0.2 });
    // 축 처진 코
    ctx.fillStyle = lk.color;
    ctx.strokeStyle = lk.outline;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(-L * 0.25, L * 0.06, L * 0.09, L * 0.11, 0.2, 0, U.TAU);
    ctx.fill();
    ctx.stroke();
  },

  _isopod(ctx, L, lk, o, lw, face, ph) {
    const U = HG.U;
    ctx.lineCap = 'round';
    ctx.strokeStyle = lk.outline;
    ctx.lineWidth = lw;
    for (let i = 0; i < 7; i++) {
      const lx = -L * 0.25 + i * L * 0.08;
      ctx.beginPath();
      ctx.moveTo(lx, L * 0.15);
      ctx.lineTo(lx - L * 0.03 + Math.sin(ph * 10 + i) * L * 0.015, L * 0.27);
      ctx.stroke();
    }
    // 더듬이
    ctx.beginPath();
    ctx.moveTo(-L * 0.4, -L * 0.06);
    ctx.quadraticCurveTo(-L * 0.55, -L * 0.25, -L * 0.48, -L * 0.36);
    ctx.moveTo(-L * 0.42, 0);
    ctx.quadraticCurveTo(-L * 0.6, -L * 0.05, -L * 0.58, -L * 0.2);
    ctx.stroke();
    ctx.fillStyle = this._grad(ctx, lk, -L * 0.24, L * 0.2);
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.44, L * 0.2, 0, Math.PI, 0);
    ctx.quadraticCurveTo(L * 0.44, L * 0.18, 0, L * 0.18);
    ctx.quadraticCurveTo(-L * 0.44, L * 0.18, -L * 0.44, 0);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(40,35,25,0.45)';
    for (let i = 0; i < 7; i++) {
      const sx = -L * 0.22 + i * L * 0.085;
      ctx.beginPath();
      ctx.moveTo(sx, -L * 0.19);
      ctx.quadraticCurveTo(sx + L * 0.03, 0, sx, L * 0.17);
      ctx.stroke();
    }
    this._face(ctx, L, L * 0.5, lw, face, lk, o, { ex: -L * 0.32, ey: -L * 0.06, er: L * 0.055, mx: -L * 0.42, my: L * 0.08 });
  },

  _eldritch(ctx, L, lk, o, lw, face, ph) {
    const U = HG.U;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.05 + (i / 6) * 0.9);
      const bx = Math.cos(a) * L * 0.36, by = Math.sin(a) * L * 0.2;
      const sw = Math.sin(ph * 3 + i * 1.7) * L * 0.12;
      this._limb(ctx, [bx, by, bx * 1.4 + sw, by + L * 0.2, bx * 1.6 - sw, by + L * 0.35, bx * 1.3 + sw, by + L * 0.5], L * 0.06, lk, lw);
    }
    ctx.fillStyle = this._grad(ctx, lk, -L * 0.4, L * 0.3);
    ctx.strokeStyle = lk.outline;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.45, L * 0.33, 0, 0, U.TAU);
    ctx.fill();
    ctx.stroke();
    // 작은 눈들 (제각각 깜빡임)
    const rnd = U.seeded(42);
    for (let i = 0; i < 9; i++) {
      const a = rnd() * U.TAU, r = 0.55 + rnd() * 0.35;
      const x = Math.cos(a) * L * 0.36 * r, y = Math.sin(a) * L * 0.24 * r - L * 0.02;
      if (Math.abs(x) < L * 0.16 && Math.abs(y) < L * 0.16) continue;
      const blink = Math.sin(ph * 2 + i * 7) > 0.92;
      this._eye(ctx, x, y, L * (0.025 + rnd() * 0.02), 'shock', lk, lw * 0.7, { blink });
    }
    this._face(ctx, L, L * 0.66, lw, face, lk, o, { ex: 0, ey: -L * 0.06, er: L * 0.13, mx: -L * 0.08, my: L * 0.16 });
  },
};
