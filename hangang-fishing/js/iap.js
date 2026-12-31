// 인앱 결제: 지금은 '테스트 결제' 창. 실제 결제 SDK는 아래 NATIVE 연결 지점에 붙이면 됨
//
// 상품 정의는 CONFIG.iap (광고 제거, 스타터팩 — 둘 다 한 번만 사는 '비소모성' 상품)
//
// ── 실제 결제 연결 (나중에) ─────────────────────────────────
// 예: RevenueCat(@revenuecat/purchases-capacitor) 또는 cordova-plugin-purchase 를 설치하고
//   HG.iap.native = {
//     purchase(productId) → Promise<bool>   // 결제 성공하면 true
//     restore()           → Promise<string[]> // 이미 산 productId 목록
//   }
//   를 넣어주면 테스트 결제 창 대신 진짜 결제가 뜹니다. 보상 지급(_grant)은 그대로 씁니다.
// 애플 심사 규칙: 비소모성 상품이 있으면 '구매 복원' 버튼이 꼭 있어야 함 (상점 창에 있음)
HG.iap = {
  native: null,
  open: false,     // 상점 창
  confirm: null,   // 테스트 결제 확인창 { key, resolve, t }
  t: 0,

  owned(key) {
    return !!HG.player.d.iap[key];
  },

  openStore() {
    this.open = true;
    this.t = 0;
    HG.sfx.play('page');
  },

  closeStore() {
    this.open = false;
    this.confirm = null;
  },

  blocking() {
    return this.open;
  },

  buy(key) {
    const item = CONFIG.iap[key];
    if (!item || this.owned(key)) return Promise.resolve(false);
    const p = this.native
      ? this.native.purchase(item.productId).catch(() => false)
      : new Promise((resolve) => { this.confirm = { key, resolve, t: 0 }; });
    return p.then((ok) => {
      if (ok) this._grant(key);
      return !!ok;
    });
  },

  restore() {
    const p = this.native ? this.native.restore().catch(() => []) : Promise.resolve(
      // 테스트: 저장된 구매 기록을 그대로 복원
      Object.keys(HG.player.d.iap).map((k) => CONFIG.iap[k] && CONFIG.iap[k].productId).filter(Boolean));
    return p.then((ids) => {
      let n = 0;
      for (const [key, item] of Object.entries(CONFIG.iap)) {
        if (ids.includes(item.productId) && !this.owned(key)) { this._grant(key); n++; }
      }
      this.closeStore();
      HG.game.toast(ids.length ? `구매 내역을 복원했어요 (${ids.length}개)` : '복원할 구매 내역이 없어요');
      return n;
    });
  },

  // 상품 지급 (실제 결제든 테스트든 같은 코드)
  _grant(key) {
    const P = HG.player, d = P.d;
    const item = CONFIG.iap[key];
    d.iap[key] = true;
    if (item.coins) d.coins += item.coins;
    if (item.weapon && !d.weapons.owned.includes(item.weapon)) {
      d.weapons.owned.push(item.weapon);
      d.weapons.equipped = item.weapon;
    }
    if (item.upgrades) {
      for (const [k, lv] of Object.entries(item.upgrades)) {
        const max = CONFIG.upgrades[k].values.length - 1;
        d.upgrades[k] = Math.min(max, Math.max(d.upgrades[k], lv));
      }
    }
    HG.save.persist();
    const L = HG.scene.L;
    HG.fx.pop(`${item.icon} ${item.name} 구매 완료!`, L.W / 2, L.H * 0.3, 'big');
    HG.fx.confetti(60);
    HG.sfx.play('buy');
    HG.sfx.play('dex');
    HG.haptics.notify('SUCCESS');
  },

  update(dt) {
    this.t += dt;
    if (this.confirm) this.confirm.t += dt;
  },

  draw(ctx) {
    if (!this.open) return;
    const U = HG.U, L = HG.scene.L;
    const { W, H } = L;
    const k = U.clamp(this.t / 0.25, 0, 1);
    HG.ui.zone('store-block', 0, 0, W, H, () => {});
    ctx.fillStyle = `rgba(8,20,32,${0.65 * k})`;
    ctx.fillRect(0, 0, W, H);
    const cw = W - 36, ch = 470;
    const x = (W - cw) / 2, y = Math.max(L.safeTop + 20, H * 0.47 - ch / 2);
    U.roundRect(ctx, x, y, cw, ch, 24);
    ctx.fillStyle = '#fff8ea';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1d2a3a';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = U.font(24, 900);
    ctx.fillStyle = '#1d2a3a';
    ctx.fillText('🛍 상점', W / 2, y + 34);
    HG.ui.button(ctx, 'store-close', x + cw - 54, y + 14, 40, 36, {
      label: '✕', size: 17, color: '#e8473c', radius: 18, onTap: () => this.closeStore(),
    });

    const keys = Object.keys(CONFIG.iap);
    keys.forEach((key, i) => {
      const it = CONFIG.iap[key];
      const own = this.owned(key);
      const cy = y + 70 + i * 160;
      U.roundRect(ctx, x + 14, cy, cw - 28, 148, 18);
      const gr = ctx.createLinearGradient(0, cy, 0, cy + 148);
      gr.addColorStop(0, key === 'starterPack' ? '#ffe7b0' : '#dcecff');
      gr.addColorStop(1, key === 'starterPack' ? '#ffd27a' : '#b9d7fb');
      ctx.fillStyle = gr;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.font = U.font(44, 900);
      ctx.fillText(it.icon, x + 62, cy + 58);
      ctx.textAlign = 'left';
      ctx.font = U.font(20, 900);
      ctx.fillStyle = '#1d2a3a';
      ctx.fillText(it.name, x + 106, cy + 28);
      ctx.font = U.font(13, 700);
      ctx.fillStyle = '#374151';
      it.desc.split('\n').forEach((l, j) => ctx.fillText(l, x + 106, cy + 54 + j * 19, cw - 130));
      ctx.textAlign = 'center';
      HG.ui.button(ctx, 'buy-' + key, x + 28, cy + 94, cw - 56, 42, {
        label: own ? '✓ 구매함' : it.price, size: 18,
        color: own ? '#9aa3ad' : '#ff7a2f', disabled: own,
        onTap: () => this.buy(key),
      });
    });

    ctx.font = U.font(11, 700);
    ctx.fillStyle = '#6b7280';
    ctx.fillText(this.native ? '' : '지금은 테스트 결제라 실제로 돈이 나가지 않아요', W / 2, y + ch - 66);
    HG.ui.button(ctx, 'iap-restore', x + cw / 2 - 80, y + ch - 52, 160, 38, {
      label: '구매 복원', size: 15, color: '#3d6fb8', onTap: () => this.restore(),
    });

    if (this.confirm) this._confirm(ctx);
  },

  // 테스트 결제 확인창 (iOS 결제창 흉내 X — 테스트임을 분명히)
  _confirm(ctx) {
    const U = HG.U, L = HG.scene.L;
    const { W, H } = L;
    const c = this.confirm;
    const it = CONFIG.iap[c.key];
    HG.ui.zone('confirm-block', 0, 0, W, H, () => {});
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, W, H);
    const cw = W - 70, ch = 220, x = 35, y = H / 2 - ch / 2;
    U.roundRect(ctx, x, y, cw, ch, 20);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1d2a3a';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = U.font(13, 800);
    ctx.fillStyle = '#e8473c';
    ctx.fillText('🧪 테스트 결제', W / 2, y + 28);
    ctx.font = U.font(20, 900);
    ctx.fillStyle = '#1d2a3a';
    ctx.fillText(`${it.icon} ${it.name}  ${it.price}`, W / 2, y + 66);
    ctx.font = U.font(13, 700);
    ctx.fillStyle = '#4b5563';
    ctx.fillText('실제 결제가 연결되면 여기서', W / 2, y + 100);
    ctx.fillText('App Store 결제창이 떠요', W / 2, y + 120);
    const bw = (cw - 36) / 2;
    const done = (ok) => { this.confirm = null; c.resolve(ok); };
    HG.ui.button(ctx, 'confirm-no', x + 12, y + ch - 66, bw, 50, {
      label: '취소', size: 17, color: '#9aa3ad', onTap: () => done(false),
    });
    HG.ui.button(ctx, 'confirm-yes', x + 24 + bw, y + ch - 66, bw, 50, {
      label: '구매', size: 17, color: '#22a86b', onTap: () => done(true),
    });
  },
};
