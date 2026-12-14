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
    return {
      id: chosen.id,
      sp,
      kg: Math.round(kg * 100) / 100,
      size: t, // 0~1 상대 크기 (그리기용)
      quote: HG.U.pick(sp.quotes),
    };
  },

  /**
   * 물고기 그리기. 머리가 왼쪽을 봄.
   * o: { len, rot, flip, wag(-1~1 꼬리), face(표정 덮어쓰기), alpha, blink }
   */
  draw(ctx, sp, x, y, o = {}) {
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
    } else {
      ctx.moveTo(-L * 0.18, -H * 0.4);
      ctx.quadraticCurveTo(-L * 0.02, -H * 0.95, L * 0.26, -H * 0.32);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 배지느러미
    ctx.beginPath();
    ctx.moveTo(-L * 0.02, H * 0.42);
    ctx.quadraticCurveTo(L * 0.06, H * 0.8, L * 0.16, H * 0.38);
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

    // 수염 (잉어)
    if (lk.whiskers) {
      ctx.beginPath();
      ctx.moveTo(-L * 0.44, H * 0.1);
      ctx.quadraticCurveTo(-L * 0.52, H * 0.3, -L * 0.46, H * 0.46);
      ctx.moveTo(-L * 0.4, H * 0.13);
      ctx.quadraticCurveTo(-L * 0.43, H * 0.32, -L * 0.36, H * 0.42);
      ctx.stroke();
    }

    this._face(ctx, L, H, lw, face, lk, o);
    ctx.restore();
  },

  _face(ctx, L, H, lw, face, lk, o) {
    const U = HG.U;
    const ex = -L * 0.28, ey = -H * 0.1, er = L * 0.09;

    // 볼터치
    ctx.fillStyle = 'rgba(255,110,120,0.35)';
    ctx.beginPath();
    ctx.ellipse(ex - er * 0.1, ey + er * 1.6, er * 0.7, er * 0.4, 0, 0, U.TAU);
    ctx.fill();

    // 눈 흰자
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = lk.outline;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, U.TAU);
    ctx.fill();
    ctx.stroke();

    // 눈동자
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

    // 눈꺼풀 (거만/화남/깜빡임)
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
    const mx = -L * 0.45, my = H * 0.08;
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
};
