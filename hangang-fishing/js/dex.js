// 물고기 도감: 지역별 카드, 변종(일반·희귀·황금) 수집, 완성 보상
HG.dex = {
  region: 'hangang',
  back: 'ready',   // 닫으면 돌아갈 상태
  detail: null,    // { id, v, t } 상세 보기
  t: 0,

  open(g) {
    this.back = g.state === 'harbor' ? 'harbor' : 'ready';
    this.region = HG.player.d.region;
    this.detail = null;
    this.t = 0;
    g.charging = false;
    g.setState('dex');
    HG.sfx.play('page');
  },

  close(g) {
    this.detail = null;
    g.setState(this.back);
  },

  update(dt) {
    this.t += dt;
    if (this.detail) this.detail.t += dt;
  },

  // 아직 안 받은 완성 보상 개수 (빨간 점 표시용)
  claimable() {
    return HG.player.dexGoals().filter((x) => x.done && !x.claimed).length;
  },

  claim(key) {
    const got = HG.player.claimDex(key);
    if (!got) return;
    const L = HG.scene.L;
    HG.fx.pop(`+${got.toLocaleString()} 코인`, L.W / 2, L.H * 0.6, 'big');
    HG.fx.confetti(50);
    HG.fx.sparkle(L.W / 2, L.H * 0.6, 20, '#ffe680', 1.5);
    HG.sfx.play('dex');
    HG.sfx.play('sell');
    HG.haptics.notify('SUCCESS');
  },

  draw(ctx, g) {
    const U = HG.U, L = HG.scene.L, P = HG.player;
    const { W, H } = L;
    // 배경
    ctx.fillStyle = '#2f6f9c';
    ctx.fillRect(0, 0, W, H);
    const top = L.safeTop;
    ctx.fillStyle = '#fff8ea';
    U.roundRect(ctx, 10, top + 56, W - 20, H - top - 56 - Math.max(10, L.safeBottom), 22);
    ctx.fill();

    // 제목
    const allIds = Object.keys(CONFIG.fish);
    const found = allIds.filter((id) => P.caughtSpecies(id)).length;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = U.font(22, 900);
    U.strokeText(ctx, '📖 물고기 도감', 18, top + 28, '#fff', '#1d2a3a', 5);
    ctx.font = U.font(14, 800);
    ctx.fillStyle = '#ffe14d';
    ctx.fillText(`${found} / ${allIds.length}종`, 190, top + 29);
    HG.ui.button(ctx, 'dex-close', W - 84, top + 10, 72, 38, {
      label: '✕ 닫기', size: 15, color: '#e8473c',
      onTap: () => this.close(g),
    });

    // 지역 칩
    const regs = CONFIG.regions;
    const cy = top + 68, chipW = (W - 44 - 6 * (regs.length - 1)) / regs.length;
    regs.forEach((r, i) => {
      const sel = this.region === r.id;
      const open = P.d.regions.includes(r.id);
      HG.ui.button(ctx, 'dex-r-' + r.id, 22 + i * (chipW + 6), cy, chipW, 34, {
        label: (open ? '' : '🔒') + r.name, size: 13,
        color: sel ? '#2f7fd6' : '#d6dde5', textColor: sel ? '#fff' : '#3b4a5a',
        onTap: () => { this.region = r.id; HG.sfx.play('page'); },
      });
    });

    // 카드 격자
    const reg = regs.find((r) => r.id === this.region);
    const goals = P.dexGoals();
    const gridTop = cy + 46;
    const rewardH = 118;
    const gridBottom = H - Math.max(10, L.safeBottom) - rewardH - 8;
    const rows = Math.ceil(reg.fish.length / 2);
    const gap = 8;
    const cw = (W - 44 - gap) / 2;
    const ch = Math.min(128, (gridBottom - gridTop - gap * (rows - 1)) / rows);
    reg.fish.forEach((id, i) => {
      const x = 22 + (i % 2) * (cw + gap);
      const y = gridTop + Math.floor(i / 2) * (ch + gap);
      this._card(ctx, g, id, x, y, cw, ch);
    });

    // 보상
    this._rewards(ctx, g, goals, reg, H - Math.max(10, L.safeBottom) - rewardH, rewardH);

    if (this.detail) this._detail(ctx, g);
  },

  _card(ctx, g, id, x, y, w, h) {
    const U = HG.U, P = HG.player;
    const sp = CONFIG.fish[id];
    const got = P.caughtSpecies(id);
    const vs = P.d.stats.variants[id] || {};
    const best = vs.golden ? 'golden' : vs.rare ? 'rare' : 'normal';
    U.roundRect(ctx, x, y, w, h, 14);
    ctx.fillStyle = got ? '#fdf0d8' : '#e6e9ee';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = vs.golden ? '#e0a800' : 'rgba(29,42,58,0.25)';
    ctx.stroke();
    // 터치 영역 (투명 버튼)
    HG.ui.zone('dex-c-' + id, x, y, w, h, () => { this.detail = { id, v: got ? best : 'normal', t: 0 }; HG.sfx.play('page'); });
    const fishH = h - 46;
    const drawSp = got ? HG.fish.variantSp(id, best) : sp;
    const tall = ['octopus', 'jelly', 'crab', 'eldritch', 'squid'].includes(sp.look.body);
    HG.fish.draw(ctx, drawSp, x + w / 2, y + 6 + fishH / 2 - (tall ? 6 : 0), {
      len: Math.min(w * 0.62, fishH * (tall ? 1.1 : 2.2)), silhouette: !got,
      wag: Math.sin(g.t * 3 + id.length) * 0.3, t: g.t,
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = U.font(14, 900);
    ctx.fillStyle = got ? '#1d2a3a' : '#7b8794';
    ctx.fillText(got ? sp.name : '???', x + w / 2, y + h - 33, w - 10);
    // 변종 점 + 기록
    const vy = y + h - 14;
    const keys = Object.keys(CONFIG.variants);
    keys.forEach((k, j) => {
      const dx = x + 16 + j * 15;
      ctx.beginPath();
      ctx.arc(dx, vy, 5, 0, U.TAU);
      ctx.fillStyle = vs[k] ? { normal: '#8a9aa8', rare: '#0ea5e9', golden: '#f0b400' }[k] : 'rgba(29,42,58,0.12)';
      ctx.fill();
    });
    ctx.font = U.font(11, 700);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6b7280';
    ctx.fillText(got ? `${P.d.stats.best[id].toFixed(1)}kg · ${P.d.stats.count[id]}마리` : this._where(sp), x + w - 10, vy, w - 60);
  },

  _rewards(ctx, g, goals, reg, y, h) {
    const U = HG.U, L = HG.scene.L;
    const x = 22, w = L.W - 44;
    const rg = goals.find((q) => q.key === reg.id);
    const rows = [rg, goals.find((q) => q.key === 'rare'), goals.find((q) => q.key === 'golden')];
    rows.forEach((q, i) => {
      const ry = y + i * 38;
      U.roundRect(ctx, x, ry, w, 32, 10);
      ctx.fillStyle = i === 0 ? '#e7f3ff' : '#f3efe6';
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = U.font(12, 800);
      ctx.fillStyle = '#1d2a3a';
      ctx.fillText(q.label, x + 10, ry + 16, 120);
      // 진행 바
      const bx = x + 132, bw = w - 132 - 96;
      U.roundRect(ctx, bx, ry + 11, bw, 10, 5);
      ctx.fillStyle = 'rgba(29,42,58,0.12)';
      ctx.fill();
      const k = U.clamp(q.have / q.need, 0, 1);
      if (k > 0) {
        U.roundRect(ctx, bx, ry + 11, Math.max(10, bw * k), 10, 5);
        ctx.fillStyle = q.done ? '#22a86b' : '#2f7fd6';
        ctx.fill();
      }
      ctx.font = U.font(10, 800);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#374151';
      ctx.fillText(`${q.have}/${q.need}`, bx + bw / 2, ry + 26);
      const btnX = x + w - 90;
      if (q.claimed) {
        ctx.font = U.font(12, 800);
        ctx.fillStyle = '#22a86b';
        ctx.fillText('✓ 받음', btnX + 42, ry + 16);
      } else if (q.done) {
        const p = 1 + Math.sin(g.t * 8) * 0.05;
        ctx.save();
        ctx.translate(btnX + 42, ry + 16);
        ctx.scale(p, p);
        ctx.translate(-(btnX + 42), -(ry + 16));
        HG.ui.button(ctx, 'dex-claim-' + q.key, btnX, ry + 2, 84, 28, {
          label: `받기 🪙${this._short(q.reward)}`, size: 12, color: '#ff7a2f',
          onTap: () => this.claim(q.key),
        });
        ctx.restore();
      } else {
        ctx.font = U.font(12, 800);
        ctx.fillStyle = '#9aa3ad';
        ctx.fillText(`🪙 ${this._short(q.reward)}`, btnX + 42, ry + 16);
      }
    });
  },

  _where(sp) {
    const m = Math.round(sp.minDist * CONFIG.cast.maxMeters);
    return m < 5 ? '가까운 곳' : `${m}m 이상`;
  },

  _short(n) {
    return n >= 10000 ? (n / 10000).toFixed(n % 10000 ? 1 : 0) + '만' : n.toLocaleString();
  },

  _detail(ctx, g) {
    const U = HG.U, L = HG.scene.L, P = HG.player;
    const d = this.detail;
    const sp = CONFIG.fish[d.id];
    const got = P.caughtSpecies(d.id);
    const k = U.clamp(d.t / 0.25, 0, 1);
    ctx.fillStyle = `rgba(8,20,32,${0.6 * k})`;
    ctx.fillRect(0, 0, L.W, L.H);
    HG.ui.zone('dex-detail-bg', 0, 0, L.W, L.H, () => { this.detail = null; });
    const cw = L.W - 40, ch = 420;
    const cx = L.W / 2, cy = L.H * 0.48;
    ctx.save();
    ctx.translate(cx, cy);
    const s = U.easeOutBack(k);
    ctx.scale(s, s);
    U.roundRect(ctx, -cw / 2, -ch / 2, cw, ch, 22);
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1d2a3a';
    ctx.stroke();
    // 카드 영역 탭은 닫지 않음
    ctx.restore();
    if (k >= 1) {
      HG.ui.zone('dex-detail-card', cx - cw / 2, cy - ch / 2, cw, ch, () => {});
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    const has = P.hasVariant(d.id, d.v);
    const vsp = HG.fish.variantSp(d.id, d.v);
    const tall = ['octopus', 'jelly', 'crab', 'eldritch', 'squid'].includes(sp.look.body);
    HG.fish.draw(ctx, vsp, 0, -ch / 2 + 110 - (tall ? 14 : 0), {
      len: tall ? 150 : 210, silhouette: !has, t: g.t,
      wag: Math.sin(g.t * 4) * 0.4, blink: g.t % 3 < 0.12,
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = U.font(26, 900);
    ctx.fillStyle = '#1d2a3a';
    ctx.fillText(got ? vsp.name : '???', 0, -ch / 2 + 214);
    ctx.font = U.font(13, 800);
    const grade = sp.grade;
    const gw = ctx.measureText(grade).width + 18;
    U.roundRect(ctx, -gw / 2, -ch / 2 + 232, gw, 22, 11);
    ctx.fillStyle = HG.hud.GRADE_COLOR[grade] || '#888';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(grade, 0, -ch / 2 + 244);

    ctx.font = U.font(14, 700);
    ctx.fillStyle = '#374151';
    const st = P.d.stats;
    const lines = got ? [
      `무게 ${sp.weight[0]}~${sp.weight[1]}kg · 최고 기록 ${st.best[d.id].toFixed(2)}kg`,
      `잡은 수 ${st.count[d.id]}마리 · ${this._where(sp)}에서 나와요`,
      `“${sp.quotes[Math.floor(this.t / 3) % sp.quotes.length]}”`,
    ] : [
      `아직 못 만났어요`,
      sp.minDist > 0.1 ? `${this._where(sp)}까지 던져 보세요` : '가까운 곳에서도 잡혀요',
      CONFIG.regions.find((r) => r.fish.includes(d.id)).name + '에 살아요',
    ];
    lines.forEach((t, i) => ctx.fillText(t, 0, -ch / 2 + 280 + i * 24, cw - 30));
    ctx.restore();

    // 변종 고르기
    if (k < 1) return;
    const keys = Object.keys(CONFIG.variants);
    const bw = (cw - 40 - 8 * (keys.length - 1)) / keys.length;
    keys.forEach((v, i) => {
      const V = CONFIG.variants[v];
      const own = P.hasVariant(d.id, v);
      HG.ui.button(ctx, 'dex-v-' + v, cx - cw / 2 + 20 + i * (bw + 8), cy + ch / 2 - 62, bw, 44, {
        label: (own ? '' : '🔒') + V.name, sub: own ? `×${V.priceMul}` : '미발견', size: 14,
        color: d.v === v ? { normal: '#6b7280', rare: '#0ea5e9', golden: '#e0a800' }[v] : '#d6dde5',
        textColor: d.v === v ? '#fff' : '#3b4a5a',
        onTap: () => { d.v = v; },
      });
    });
  },
};
