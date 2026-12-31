// 광고: 지금은 화면에 그리는 '가짜 광고'. 실제 광고 SDK는 아래 NATIVE 연결 지점에 붙이면 됨
//
// 쓰는 법 (게임 어디서든):
//   HG.ads.showRewardedAd('doubleSell').then((ok) => { if (ok) 보상 주기(); });
//   HG.ads.maybeInterstitial('leaveHarbor');   // 조건 맞을 때만 전면 광고
//
// ── 실제 광고 연결 (나중에) ─────────────────────────────────
// 예: AdMob → `npm i @capacitor-community/admob` 후 아래 native 객체의
//   rewarded(placement) / interstitial(placement) 가 Promise 를 돌려주게 구현하고
//   HG.ads.native = { rewarded, interstitial } 로 넣어주면 가짜 광고 대신 그걸 씁니다.
//   (보상형: 끝까지 봤으면 true, 닫았거나 실패하면 false 로 resolve)
HG.ads = {
  native: null,      // 실제 SDK 연결 지점 { rewarded(placement) → Promise<bool>, interstitial(placement) → Promise }
  active: null,      // 가짜 광고 표시 중 { kind, placement, t, dur, skip, resolve }
  trips: 0,          // 항구에서 나간 횟수 (전면 광고 주기)
  playT: 0,          // 이번 실행에서 플레이한 시간
  watched: 0,

  noAds() {
    return !!(HG.player.d && HG.player.d.iap.removeAds);
  },

  // 보상형 광고: 끝까지 보면 true
  showRewardedAd(placement) {
    const A = CONFIG.ads;
    if (this.active) return Promise.resolve(false);
    if (this.noAds() && A.removeAdsSkipsRewarded) return Promise.resolve(true);
    if (!A.enabled) return Promise.resolve(true);
    if (this.native) {
      return this.native.rewarded(placement).then((ok) => { if (ok) this.watched++; return !!ok; })
        .catch(() => false);
    }
    return new Promise((resolve) => {
      this.active = { kind: 'rewarded', placement, t: 0, dur: A.rewardedSeconds, resolve };
      HG.sfx.play('page');
    });
  },

  // 전면 광고: 조건(주기·최소 플레이 시간·광고 제거)을 따져서 띄움
  maybeInterstitial(placement) {
    const A = CONFIG.ads;
    this.trips++;
    if (!A.enabled || this.noAds() || this.active) return false;
    if (!HG.player.tutDone('sell')) return false;
    if (this.playT < A.interstitialMinPlay) return false;
    if (this.trips % A.interstitialEvery !== 0) return false;
    if (this.native) {
      this.native.interstitial(placement).catch(() => {});
      return true;
    }
    this.active = { kind: 'interstitial', placement, t: 0, dur: A.interstitialSeconds, skip: A.interstitialSkipAfter, resolve: () => {} };
    return true;
  },

  _finish(ok) {
    const a = this.active;
    if (!a) return;
    this.active = null;
    if (ok && a.kind === 'rewarded') this.watched++;
    if (!ok && a.kind === 'rewarded') HG.game.toast('광고를 끝까지 보면 보상을 받아요');
    a.resolve(ok);
  },

  update(dt) {
    if (this.active) this.active.t += dt;
    else this.playT += dt;
  },

  // 가짜 광고 화면 (실제 SDK가 붙으면 안 씀)
  draw(ctx) {
    const a = this.active;
    if (!a) return;
    const U = HG.U, L = HG.scene.L;
    const { W, H } = L;
    const done = a.t >= a.dur;
    // 아래 화면 터치 막기
    HG.ui.zone('ad-block', 0, 0, W, H, () => {});
    ctx.fillStyle = '#0b1622';
    ctx.fillRect(0, 0, W, H);
    // 광고 내용: 움직이는 물고기 그림 (테스트용)
    const cy = H * 0.42;
    const g = ctx.createLinearGradient(0, cy - 180, 0, cy + 180);
    g.addColorStop(0, '#3aa0e8');
    g.addColorStop(1, '#14507e');
    ctx.fillStyle = g;
    U.roundRect(ctx, 24, cy - 180, W - 48, 360, 24);
    ctx.fill();
    const ids = ['bungeo', 'chamdom', 'godeungeo', 'gwangeo'];
    ids.forEach((id, i) => {
      const x = ((a.t * 70 + i * 110) % (W + 120)) - 60;
      HG.fish.draw(ctx, CONFIG.fish[id], x, cy - 90 + i * 55, { len: 70, wag: Math.sin(a.t * 8 + i) * 0.5, t: a.t });
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = U.font(30, 900);
    U.strokeText(ctx, '테스트 광고', W / 2, cy + 130, '#fff', '#0b1622', 6);
    ctx.font = U.font(14, 700);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('실제 앱에서는 여기에 광고가 나와요', W / 2, cy + 162);

    // 위쪽: 남은 시간 / 닫기
    const top = L.safeTop + 12;
    const left = Math.max(0, Math.ceil(a.dur - a.t));
    ctx.textAlign = 'left';
    ctx.font = U.font(14, 800);
    ctx.fillStyle = '#cbd5e1';
    const label = a.kind === 'rewarded'
      ? (done ? '보상을 받을 수 있어요!' : `${left}초 뒤 보상`)
      : (a.t < a.skip ? `${Math.ceil(a.skip - a.t)}초 뒤 닫기` : '광고');
    ctx.fillText(label, 20, top + 18);
    const canClose = a.kind === 'rewarded' || a.t >= a.skip;
    if (canClose) {
      HG.ui.button(ctx, 'ad-close', W - 60, top, 44, 36, {
        label: '✕', size: 18, color: 'rgba(255,255,255,0.2)', radius: 18,
        onTap: () => this._finish(a.kind === 'rewarded' ? done : true),
      });
    }
    // 진행 바
    const bw = W - 48;
    U.roundRect(ctx, 24, top + 44, bw, 8, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fill();
    U.roundRect(ctx, 24, top + 44, Math.max(8, bw * U.clamp(a.t / a.dur, 0, 1)), 8, 4);
    ctx.fillStyle = '#ffe14d';
    ctx.fill();

    if (a.kind === 'rewarded' && done) {
      const by = H - Math.max(16, L.safeBottom) - 80;
      HG.ui.button(ctx, 'ad-reward', 24, by, W - 48, 60, {
        label: '🎁 보상 받기', size: 21, color: '#22a86b',
        onTap: () => this._finish(true),
      });
    }
  },
};
