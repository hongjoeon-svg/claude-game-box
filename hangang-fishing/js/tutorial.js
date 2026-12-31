// 튜토리얼: 처음 할 때 손가락 그림으로 다음 행동을 알려줌
// 단계마다 한 번만 보여주고 save.tut 에 완료 기록 (처음부터 보려면 ?reset)
HG.tut = {
  // 지금 보여줄 안내 { kind: 'tap'|'hold', x, y, text, tx, ty(말풍선 위치), arrow }
  current(g) {
    const P = HG.player, L = HG.scene.L;
    if (!P.d || g.modal || HG.ads.active || HG.iap.open) return null;
    const done = (k) => P.tutDone(k);
    const btn = (id) => HG.ui.buttons.find((b) => b.id === id);
    const st = g.state;

    if (st === 'ready' && !done('cast')) {
      return {
        kind: 'hold', x: L.W / 2, y: L.H * 0.52,
        text: g.charging ? '좋아요! 원하는 힘에서\n손을 떼요' : '화면을 꾹 누르고 있다가\n떼면 찌를 던져요!',
        ty: L.H * 0.36,
      };
    }
    if (st === 'waiting' && !done('bite') && g.bob) {
      return { kind: 'none', x: g.bob.x, y: g.bob.y, text: '찌를 잘 보세요…\n쑥 들어가면 바로 탭!', ty: g.bob.y - 90 };
    }
    if (st === 'bite' && !done('bite') && g.bob) {
      return { kind: 'tap', x: g.bob.x, y: g.bob.y, text: '지금 탭!', ty: g.bob.y - 110, fast: true };
    }
    if (st === 'reeling' && g.reel) {
      const r = g.reel;
      if (r.jump && HG.player.weapon() && !done('jump') && g.fishPos) {
        return { kind: 'tap', x: g.fishPos.x, y: g.fishPos.y, text: '공중의 물고기를 탭해서 쏴요!', ty: L.H * 0.62, fast: true };
      }
      if (!done('reel') && !r.jump) {
        const danger = r.tension > CONFIG.reel.dangerZone - 0.1 || r.struggling;
        return {
          kind: danger ? 'lift' : 'hold', x: L.W / 2, y: L.H * 0.66,
          text: danger ? '빨간색! 손을 떼요!' : '누르고 있으면 감겨요\n텐션이 빨개지기 전에 떼요',
          ty: L.safeTop + 190, arrow: { x: L.W / 2, y: L.safeTop + 140 },
        };
      }
    }
    if (st === 'ready' && !g.charging) {
      const hb = btn('go-harbor');
      if (hb && done('reel') && !done('harbor') && P.d.basket.length >= 2) {
        return { kind: 'tap', x: hb.x + hb.w / 2, y: hb.y + hb.h / 2, text: '물고기를 팔러\n항구로 가요!', ty: hb.y - 80 };
      }
      const bb = btn('boss-start');
      if (bb && !done('boss')) {
        return { kind: 'tap', x: bb.x + bb.w / 2, y: bb.y + bb.h / 2, text: '보스에 도전할 수 있어요!', ty: bb.y + bb.h + 60 };
      }
    }
    if (st === 'harbor') {
      const sb = btn('sell-all');
      if (sb && !done('sell') && P.d.basket.length) {
        return { kind: 'tap', x: sb.x + sb.w / 2, y: sb.y + sb.h / 2, text: '잡은 물고기를 팔아요', ty: sb.y - 70 };
      }
      const tb = btn('tab-shop');
      const cheapest = Math.min(...Object.keys(CONFIG.upgrades).map((k) => P.nextCost(k) || Infinity));
      if (tb && done('sell') && !done('shop') && P.d.coins >= cheapest && HG.harbor.tab !== 'shop') {
        return { kind: 'tap', x: tb.x + tb.w / 2, y: tb.y + tb.h / 2, text: '코인으로 장비를 강화해요!', ty: tb.y - 70 };
      }
    }
    if (st === 'boss' && g.boss && g.boss.frenzy > 0 && !done('frenzy')) {
      return { kind: 'tap', x: L.W / 2, y: L.H * 0.58, text: '아무 데나 연타!!', ty: L.H * 0.46, fast: true, mash: true };
    }
    return null;
  },

  draw(ctx, g) {
    const c = this.current(g);
    if (!c) return;
    const U = HG.U, t = g.t;
    // 말풍선
    if (c.text) this._bubble(ctx, c.text, HG.scene.L.W / 2, c.ty, t);
    if (c.arrow) {
      const bob = Math.sin(t * 6) * 5;
      ctx.fillStyle = '#ffe14d';
      ctx.strokeStyle = '#1d2a3a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      const ax = c.arrow.x, ay = c.arrow.y + bob;
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - 14, ay + 18);
      ctx.lineTo(ax - 5, ay + 18);
      ctx.lineTo(ax - 5, ay + 34);
      ctx.lineTo(ax + 5, ay + 34);
      ctx.lineTo(ax + 5, ay + 18);
      ctx.lineTo(ax + 14, ay + 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (c.kind === 'none') return;

    // 손가락 애니메이션
    let press = 0, ring = 0;
    if (c.kind === 'tap') {
      const per = c.mash ? 0.25 : c.fast ? 0.5 : 0.9;
      const k = (t % per) / per;
      press = k < 0.3 ? Math.sin((k / 0.3) * Math.PI) : 0;
      ring = k < 0.6 ? k / 0.6 : 0;
    } else if (c.kind === 'hold') {
      const k = (t % 2.4) / 2.4;
      press = k < 0.12 ? k / 0.12 : k < 0.8 ? 1 : Math.max(0, 1 - (k - 0.8) / 0.1);
      ring = k > 0.12 && k < 0.8 ? (k - 0.12) / 0.68 : 0;
    } else if (c.kind === 'lift') {
      press = 0;
      ring = 0;
    }
    if (ring > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - ring * 0.7)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 12 + ring * (c.kind === 'hold' ? 34 : 24), 0, U.TAU);
      ctx.stroke();
    }
    const lift = c.kind === 'lift' ? 26 + Math.sin(t * 10) * 6 : 0;
    this._finger(ctx, c.x, c.y + lift, press);
  },

  // 검지 손가락 (끝이 x,y)
  _finger(ctx, x, y, press) {
    const U = HG.U;
    const s = 1 - press * 0.1;
    ctx.save();
    ctx.translate(x + 6 + press * 2, y + 4 + press * 4);
    ctx.rotate(-0.45);
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    U.roundRect(ctx, -9 + 4, 4, 22, 70, 11);
    ctx.fill();
    ctx.fillStyle = '#ffd9b8';
    ctx.strokeStyle = '#1d2a3a';
    ctx.lineWidth = 3;
    // 손등
    U.roundRect(ctx, -16, 44, 50, 46, 18);
    ctx.fill();
    ctx.stroke();
    // 검지
    U.roundRect(ctx, -11, -2, 22, 64, 11);
    ctx.fill();
    ctx.stroke();
    // 손톱
    ctx.fillStyle = '#fff1e6';
    U.roundRect(ctx, -6, 3, 12, 13, 5);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // 접힌 손가락 마디
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, 58);
    ctx.lineTo(30, 58);
    ctx.moveTo(12, 70);
    ctx.lineTo(30, 70);
    ctx.stroke();
    ctx.restore();
  },

  _bubble(ctx, text, cx, cy, t) {
    const U = HG.U;
    const lines = text.split('\n');
    ctx.font = U.font(17, 900);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 36;
    const h = 22 + lines.length * 24;
    const y = cy + Math.sin(t * 3) * 3 - h / 2;
    U.roundRect(ctx, cx - w / 2, y, w, h, 16);
    ctx.fillStyle = '#fffbe8';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1d2a3a';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1d2a3a';
    lines.forEach((l, i) => ctx.fillText(l, cx, y + 23 + i * 24));
  },
};
