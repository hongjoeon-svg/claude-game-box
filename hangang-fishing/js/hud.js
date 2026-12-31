// 화면 UI: 상단 정보, 파워 게이지, 텐션 게이지, 안내 문구, 실패 배너, 획득 카드
HG.hud = {
  coinShown: null,
  GRADE_COLOR: { 흔함: '#8a9aa8', 보통: '#3b82f6', 희귀: '#a855f7', 전설: '#f59e0b', 보스: '#e8473c' },

  draw(ctx, g) {
    const L = HG.scene.L;
    this._topBar(ctx, g, L);
    if (g.state === 'harbor') return;
    if (g.state === 'ready' && !g.charging && !g.modal) {
      this._harborButton(ctx, g, L);
      this._bossButton(ctx, g, L);
    }
    if (g.state === 'boss' || g.state === 'bossIntro') HG.boss.drawHud(ctx, g);
    if (g.state === 'ready' && g.charging) this._powerGauge(ctx, g, L);
    if (g.state === 'reeling') {
      this._reelPanel(ctx, g, L);
      HG.combat.drawHud(ctx, g);
    }
    this._hint(ctx, g, L);
    if (g.state === 'retrieve' && g.msg) this._banner(ctx, g, L);
    if (g.state === 'caught') this._card(ctx, g, L);
    if (g.toastMsg) this._toast(ctx, g, L);
    if (g.modal) this._modal(ctx, g, L);
  },

  _toast(ctx, g, L) {
    const U = HG.U;
    const k = g.toastMsg.t;
    const a = k < 0.2 ? k / 0.2 : k > 3 ? 1 - (k - 3) / 0.5 : 1;
    ctx.save();
    ctx.globalAlpha = U.clamp(a, 0, 1);
    ctx.font = U.font(14, 800);
    const lines = this._wrap(ctx, g.toastMsg.text, L.W - 80);
    const h = 18 + lines.length * 20;
    const y = L.H - L.safeBottom - 64 - h;
    U.roundRect(ctx, 24, y, L.W - 48, h, 14);
    ctx.fillStyle = 'rgba(20,30,45,0.9)';
    ctx.fill();
    ctx.fillStyle = '#ffe14d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((ln, i) => ctx.fillText(ln, L.W / 2, y + 19 + i * 20));
    ctx.restore();
  },

  // 글자 폭 기준 줄바꿈 (한글은 글자 단위)
  _wrap(ctx, text, maxW) {
    const lines = [];
    let cur = '';
    for (const ch of text) {
      if (ctx.measureText(cur + ch).width > maxW && cur) {
        lines.push(cur);
        cur = ch.trim() ? ch : '';
      } else cur += ch;
    }
    if (cur) lines.push(cur);
    return lines;
  },

  // 아이스박스 팝업: 거의 참 / 넘침
  _modal(ctx, g, L) {
    const U = HG.U, P = HG.player;
    const m = g.modal;
    if (m.type === 'unlock') return this._unlockModal(ctx, g, L, m);
    const k = U.clamp(m.t / 0.3, 0, 1);
    ctx.fillStyle = `rgba(8,20,32,${0.55 * k})`;
    ctx.fillRect(0, 0, L.W, L.H);
    const cw = L.W - 48, ch = m.type === 'overflow' ? 396 : 236;
    const cx = L.W / 2, cy = L.H * 0.45;
    const s = U.easeOutBack(k);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    U.roundRect(ctx, -cw / 2, -ch / 2, cw, ch, 22);
    ctx.fillStyle = '#f2f8ff';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1d2a3a';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const cap = P.coolerCap(), wgt = P.basketWeight();
    let y = -ch / 2 + 40;
    ctx.font = U.font(23, 900);
    ctx.fillStyle = m.type === 'overflow' ? '#e8473c' : '#1d2a3a';
    ctx.fillText(m.type === 'overflow' ? '아이스박스가 넘쳤다!' : '🧊 아이스박스가 거의 찼어요', 0, y);
    y += 36;
    if (m.type === 'overflow') {
      const groups = {};
      for (const f of m.escaped) groups[f.id] = (groups[f.id] || 0) + 1;
      const txt = Object.entries(groups).map(([id, n]) => `${CONFIG.fish[id].name} ${n}마리`).join(', ');
      ctx.font = U.font(16, 800);
      ctx.fillStyle = '#374151';
      ctx.fillText(`${txt}가 탈출했어요`, 0, y, cw - 30);
      y += 50;
      const sp = CONFIG.fish[m.escaped[0].id];
      HG.fish.draw(ctx, sp, -30, y, { len: 80, face: 'smug', wag: Math.sin(g.t * 10) * 0.5, rot: Math.sin(g.t * 3) * 0.2 });
      ctx.font = U.font(15, 800);
      U.roundRect(ctx, 20, y - 30, 104, 30, 10);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#1d2a3a';
      ctx.fillText('자유다~!', 72, y - 15);
      y += 52;
    } else {
      ctx.font = U.font(15, 700);
      ctx.fillStyle = '#4b5563';
      ctx.fillText('더 담으면 넘쳐서 물고기가 도망가요!', 0, y);
      y += 24;
    }
    // 무게 바
    const bw = cw - 60;
    U.roundRect(ctx, -bw / 2, y, bw, 22, 11);
    ctx.fillStyle = 'rgba(29,42,58,0.12)';
    ctx.fill();
    const ratio = U.clamp(wgt / cap, 0, 1);
    U.roundRect(ctx, -bw / 2, y, Math.max(22, bw * ratio), 22, 11);
    ctx.fillStyle = ratio >= CONFIG.cooler.warnRatio ? '#f97316' : '#2f7fd6';
    ctx.fill();
    ctx.font = U.font(13, 900);
    ctx.fillStyle = '#1d2a3a';
    ctx.fillText(`${wgt.toFixed(1)} / ${cap}kg`, 0, y + 37);
    ctx.restore();

    if (k < 1) return; // 다 펼쳐진 뒤에 버튼
    const by = cy + ch / 2 - 70;
    if (m.type === 'overflow' && CONFIG.ads.enabled && P.d.lastEscaped.length) {
      HG.ui.button(ctx, 'modal-revive', cx - cw / 2 + 12, by - 66, cw - 24, 54, {
        label: '📺 광고 보고 되살려서 팔기', size: 17, color: '#8b5cf6',
        onTap: () => g.reviveEscaped(),
      });
    }
    const bw2 = (cw - 36) / 2;
    HG.ui.button(ctx, 'modal-harbor', cx - cw / 2 + 12, by, bw2, 54, {
      label: '⚓ 팔러 가기', size: 17, color: '#ff7a2f',
      onTap: () => { g.closeModal(); g.goHarbor(); },
    });
    HG.ui.button(ctx, 'modal-keep', cx + 6, by, bw2, 54, {
      label: '🎣 계속 낚시', size: 17, color: '#22a86b',
      onTap: () => g.closeModal(),
    });
  },

  // 새 지역 해금
  _unlockModal(ctx, g, L, m) {
    const U = HG.U;
    const k = U.clamp(m.t / 0.3, 0, 1);
    ctx.fillStyle = `rgba(8,20,32,${0.6 * k})`;
    ctx.fillRect(0, 0, L.W, L.H);
    const cw = L.W - 48, ch = 270;
    const cx = L.W / 2, cy = L.H * 0.45;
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
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = U.font(16, 900);
    ctx.fillStyle = '#22a86b';
    ctx.fillText('🗺 새 지역 해금!', 0, -ch / 2 + 36);
    ctx.font = U.font(32, 900);
    ctx.fillStyle = '#1d2a3a';
    ctx.fillText(m.region.name, 0, -ch / 2 + 78);
    ctx.font = U.font(15, 700);
    ctx.fillStyle = '#4b5563';
    ctx.fillText(m.region.desc, 0, -ch / 2 + 116, cw - 30);
    if (m.region.id === 'deepsea') {
      ctx.fillStyle = '#c2410c';
      ctx.font = U.font(14, 800);
      ctx.fillText('🚀 로켓 작살 구매 가능!', 0, -ch / 2 + 144);
    }
    ctx.restore();
    if (k < 1) return;
    const by = cy + ch / 2 - 70;
    const bw2 = (cw - 36) / 2;
    HG.ui.button(ctx, 'unlock-go', cx - cw / 2 + 12, by, bw2, 54, {
      label: '🚤 가보자!', size: 17, color: '#22a86b',
      onTap: () => { g.closeModal(); g.travel(m.region.id); },
    });
    HG.ui.button(ctx, 'unlock-later', cx + 6, by, bw2, 54, {
      label: '나중에', size: 17, color: '#6b7280',
      onTap: () => g.closeModal(),
    });
  },

  _pill(ctx, x, y, w, h, fill = 'rgba(20,40,60,0.55)') {
    HG.U.roundRect(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  },

  _topBar(ctx, g, L) {
    const U = HG.U;
    const y = L.safeTop + 10;
    const region = HG.player.region();
    ctx.textBaseline = 'middle';

    ctx.font = U.font(16, 800);
    this._pill(ctx, 12, y, ctx.measureText('📍 ' + region.name).width + 26, 34);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.fillText('📍 ' + region.name, 24, y + 18);

    // 코인 (숫자가 굴러 올라감)
    const coins = HG.player.d.coins;
    if (this.coinShown == null) this.coinShown = coins;
    const diff = coins - this.coinShown;
    this.coinShown = Math.abs(diff) < 1 ? coins : this.coinShown + diff * 0.12;
    const label = `🪙 ${Math.round(this.coinShown).toLocaleString()}`;
    ctx.font = U.font(16, 900);
    const w = Math.max(84, ctx.measureText(label).width + 28);
    this._pill(ctx, L.W - 12 - w, y, w, 34);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText(label, L.W - 26, y + 18);
    this._coinPill = { x: L.W - 12 - w / 2, y: y + 17 };

    // 도감 · 소리 버튼 (낚시 대기 중이거나 항구에서만)
    if ((g.state === 'ready' && !g.charging && !g.modal) || g.state === 'harbor') {
      // 항구에선 가게 간판·상인을 피해 코인 아래로
      const harbor = g.state === 'harbor';
      const sx = harbor ? L.W - 12 - 40 : L.W - 12 - w - 8 - 40;
      const by = harbor ? y + 42 : y;
      HG.ui.button(ctx, 'sound', sx, by, 40, 34, {
        label: HG.sfx.on ? '🔊' : '🔇', size: 17, color: 'rgba(20,40,60,0.55)', radius: 17,
        onTap: () => HG.sfx.toggle(),
      });
      HG.ui.button(ctx, 'open-dex', sx - 48, by, 40, 34, {
        label: '📖', size: 17, color: 'rgba(20,40,60,0.55)', radius: 17,
        onTap: () => HG.dex.open(g),
      });
      if (harbor) {
        HG.ui.button(ctx, 'open-store', sx - 96, by, 40, 34, {
          label: '🛍', size: 17, color: 'rgba(20,40,60,0.55)', radius: 17,
          onTap: () => HG.iap.openStore(),
        });
        if (!HG.iap.owned('starterPack')) {
          ctx.fillStyle = '#ff3b30';
          ctx.beginPath();
          ctx.arc(sx - 96 + 36, by + 4, 5, 0, U.TAU);
          ctx.fill();
        }
      }
      if (HG.dex.claimable()) {
        ctx.fillStyle = '#ff3b30';
        ctx.beginPath();
        ctx.arc(sx - 48 + 36, by + 4, 6 + Math.sin(g.t * 6), 0, U.TAU);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      }
    }
  },

  coinPillCenter() {
    return this._coinPill || { x: HG.scene.L.W - 60, y: HG.scene.L.safeTop + 27 };
  },

  // 아이스박스 위: 잡은 마릿수
  coolerLabel(ctx, x, y, g) {
    const U = HG.U, P = HG.player;
    const cap = P.coolerCap(), wgt = P.basketWeight();
    const ratio = U.clamp(wgt / cap, 0, 1);
    // 박스 옆면 게이지
    ctx.fillStyle = 'rgba(29,42,58,0.15)';
    ctx.fillRect(x - 34, y + 26, 68, 5);
    ctx.fillStyle = ratio >= CONFIG.cooler.warnRatio ? '#f97316' : '#2f7fd6';
    ctx.fillRect(x - 34, y + 26, 68 * ratio, 5);
    ctx.font = U.font(12, 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const col = ratio >= CONFIG.cooler.warnRatio ? '#d6261b' : '#1d2a3a';
    U.strokeText(ctx, `${wgt.toFixed(1)}/${cap}kg`, x, y + 6, col, '#fff', 4);
  },

  _harborButton(ctx, g, L) {
    const n = HG.player.d.basket.length;
    const x = L.W * 0.75 - 70, y = L.pierTop;
    // 놓친 물고기 다시 잡기 (광고)
    if (g.lost && CONFIG.ads.enabled) {
      const U = HG.U;
      const left = 1 - g.lost.t / CONFIG.ads.reviveWindow;
      const bw = 210, bx = L.W / 2 - bw / 2, byy = L.H * 0.56;
      HG.ui.button(ctx, 'revive-lost', bx, byy, bw, 52, {
        label: `📺 놓친 ${g.lost.fish.sp.name} 다시 잡기`, sub: '광고 보고 바로 획득', size: 15, color: '#8b5cf6',
        onTap: () => g.reviveLost(),
      });
      U.roundRect(ctx, bx + 12, byy + 56, (bw - 24) * left, 5, 2.5);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fill();
    }
    HG.ui.button(ctx, 'go-harbor', x, y, 140, 40, {
      label: '⚓ 항구로', size: 16, color: n ? '#ff7a2f' : '#3d6fb8',
      onTap: () => g.goHarbor(),
    });
  },

  // 보스 도전 버튼 (조건 미달이면 진행도만 표시)
  _bossButton(ctx, g, L) {
    const U = HG.U, P = HG.player;
    const r = P.region();
    const boss = CONFIG.bosses[r.boss];
    const y = L.safeTop + 54;
    if (P.bossReady()) {
      const beaten = P.bossBeaten(r.id);
      const p = beaten ? 1 : 1 + Math.sin(g.t * 6) * 0.04;
      ctx.save();
      ctx.translate(L.W / 2, y + 23);
      ctx.scale(p, p);
      ctx.translate(-L.W / 2, -(y + 23));
      HG.ui.button(ctx, 'boss-start', L.W / 2 - 100, y, 200, 46, {
        label: beaten ? `👑 ${boss.name} 재도전` : `⚠ 보스 도전!`,
        sub: beaten ? null : boss.name,
        size: beaten ? 15 : 18, color: beaten ? '#7c3aed' : '#e8473c',
        onTap: () => g.startBoss(),
      });
      ctx.restore();
    } else {
      const n = P.regionCount(r.id);
      const text = `👑 보스까지 ${n} / ${r.bossUnlock}마리`;
      ctx.font = U.font(13, 800);
      const w = ctx.measureText(text).width + 24;
      this._pill(ctx, (L.W - w) / 2, y, w, 28, 'rgba(20,40,60,0.5)');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(text, L.W / 2, y + 15);
    }
  },

  _powerGauge(ctx, g, L) {
    const U = HG.U;
    const x = 22, h = 170, w = 22;
    const y = L.pierTop - 30 - h;
    this._pill(ctx, x - 8, y - 34, w + 16, h + 64, 'rgba(20,40,60,0.6)');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    U.roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    const p = g.power;
    const grad = ctx.createLinearGradient(0, y + h, 0, y);
    grad.addColorStop(0, '#4ade80');
    grad.addColorStop(0.6, '#facc15');
    grad.addColorStop(1, '#f97316');
    ctx.fillStyle = grad;
    U.roundRect(ctx, x, y + h * (1 - p), w, h * p, 8);
    ctx.fill();
    // 눈금
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x, y + (h * i) / 4);
      ctx.lineTo(x + 6, y + (h * i) / 4);
      ctx.stroke();
    }
    const d = g.castDistance(p);
    ctx.font = U.font(13, 800);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText('파워', x + w / 2, y - 18);
    ctx.fillText(Math.round(d * CONFIG.cast.maxMeters) + 'm', x + w / 2, y + h + 16);

    // 예상 착수 지점 표시
    const S = HG.scene;
    const aim = U.clamp((g.pressX - L.W / 2) / (L.W / 2), -1, 1) * 0.7;
    const tx = S.lateralToX(aim, d), ty = S.distToY(d);
    const s = S.distToScale(d);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(tx, ty, 22 * s, 7 * s, 0, 0, U.TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  },

  _reelPanel(ctx, g, L) {
    const U = HG.U;
    const R = CONFIG.reel;
    const r = g.reel;
    const pw = L.W - 40, px = 20, py = L.safeTop + 56;
    this._pill(ctx, px - 6, py - 6, pw + 12, 70, 'rgba(15,30,48,0.7)');

    // 텐션 게이지
    const bx = px + 52, bw = pw - 64, by = py + 6, bh = 18;
    ctx.font = U.font(13, 800);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText('텐션', px + 8, by + bh / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    U.roundRect(ctx, bx, by, bw, bh, 9);
    ctx.fill();
    // 위험 구간
    ctx.fillStyle = 'rgba(255,70,60,0.35)';
    U.roundRect(ctx, bx + bw * R.dangerZone, by, bw * (1 - R.dangerZone), bh, 9);
    ctx.fill();
    const tv = U.clamp(r.tension, 0, 1);
    const danger = tv > R.dangerZone;
    const col = danger ? '#ff4d3d' : tv > 0.55 ? '#facc15' : '#4ade80';
    ctx.fillStyle = col;
    if (tv > 0.01) {
      U.roundRect(ctx, bx, by, Math.max(bh, bw * tv), bh, 9);
      ctx.fill();
    }
    if (danger) {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(g.t * 30);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      U.roundRect(ctx, bx, by, bw, bh, 9);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 남은 거리
    const ry = py + 40;
    const prog = U.clamp(1 - r.meters / r.startMeters, 0, 1);
    ctx.fillStyle = '#fff';
    ctx.fillText('거리', px + 8, ry + 8);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    U.roundRect(ctx, bx, ry + 2, bw, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#60c8ff';
    if (prog > 0.01) {
      U.roundRect(ctx, bx, ry + 2, Math.max(12, bw * prog), 12, 6);
      ctx.fill();
    }
    ctx.font = U.font(12, 800);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.fillText(r.meters.toFixed(1) + 'm', bx + bw - 6, ry + 8);

    // 경고
    let warn = null;
    if (danger) warn = '줄이 끊어지기 직전! 손을 떼요!';
    else if (r.slack > 0.5) warn = '줄이 느슨해요! 감아요!';
    else if (r.struggling) warn = '물고기가 버티는 중!';
    else if (r.warned) warn = '⚠ 곧 버텨요! 손 뗄 준비';
    if (warn) {
      ctx.font = U.font(20, 900);
      ctx.textAlign = 'center';
      const bounce = Math.sin(g.t * 12) * 2;
      U.strokeText(ctx, warn, L.W / 2, py + 100 + bounce, danger || r.slack > 0.5 ? '#ff6b5a' : '#ffe14d', '#1d2a3a', 5);
    }
  },

  _hint(ctx, g, L) {
    const U = HG.U;
    let text = null;
    switch (g.state) {
      case 'ready':
        text = g.charging ? '손을 떼면 던져요! (좌우로 조준)' : '화면을 길게 눌러 힘을 모으세요';
        break;
      case 'waiting':
        text = '입질을 기다리는 중… 찌가 쑥 들어가면 탭!';
        break;
      case 'bite':
        text = '지금 탭!';
        break;
      case 'reeling':
        if (g.reel.jump) text = HG.player.weapon() ? '🎯 공중의 물고기를 탭해서 쏴!' : '점프! (무기는 항구에서 살 수 있어요)';
        else text = g.pressing ? '감는 중… 텐션을 지켜보세요' : '누르고 있으면 감기 · 떼면 풀기';
        break;
    }
    if (!text) return;
    const y = L.H - L.safeBottom - 30;
    ctx.font = U.font(g.state === 'bite' ? 22 : 16, 800);
    const w = ctx.measureText(text).width + 36;
    this._pill(ctx, (L.W - w) / 2, y - 20, w, 40, g.state === 'bite' ? 'rgba(214,38,27,0.85)' : 'rgba(20,40,60,0.65)');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(text, L.W / 2, y + 1);
  },

  _banner(ctx, g, L) {
    const U = HG.U;
    const k = U.clamp(g.stateT / 0.25, 0, 1);
    const fade = g.stateT > 1.3 ? 1 - (g.stateT - 1.3) / 0.3 : 1;
    ctx.save();
    ctx.globalAlpha = U.clamp(fade, 0, 1);
    const y = L.H * 0.42;
    const s = U.easeOutBack(k);
    ctx.translate(L.W / 2, y);
    ctx.scale(s, s);
    U.roundRect(ctx, -150, -46, 300, 92, 18);
    ctx.fillStyle = 'rgba(20,30,45,0.85)';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = U.font(24, 900);
    ctx.fillStyle = '#ff8a7a';
    ctx.fillText(g.msg.text, 0, -12);
    ctx.font = U.font(14, 700);
    ctx.fillStyle = '#dfe8f0';
    ctx.fillText(g.msg.sub, 0, 20);
    ctx.restore();
  },

  _card(ctx, g, L) {
    const U = HG.U;
    const f = g.fish;
    const k = U.clamp(g.stateT / 0.35, 0, 1);
    const s = U.easeOutBack(k);

    ctx.fillStyle = `rgba(8,20,32,${0.55 * k})`;
    ctx.fillRect(0, 0, L.W, L.H);

    const cw = L.W - 48, ch = 400;
    const cx = L.W / 2, cy = L.H * 0.47;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    // 카드
    U.roundRect(ctx, -cw / 2, -ch / 2, cw, ch, 24);
    const bg = ctx.createLinearGradient(0, -ch / 2, 0, ch / 2);
    bg.addColorStop(0, '#fffaf0');
    bg.addColorStop(1, '#ffe9c2');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1d2a3a';
    ctx.stroke();

    // 특별한 녀석이면 뒤에서 빛이 돎
    const special = f.isBoss || f.isFirst || (f.v && f.v !== 'normal');
    if (special) {
      const col = f.v === 'golden' ? '255,200,40' : f.v === 'rare' ? '90,200,255' : f.isBoss ? '255,90,60' : '255,210,120';
      ctx.save();
      U.roundRect(ctx, -cw / 2 + 3, -ch / 2 + 3, cw - 6, ch - 6, 22);
      ctx.clip();
      ctx.translate(0, -18);
      ctx.rotate(g.t * 0.4);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(U.TAU / 12);
        ctx.fillStyle = `rgba(${col},${i % 2 ? 0.16 : 0.08})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-40, -ch);
        ctx.lineTo(40, -ch);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 리본
    U.roundRect(ctx, -90, -ch / 2 - 22, 180, 44, 22);
    ctx.fillStyle = '#ff5a3c';
    ctx.fill();
    ctx.stroke();
    ctx.font = U.font(24, 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(f.isBoss ? '보스 격파!' : '잡았다!', 0, -ch / 2 + 1);

    // 말풍선
    const qy = -ch / 2 + 62;
    ctx.font = U.font(16, 800);
    const qw = Math.min(cw - 40, ctx.measureText(f.quote).width + 32);
    U.roundRect(ctx, -qw / 2, qy - 20, qw, 40, 14);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, qy + 19);
    ctx.lineTo(4, qy + 34);
    ctx.lineTo(10, qy + 19);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1d2a3a';
    ctx.fillText(`“${f.quote}”`, 0, qy + 1, cw - 56);

    // 물고기
    const tall = ['octopus', 'eldritch', 'jelly', 'crab'].includes(f.sp.look.body);
    const fy = (tall ? -50 : -18) + Math.sin(g.t * 3) * 4;
    HG.fish.draw(ctx, f.sp, 0, fy, {
      len: Math.min(cw - 90, tall ? 132 : 170 + 60 * f.size),
      t: g.t,
      rot: Math.sin(g.t * 2) * 0.06,
      wag: Math.sin(g.t * 8) * 0.5,
      blink: g.t % 3 < 0.12,
    });

    // 이름 / 등급
    const ny = ch / 2 - 118;
    ctx.font = U.font(30, 900);
    ctx.fillStyle = '#1d2a3a';
    ctx.fillText(f.sp.name, 0, ny);
    const gradeCol = this.GRADE_COLOR[f.sp.grade] || '#888';
    ctx.font = U.font(13, 800);
    const gw = ctx.measureText(f.sp.grade).width + 18;
    U.roundRect(ctx, -gw / 2, ny + 22, gw, 22, 11);
    ctx.fillStyle = gradeCol;
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(f.sp.grade, 0, ny + 34);
    if (f.v && f.v !== 'normal') {
      const V = CONFIG.variants[f.v];
      const vt = `${V.name} 변종 ×${V.priceMul}`;
      const vw = ctx.measureText(vt).width + 18;
      U.roundRect(ctx, gw / 2 + 6, ny + 22, vw, 22, 11);
      ctx.fillStyle = f.v === 'golden' ? '#e0a800' : '#0ea5e9';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(vt, gw / 2 + 6 + vw / 2, ny + 34);
    }

    ctx.font = U.font(22, 900);
    ctx.fillStyle = '#c2410c';
    ctx.fillText(f.isBoss ? `보상 🪙 ${f.price.toLocaleString()}` : `${f.kg.toFixed(2)} kg   🪙 ${f.price}`, 0, ny + 66);

    // 트릭샷 도장
    if (f.mult > 1) {
      ctx.save();
      ctx.translate(-cw / 2 + 62, -ch / 2 + 116);
      ctx.rotate(-0.22);
      const ts = 1 + Math.max(0, 0.5 - g.stateT) * 2;
      ctx.scale(ts, ts);
      ctx.font = U.font(15, 900);
      const label = `트릭샷 ×${f.mult.toFixed(1)}`;
      const tw = ctx.measureText(label).width + 20;
      U.roundRect(ctx, -tw / 2, -15, tw, 30, 8);
      ctx.fillStyle = '#ff7a2f';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#1d2a3a';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillText(label, 0, 1);
      ctx.restore();
    }

    // 첫 포획 / 최고 기록 도장
    const badge = f.isBoss ? (f.isFirst ? '첫 격파!' : '재격파!') : f.isFirst ? '도감 등록!' : f.isNewVariant ? '새 변종!' : f.isBest ? '최고 기록!' : null;
    if (badge) {
      ctx.save();
      ctx.translate(cw / 2 - 52, -ch / 2 + 112);
      ctx.rotate(0.25);
      const bs = 1 + Math.max(0, 0.4 - g.stateT) * 2;
      ctx.scale(bs, bs);
      ctx.font = U.font(16, 900);
      const bw = ctx.measureText(badge).width + 20;
      U.roundRect(ctx, -bw / 2, -15, bw, 30, 8);
      ctx.fillStyle = f.isFirst ? '#22a86b' : f.isNewVariant ? '#2f7fd6' : '#e8473c';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#1d2a3a';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillText(badge, 0, 1);
      ctx.restore();
    }

    if (g.stateT > 0.5) {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(g.t * 5);
      ctx.font = U.font(14, 700);
      ctx.fillStyle = '#6b7280';
      ctx.fillText('탭해서 계속 낚시', 0, ch / 2 - 18);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  },
};
