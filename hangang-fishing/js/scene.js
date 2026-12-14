// 배경(한강), 선착장, 낚시꾼, 낚싯대 그리기 + 화면 배치(원근) 계산

HG.scene = {
  L: null, // layout

  layout(W, H, safeTop, safeBottom) {
    const pierTop = H - 175 - safeBottom * 0.4;
    const horizonY = Math.max(safeTop + 150, H * 0.27);
    const L = {
      W, H, safeTop, safeBottom,
      horizonY,
      pierTop,
      nearY: pierTop - 40,
      farY: horizonY + 24,
      player: { x: W * 0.42, y: pierTop + 92 },
    };
    L.rodBase = { x: L.player.x + 30, y: L.player.y - 48 };
    this.L = L;
    this._buildBackground();
    return L;
  },

  // 거리 d(0~1) → 화면 y / 원근 배율
  distToY(d) {
    const L = this.L;
    return HG.U.lerp(L.nearY, L.farY, Math.pow(HG.U.clamp(d, 0, 1.05), 0.8));
  },
  distToScale(d) {
    return HG.U.lerp(1, 0.38, HG.U.clamp(d, 0, 1.05));
  },
  // 좌우 위치 lx(-1~1) + 거리 → 화면 x
  lateralToX(lx, d) {
    const L = this.L;
    return L.W / 2 + lx * L.W * 0.46 * this.distToScale(d);
  },
  xToLateral(x, d) {
    const L = this.L;
    return (x - L.W / 2) / (L.W * 0.46 * this.distToScale(d));
  },

  _buildBackground() {
    const L = this.L;
    const rnd = HG.U.seeded(20240607);
    // 스카이라인 (두 겹)
    this.buildings = [];
    for (let layer = 0; layer < 2; layer++) {
      let x = -10;
      while (x < L.W + 10) {
        const w = 14 + rnd() * 26;
        const h = (layer === 0 ? 30 : 16) + rnd() * (layer === 0 ? 55 : 35);
        const tall = rnd() < 0.12 ? 30 + rnd() * 30 : 0;
        this.buildings.push({ layer, x, w, h: h + tall, win: rnd() });
        x += w + (layer === 0 ? 1 + rnd() * 6 : rnd() * 3);
      }
    }
    this.clouds = [];
    for (let i = 0; i < 5; i++) {
      this.clouds.push({
        x: rnd() * L.W,
        y: L.safeTop + 30 + rnd() * (L.horizonY - L.safeTop - 110),
        s: 0.6 + rnd() * 0.8,
        v: 3 + rnd() * 6,
      });
    }
    this.waves = [];
    for (let i = 0; i < 70; i++) {
      this.waves.push({ u: rnd(), v: rnd(), len: 0.5 + rnd(), ph: rnd() * 6 });
    }
  },

  drawBackground(ctx, t) {
    const L = this.L, U = HG.U;
    const { W, H, horizonY } = L;

    // 하늘
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, '#5fb6f0');
    sky.addColorStop(0.7, '#a9dcf7');
    sky.addColorStop(1, '#e4f4fb');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizonY + 2);

    // 해
    const sx = W * 0.78, sy = L.safeTop + 70;
    const sg = ctx.createRadialGradient(sx, sy, 6, sx, sy, 70);
    sg.addColorStop(0, 'rgba(255,250,215,1)');
    sg.addColorStop(0.35, 'rgba(255,240,170,0.7)');
    sg.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, 70, 0, U.TAU);
    ctx.fill();

    // 구름
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const c of this.clouds) {
      const x = ((c.x + t * c.v) % (W + 160)) - 80;
      this._cloud(ctx, x, c.y, c.s);
    }

    // 스카이라인
    const base = horizonY - 8;
    for (const b of this.buildings) {
      ctx.fillStyle = b.layer === 0 ? '#9db6c9' : '#7f99ae';
      ctx.fillRect(b.x, base - b.h, b.w, b.h + 8);
      if (b.layer === 1 && b.win > 0.4) {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        for (let wy = base - b.h + 4; wy < base - 2; wy += 6) {
          for (let wx = b.x + 3; wx < b.x + b.w - 3; wx += 5) ctx.fillRect(wx, wy, 2, 2);
        }
      }
    }

    // 강 건너 둔치
    ctx.fillStyle = '#6f9e5a';
    ctx.fillRect(0, base - 1, W, horizonY - base + 1);

    // 다리 (아치 + 상판)
    const deckY = horizonY - 22;
    ctx.strokeStyle = '#d8dee6';
    ctx.lineWidth = 2;
    const span = 78;
    for (let x0 = -20; x0 < W + span; x0 += span) {
      ctx.beginPath();
      ctx.moveTo(x0, deckY + 1);
      ctx.quadraticCurveTo(x0 + span / 2, deckY - 22, x0 + span, deckY + 1);
      ctx.stroke();
      ctx.beginPath();
      for (let k = 1; k < 6; k++) {
        const hx = x0 + (span * k) / 6;
        const tt = k / 6;
        const ay = deckY + 1 - 22 * 4 * tt * (1 - tt) * 0.5 * 2;
        ctx.moveTo(hx, ay);
        ctx.lineTo(hx, deckY);
      }
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.lineWidth = 2;
      // 교각
      ctx.fillStyle = '#b9c2cc';
      ctx.fillRect(x0 - 3, deckY, 6, horizonY - deckY);
    }
    ctx.fillStyle = '#c7ced7';
    ctx.fillRect(0, deckY, W, 5);
    ctx.fillStyle = '#9aa4ae';
    ctx.fillRect(0, deckY + 5, W, 2);

    // 강물
    const water = ctx.createLinearGradient(0, horizonY, 0, H);
    water.addColorStop(0, '#8fc3d8');
    water.addColorStop(0.08, '#5e9fbf');
    water.addColorStop(0.6, '#3a7aa0');
    water.addColorStop(1, '#245b80');
    ctx.fillStyle = water;
    ctx.fillRect(0, horizonY, W, H - horizonY);

    // 다리 그림자 반사
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, horizonY + 2, W, 3);

    // 물결
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineCap = 'round';
    for (const w of this.waves) {
      const v = w.v;
      const y = horizonY + 6 + (L.pierTop - horizonY) * Math.pow(v, 1.5);
      const s = this.distToScale(1 - Math.pow(v, 1.5));
      const x = ((w.u * (W + 60) + t * 6 * s) % (W + 60)) - 30;
      const len = (10 + 18 * w.len) * s;
      const a = 0.25 + 0.35 * Math.max(0, Math.sin(t * 1.5 + w.ph));
      ctx.globalAlpha = a;
      ctx.lineWidth = 1 + 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(x - len / 2, y);
      ctx.quadraticCurveTo(x, y - 2 * s, x + len / 2, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },

  _cloud(ctx, x, y, s) {
    ctx.beginPath();
    ctx.arc(x, y, 14 * s, 0, HG.U.TAU);
    ctx.arc(x + 16 * s, y - 7 * s, 17 * s, 0, HG.U.TAU);
    ctx.arc(x + 34 * s, y, 13 * s, 0, HG.U.TAU);
    ctx.rect(x, y, 34 * s, 13 * s);
    ctx.fill();
  },

  // 선착장 + 낚시꾼 + 소품
  drawPier(ctx, t, rodTip, opts = {}) {
    const L = this.L, U = HG.U;
    const { W, H, pierTop } = L;

    // 물에 비친 선착장 그림자
    ctx.fillStyle = 'rgba(10,40,60,0.25)';
    ctx.fillRect(0, pierTop - 6, W, 6);

    // 데크
    const wood = ctx.createLinearGradient(0, pierTop, 0, H);
    wood.addColorStop(0, '#b98552');
    wood.addColorStop(1, '#8a5c33');
    ctx.fillStyle = wood;
    ctx.fillRect(0, pierTop, W, H - pierTop);
    ctx.strokeStyle = 'rgba(70,40,15,0.45)';
    ctx.lineWidth = 2;
    for (let y = pierTop + 14, i = 0; y < H; y += 26, i++) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      // 판자 이음새
      for (let x = (i % 2) * 60 + 30; x < W; x += 120) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 26);
        ctx.stroke();
      }
    }
    // 앞 모서리
    ctx.fillStyle = '#6e4524';
    ctx.fillRect(0, pierTop, W, 7);
    // 계류 말뚝
    for (const bx of [22, W - 22]) {
      ctx.fillStyle = '#5b3a1f';
      U.roundRect(ctx, bx - 9, pierTop - 16, 18, 30, 5);
      ctx.fill();
      ctx.fillStyle = '#7a5130';
      ctx.beginPath();
      ctx.ellipse(bx, pierTop - 16, 9, 4, 0, 0, U.TAU);
      ctx.fill();
    }

    // 아이스박스 (3단계에서 무게 표시)
    const cx = W * 0.75, cy = pierTop + 70;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 34, 44, 8, 0, 0, U.TAU);
    ctx.fill();
    ctx.fillStyle = '#f4f7fa';
    U.roundRect(ctx, cx - 40, cy - 8, 80, 42, 6);
    ctx.fill();
    ctx.fillStyle = '#2f7fd6';
    U.roundRect(ctx, cx - 43, cy - 20, 86, 16, 5);
    ctx.fill();
    ctx.fillStyle = '#1f5fa8';
    ctx.fillRect(cx - 14, cy - 26, 28, 7);
    ctx.fillStyle = '#2f7fd6';
    ctx.fillRect(cx - 40, cy + 12, 80, 5);
    if (opts.cooler) opts.cooler(ctx, cx, cy);

    // 양동이
    const bx = W * 0.14, by = pierTop + 78;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(bx, by + 24, 22, 6, 0, 0, U.TAU);
    ctx.fill();
    ctx.fillStyle = '#e8584a';
    ctx.beginPath();
    ctx.moveTo(bx - 20, by - 14);
    ctx.lineTo(bx + 20, by - 14);
    ctx.lineTo(bx + 15, by + 24);
    ctx.lineTo(bx - 15, by + 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b8392d';
    ctx.beginPath();
    ctx.ellipse(bx, by - 14, 20, 5, 0, 0, U.TAU);
    ctx.fill();

    this.drawPlayer(ctx, t, rodTip, opts);
  },

  // 뒷모습 낚시꾼 (접이식 의자에 앉음)
  drawPlayer(ctx, t, rodTip, opts) {
    const L = this.L, U = HG.U;
    const { x, y } = L.player;
    const breathe = Math.sin(t * 2) * 1;
    const lean = opts.lean || 0; // -1(뒤로) ~ 1(앞으로)

    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y + 40, 46, 9, 0, 0, U.TAU);
    ctx.fill();

    // 의자
    ctx.strokeStyle = '#3d3d46';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 26, y + 40);
    ctx.lineTo(x + 22, y + 6);
    ctx.moveTo(x + 26, y + 40);
    ctx.lineTo(x - 22, y + 6);
    ctx.stroke();
    ctx.fillStyle = '#2e6b4f';
    U.roundRect(ctx, x - 30, y + 2, 60, 10, 4);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y + 4);
    ctx.rotate(lean * 0.08);
    ctx.translate(-x, -(y + 4));

    // 몸통 (조끼)
    const by = y - 4 + breathe;
    ctx.fillStyle = '#3d6fb8';
    ctx.beginPath();
    ctx.moveTo(x - 30, by + 6);
    ctx.quadraticCurveTo(x - 34, by - 40, x - 18, by - 52);
    ctx.lineTo(x + 18, by - 52);
    ctx.quadraticCurveTo(x + 34, by - 40, x + 30, by + 6);
    ctx.closePath();
    ctx.fill();
    // 조끼 주머니/등판
    ctx.fillStyle = '#e9b949';
    U.roundRect(ctx, x - 22, by - 46, 44, 40, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    U.roundRect(ctx, x - 16, by - 26, 13, 12, 3);
    ctx.fill();
    U.roundRect(ctx, x + 3, by - 26, 13, 12, 3);
    ctx.fill();

    // 팔 (오른팔은 낚싯대 쪽)
    const hand = L.rodBase;
    ctx.strokeStyle = '#3d6fb8';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 22, by - 44);
    ctx.quadraticCurveTo(x + 36, by - 30, hand.x, hand.y + 4);
    ctx.moveTo(x - 22, by - 44);
    ctx.quadraticCurveTo(x - 6, by - 20, hand.x - 8, hand.y + 14);
    ctx.stroke();

    // 머리 (뒷모습)
    const hy = by - 66;
    ctx.fillStyle = '#f0c9a0';
    ctx.beginPath();
    ctx.ellipse(x - 17, hy + 2, 4, 6, 0, 0, U.TAU);
    ctx.ellipse(x + 17, hy + 2, 4, 6, 0, 0, U.TAU);
    ctx.fill();
    ctx.fillStyle = '#2a2220';
    ctx.beginPath();
    ctx.arc(x, hy, 17, 0, U.TAU);
    ctx.fill();
    // 벙거지 모자
    ctx.fillStyle = '#f1e3b5';
    ctx.beginPath();
    ctx.ellipse(x, hy - 6, 27, 8, 0, 0, U.TAU);
    ctx.fill();
    ctx.fillStyle = '#e8d49a';
    ctx.beginPath();
    ctx.moveTo(x - 16, hy - 6);
    ctx.quadraticCurveTo(x - 16, hy - 26, x, hy - 26);
    ctx.quadraticCurveTo(x + 16, hy - 26, x + 16, hy - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c94f3d';
    ctx.fillRect(x - 16, hy - 12, 32, 5);
    ctx.restore();

    // 낚싯대
    this.drawRod(ctx, rodTip, opts.bend || 0);

    // 손 (낚싯대 위)
    ctx.fillStyle = '#f0c9a0';
    ctx.beginPath();
    ctx.arc(hand.x, hand.y + 4, 6, 0, U.TAU);
    ctx.arc(hand.x - 8, hand.y + 14, 6, 0, U.TAU);
    ctx.fill();
  },

  drawRod(ctx, tip, bend) {
    const b = this.L.rodBase;
    // 손잡이 쪽 뒤로 조금 빠진 지점
    const dx = tip.x - b.x, dy = tip.y - b.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len, ny = dy / len;
    const butt = { x: b.x - nx * 26, y: b.y - ny * 26 };
    // 휨: 끝이 앞(화면 위)쪽으로 처짐 → 수직 벡터
    const px = -ny, py = nx;
    const cx = b.x + dx * 0.55 + px * bend * 40;
    const cy = b.y + dy * 0.55 + py * bend * 40;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(butt.x, butt.y);
    ctx.lineTo(b.x + nx * 18, b.y + ny * 18);
    ctx.stroke();
    ctx.strokeStyle = '#2b2f3a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.quadraticCurveTo(cx, cy, tip.x, tip.y);
    ctx.stroke();
    ctx.strokeStyle = '#d94c3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const tx = HG.U.lerp(cx, tip.x, 0.75), ty = HG.U.lerp(cy, tip.y, 0.75);
    ctx.moveTo(tx, ty);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    // 릴
    ctx.fillStyle = '#c9ccd3';
    ctx.beginPath();
    ctx.arc(b.x - nx * 6 + px * 9, b.y - ny * 6 + py * 9, 7, 0, HG.U.TAU);
    ctx.fill();
    ctx.fillStyle = '#7a7f8a';
    ctx.beginPath();
    ctx.arc(b.x - nx * 6 + px * 9, b.y - ny * 6 + py * 9, 3, 0, HG.U.TAU);
    ctx.fill();
  },
};
