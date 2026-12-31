// 게임 상태 머신: 대기 → 던지기 → 기다림 → 입질 → 릴링 → 낚아올림 → 획득 카드
//
// state 목록
//  ready     : 화면을 누르고 있으면 파워 게이지, 떼면 던짐
//  casting   : 찌가 날아가는 중
//  waiting   : 찌가 떠 있음. 가짜 입질(깔짝)이 올 수 있음
//  bite      : 진짜 입질! 제한 시간 안에 탭
//  reeling   : 릴링 미니게임
//  landing   : 물고기가 튀어오르는 연출
//  caught    : 획득 카드
//  retrieve  : 빈 바늘 회수 (실패 후)
//  harbor    : 항구 (판매 · 장비 상점 · 지역 이동)
//  bossIntro / boss : 보스전 (boss.js)
//  ending    : 엔딩 (boss.js)
//  dex       : 물고기 도감 (dex.js)

HG.game = {
  state: 'ready',
  stateT: 0,
  t: 0,
  pressing: false,
  pressX: 0,
  pressY: 0,
  power: 0,
  chargeT: 0,
  charging: false,
  bob: null, // 찌/바늘 { d, lx, x, y }
  fish: null, // 현재 걸린 물고기
  reel: null,
  msg: null, // 실패 메시지 { text, sub, t }
  timeScale: 1,
  slowT: 0,
  fishPos: null, // 걸린 물고기의 화면 위치 (점프 중이면 공중)
  modal: null, // { type: 'full' | 'overflow', ... }
  warnedThisTrip: false,
  escapees: [], // 아이스박스에서 탈출하는 물고기 연출
  toastMsg: null,
  boss: null, // 보스전 상태 (boss.js)

  init() {
    HG.save.load();
    this.applyRegion();
    this.setState('ready');
  },

  goHarbor() {
    HG.player.tutMark('harbor');
    this.charging = false;
    this.modal = null;
    this.warnedThisTrip = false;
    this.bob = null;
    this.setState('harbor');
    HG.harbor.enter();
  },

  // 지역 바뀌면 배경 테마도 바꿈
  applyRegion() {
    HG.scene.setTheme(HG.player.region().theme);
  },

  travel(id) {
    if (!HG.player.travel(id)) return false;
    this.applyRegion();
    return true;
  },

  startBoss() {
    if (this.state !== 'ready' || !HG.player.bossReady()) return;
    HG.player.tutMark('boss');
    HG.boss.start(this);
  },

  leaveHarbor() {
    this.setState('ready');
    HG.ads.maybeInterstitial('leaveHarbor');
  },

  // 광고 보고 넘친 물고기 되살리기 → 바로 팔러 감
  reviveEscaped() {
    HG.ads.showRewardedAd('reviveEscaped').then((ok) => {
      if (!ok) return;
      const n = HG.player.reviveEscaped();
      this.closeModal();
      this.goHarbor();
      this.toast(`🐟 ${n}마리를 되살렸어요! 바로 팔아요`);
      HG.sfx.play('catch');
    });
  },

  // 광고 보고 놓친 물고기 다시 잡기 (줄 끊김·바늘 빠짐)
  reviveLost() {
    const lost = this.lost;
    if (!lost || this.state !== 'ready') return;
    HG.ads.showRewardedAd('reviveLost').then((ok) => {
      if (!ok || this.state !== 'ready' || this.lost !== lost) return;
      this.lost = null;
      const L = HG.scene.L;
      this.fish = lost.fish;
      this.fishPos = null;
      this.reel = null;
      this.bob = { x: L.W / 2, y: L.H * 0.5, d: 0.3, lx: 0 };
      this._land();
    });
  },

  // 슬로모션 (실제 시간 기준)
  slowmo(sec) {
    this.slowT = Math.max(this.slowT, sec);
  },

  toast(text) {
    this.toastMsg = { text, t: 0 };
  },

  setState(s) {
    this.state = s;
    this.stateT = 0;
  },

  // ── 입력 ──────────────────────────────────────────────
  onPress(x, y) {
    this.pressX = x;
    this.pressY = y;
    // 화면 버튼이 먼저
    const btn = HG.ui.hit(x, y);
    if (btn) {
      HG.ui.press(btn);
      return;
    }
    if (this.modal || HG.ads.active || HG.iap.open) return;
    if (this.state === 'ending') {
      HG.ending.onPress(this);
      return;
    }
    if (this.state === 'dex') return;
    this.pressing = true;
    if (this.state === 'boss' || this.state === 'bossIntro') {
      HG.boss.onPress(this, x, y);
      return;
    }
    // 점프 중 탭 = 무기 발사 (공중에선 감기지 않고, 착수 후 손가락을 계속 누르고 있으면 다시 감김)
    if (this.state === 'reeling' && this.reel.jump) {
      HG.combat.tryFire(this, x, y);
      return;
    }
    switch (this.state) {
      case 'ready':
        this.charging = true;
        this.chargeT = 0;
        this.power = 0;
        break;
      case 'waiting':
        this._earlyStrike();
        break;
      case 'bite':
        this._hook();
        break;
      case 'caught':
        if (this.stateT > 0.5) this._closeCard();
        break;
    }
  },

  // 한 손가락으로 감고 있는 중에 다른 손가락으로 탭
  onExtraPress(x, y) {
    if (this.state === 'reeling' && this.reel.jump) HG.combat.tryFire(this, x, y);
    else if (this.state === 'boss') HG.boss.attack(this, x, y);
  },

  onMove(x, y) {
    this.pressX = x;
    this.pressY = y;
  },

  onRelease() {
    this.pressing = false;
    if (this.state === 'ready' && this.charging) {
      this.charging = false;
      this._cast();
    }
  },

  // ── 행동 ──────────────────────────────────────────────
  _cast() {
    const C = CONFIG.cast;
    const S = HG.scene;
    const d = this.castDistance(this.power);
    // 누른 x 위치로 좌우 조준 (살짝만 반영)
    const aim = HG.U.clamp((this.pressX - S.L.W / 2) / (S.L.W / 2), -1, 1) * 0.7;
    this.bob = {
      d, lx: aim,
      from: this.rodTip(),
      x: 0, y: 0, sink: 0, nib: 0,
    };
    this._placeBob();
    this.setState('casting');
    this.lost = null;
    HG.player.tutMark('cast');
    HG.haptics.impact('LIGHT');
    HG.sfx.play('cast');
  },

  // 파워(0~1) → 던지는 거리 d
  castDistance(power) {
    const C = CONFIG.cast;
    return HG.U.clamp(HG.U.lerp(C.minDistance, 1, power) * HG.player.rod().castRange, C.minDistance, 1);
  },

  _placeBob() {
    const b = this.bob;
    b.tx = HG.scene.lateralToX(b.lx, b.d);
    b.ty = HG.scene.distToY(b.d);
  },

  _startWaiting() {
    const B = CONFIG.bite;
    const wait = HG.U.rand(B.waitMin, B.waitMax);
    const n = Math.floor(Math.random() * (B.nibbleMax + 1));
    const nibbles = [];
    for (let i = 0; i < n; i++) nibbles.push(HG.U.rand(0.5, Math.max(0.6, wait - 0.6)));
    nibbles.sort((a, b) => a - b);
    this.wait = { total: wait, nibbles };
    // 첫 낚시는 쉽게: 가짜 입질 없이 금방 입질
    if (!HG.player.tutDone('bite')) this.wait = { total: CONFIG.tutorial.firstWait, nibbles: [] };
    this.setState('waiting');
  },

  _earlyStrike() {
    HG.fx.pop('헛챔질!', this.bob.x, this.bob.y - 30, 'bad');
    HG.sfx.play('miss');
    this._fail('너무 일찍 챘어요', '찌가 쑥 들어갈 때 탭!');
  },

  _bite() {
    const f = HG.fish.roll(HG.player.d.region, this.bob.d);
    this.fish = f;
    this.biteWindow = CONFIG.bite.window * f.sp.biteWindowMul;
    if (!HG.player.tutDone('reel')) {
      // 첫 물고기는 고정 + 입질 탭 시간 넉넉히
      const T = CONFIG.tutorial;
      const sp = CONFIG.fish[T.firstFish];
      Object.assign(f, { id: T.firstFish, v: 'normal', sp, kg: sp.weight[0], size: 0.3, quote: sp.quotes[0] });
      this.biteWindow = CONFIG.bite.window * T.firstBiteMul;
    }
    this.setState('bite');
    HG.haptics.bite();
    HG.sfx.play('bite');
    HG.fx.ring(this.bob.x, this.bob.y, HG.scene.distToScale(this.bob.d) * 1.4);
  },

  _hook() {
    const R = CONFIG.reel;
    const f = this.fish;
    f.mult = 1;
    HG.combat.reset();
    const meters = Math.max(4, this.bob.d * CONFIG.cast.maxMeters);
    this.reel = {
      meters,
      startMeters: meters,
      tension: R.startTension,
      slack: 0,
      struggling: false,
      nextStruggle: HG.U.randRange(f.sp.struggleEvery) * 0.6,
      struggleLeft: 0,
      lx: this.bob.lx,
      lxV: 0,
      wiggle: 0,
      splashT: 0,
      stun: 0,
      netT: 0,
      hits: 0,
      jump: null,
      jumped: false,
    };
    this.setState('reeling');
    HG.haptics.impact('MEDIUM');
    HG.sfx.play('hook');
    HG.player.tutMark('bite');
    HG.fx.pop('챔질 성공!', this.bob.x, this.bob.y - 34, 'good');
    HG.fx.splash(this.bob.x, this.bob.y, 10, HG.scene.distToScale(this.bob.d));
  },

  _fail(text, sub, snapped = false) {
    this.msg = { text, sub };
    // 감다가 놓친 물고기는 광고로 되살릴 수 있게 기억
    const f = this.fish;
    if (f && this.reel && f.kg >= f.sp.weight[1] * CONFIG.ads.reviveMinKgRatio) this.lost = { fish: f, t: 0 };
    this.snapped = snapped;
    if (this.bob) this.retr = { x: this.bob.x, y: this.bob.y };
    this.fish = null;
    this.reel = null;
    this.setState('retrieve');
  },

  _land() {
    const f = this.fish;
    const S = HG.scene;
    const from = this.fishPos || this.bob;
    f.hits = this.reel ? this.reel.hits : 0;
    this.landing = {
      x0: from.x, y0: from.y,
      x1: S.L.W / 2, y1: S.L.H * 0.4,
    };
    const claimBefore = HG.dex.claimable();
    const rec = HG.player.addCatch(f);
    HG.player.tutMark('reel');
    if (HG.dex.claimable() > claimBefore) this.toast('📖 도감 보상을 받을 수 있어요! (위쪽 📖 버튼)');
    f.isFirst = rec.isFirst;
    f.isBest = rec.isBest && !rec.isFirst;
    f.isNewVariant = rec.isNewVariant && !rec.isFirst && f.v !== 'normal';
    if (f.v === 'golden' || f.v === 'rare') {
      HG.fx.sparkle(from.x, from.y, 18, f.v === 'golden' ? '#ffe680' : '#bff4ff', 1.4);
      HG.fx.flash(f.v === 'golden' ? 0.6 : 0.35);
    }
    f.price = HG.player.price(f);
    this.setState('landing');
    HG.fx.splash(from.x, from.y, 24, 1.3);
    HG.fx.shake(CONFIG.fx.shakeOnCatch);
    HG.haptics.notify('SUCCESS');
    HG.sfx.play('catch');
    if (f.v === 'golden') HG.sfx.play('golden');
    else if (f.v === 'rare') HG.sfx.play('rare');
  },

  _closeCard() {
    const f = this.fish;
    this.fish = null;
    this.reel = null;
    this.bob = null;
    this.setState('ready');
    if (f && f.isBoss) {
      if (f.id === 'unknown' && f.isFirst) HG.ending.start(this);
      else if (f.unlocked) {
        this.modal = { type: 'unlock', region: f.unlocked, t: 0 };
        HG.sfx.play('unlock');
      }
      return;
    }
    this._checkCooler();
  },

  // 아이스박스: 넘치면 탈출, 거의 차면 항구로 갈지 물어봄
  _checkCooler() {
    const P = HG.player;
    const cap = P.coolerCap();
    if (P.basketWeight() > cap) {
      const escaped = P.resolveOverflow();
      this.modal = { type: 'overflow', escaped, t: 0 };
      const L = HG.scene.L;
      escaped.forEach((f, i) => {
        this.escapees.push({
          sp: CONFIG.fish[f.id], t: -i * 0.18,
          x0: L.W * 0.75, y0: L.pierTop + 50,
          x1: HG.U.rand(L.W * 0.3, L.W * 0.9), y1: L.pierTop - HG.U.rand(30, 120),
        });
      });
      HG.fx.shake(5);
      HG.haptics.notify('WARNING');
      HG.sfx.play('escape');
    } else if (!this.warnedThisTrip && P.basketWeight() >= cap * CONFIG.cooler.warnRatio) {
      this.warnedThisTrip = true;
      this.modal = { type: 'full', t: 0 };
      HG.sfx.play('full');
    }
  },

  closeModal() {
    this.modal = null;
  },

  // ── 갱신 ──────────────────────────────────────────────
  update(dt) {
    const real = dt;
    if (this.slowT > 0) {
      this.slowT -= real;
      this.timeScale = CONFIG.trick.slowmoScale;
    } else {
      this.timeScale = 1;
    }
    HG.ads.update(real);
    HG.iap.update(real);
    // 광고·결제 창이 떠 있으면 게임은 멈춤
    if (HG.ads.active || (HG.iap.open && this.state !== 'harbor')) {
      HG.ui.update(real);
      return;
    }
    if (this.modal) this.modal.t += real;
    if (this.lost && this.state === 'ready') {
      this.lost.t += real;
      if (this.lost.t > CONFIG.ads.reviveWindow) this.lost = null;
    }
    if (this.toastMsg) {
      this.toastMsg.t += real;
      if (this.toastMsg.t > 3.5) this.toastMsg = null;
    }
    for (const e of this.escapees) {
      const was = e.t;
      e.t += real;
      if (was < 0.8 && e.t >= 0.8) HG.fx.splash(e.x1, e.y1, 8, 0.8);
    }
    this.escapees = this.escapees.filter((e) => e.t < 1.0);
    dt *= this.timeScale;
    this.t += dt;
    this.stateT += dt;
    HG.fx.update(dt);
    HG.ui.update(dt);

    switch (this.state) {
      case 'ready':
        if (this.charging) {
          this.chargeT += dt;
          this.power = HG.U.pingPong(this.chargeT / (CONFIG.cast.gaugePeriod / 2));
          this.chargeTick = (this.chargeTick || 0) - dt;
          if (this.chargeTick <= 0) { this.chargeTick = 0.07; HG.sfx.play('charge', { p: this.power }); }
        }
        break;

      case 'casting': {
        const k = HG.U.clamp(this.stateT / CONFIG.cast.flightTime, 0, 1);
        const b = this.bob;
        const e = HG.U.easeOutCubic(k);
        b.x = HG.U.lerp(b.from.x, b.tx, e);
        b.y = HG.U.lerp(b.from.y, b.ty, e) - Math.sin(k * Math.PI) * (90 + 140 * b.d);
        b.y = Math.max(b.y, HG.scene.L.safeTop + 70); // 상단 UI 위로 넘어가지 않게
        b.flyK = k;
        if (k >= 1) {
          b.x = b.tx;
          b.y = b.ty;
          HG.fx.splash(b.x, b.y, 8, HG.scene.distToScale(b.d));
          HG.sfx.play('plop');
          this._startWaiting();
        }
        break;
      }

      case 'waiting': {
        const b = this.bob;
        b.x = b.tx;
        b.y = b.ty;
        // 가짜 입질
        while (this.wait.nibbles.length && this.stateT >= this.wait.nibbles[0]) {
          this.wait.nibbles.shift();
          b.nib = 0.3;
          HG.fx.ring(b.x, b.y, HG.scene.distToScale(b.d) * 0.6);
          HG.haptics.impact('LIGHT');
          HG.sfx.play('nibble');
        }
        b.nib = Math.max(0, b.nib - dt);
        if (this.stateT >= this.wait.total) this._bite();
        break;
      }

      case 'bite':
        if (this.stateT >= this.biteWindow) {
          HG.fx.pop('놓쳤다…', this.bob.x, this.bob.y - 30, 'bad');
          HG.sfx.play('escape');
          this._fail('미끼만 먹고 도망갔어요', '느낌표(!)가 뜨면 바로 탭!');
        }
        break;

      case 'reeling':
        this._updateReel(dt);
        HG.combat.update(dt, this);
        break;

      case 'harbor':
        HG.harbor.update(dt);
        break;

      case 'bossIntro':
      case 'boss':
        HG.boss.update(dt, this);
        HG.combat.update(dt, this);
        break;

      case 'ending':
        HG.ending.update(dt);
        break;

      case 'dex':
        HG.dex.update(dt);
        break;

      case 'landing':
        if (this.stateT >= 0.9) {
          this.setState('caught');
        }
        break;

      case 'retrieve':
        if (this.bob && this.retr) {
          const k = HG.U.clamp(this.stateT / 0.9, 0, 1);
          const tip = this.rodTip();
          this.bob.x = HG.U.lerp(this.retr.x, tip.x, k * k);
          this.bob.y = HG.U.lerp(this.retr.y, HG.scene.L.nearY + 10, k);
          this.bob.d = Math.max(0, this.bob.d - dt);
          if (k >= 1) this.bob.gone = true;
        }
        if (this.stateT >= 1.6) {
          this.msg = null;
          this.bob = null;
          this.setState('ready');
        }
        break;
    }
  },

  _updateReel(dt) {
    const R = CONFIG.reel;
    const rod = HG.player.rod();
    const r = this.reel;
    const sp = this.fish.sp;
    const U = HG.U;

    const T = CONFIG.trick;
    const tensionMul = 1 / rod.tensionLimit;

    // 기절 (무기에 맞음)
    if (r.stun > 0) {
      r.stun -= dt;
      r.struggling = false;
      r.warned = false;
    }
    r.netT = Math.max(0, r.netT - dt);

    if (r.jump) {
      // 공중: 감기/저항 없음, 텐션은 중간으로 돌아옴
      r.jump.t += dt;
      r.lx = U.clamp(r.lx + r.jump.dir * 0.4 * dt, -0.9, 0.9);
      r.tension += (0.4 - r.tension) * Math.min(1, dt * 1.5);
      if (r.jump.t >= r.jump.dur) {
        r.jump = null;
        r.nextStruggle = U.randRange(sp.struggleEvery);
        HG.fx.splash(this.bob.x, this.bob.y, 14, HG.scene.distToScale(this.bob.d));
        HG.sfx.play('splashS');
      }
    } else {
      // 저항 패턴
      if (r.stun > 0) {
        // 기절 중엔 저항 타이머 정지
      } else if (r.struggling) {
        r.struggleLeft -= dt;
        if (r.struggleLeft <= 0) {
          r.struggling = false;
          r.nextStruggle = U.randRange(sp.struggleEvery);
        }
      } else {
        r.nextStruggle -= dt;
        // 저항 직전 예고 (찌 쪽이 번쩍 + 약한 진동)
        if (!r.warned && r.nextStruggle <= R.telegraph) {
          r.warned = true;
          HG.haptics.impact('LIGHT');
          HG.sfx.play('warn');
        }
        if (r.nextStruggle <= 0) {
          r.warned = false;
          if (Math.random() < sp.jumpChance) {
            this._startJump();
          } else {
            r.struggling = true;
            r.struggleLeft = U.randRange(sp.struggleDur);
            r.lxV = (Math.random() < 0.5 ? -1 : 1) * U.rand(0.6, 1.1);
            HG.fx.pop('파닥파닥!', this.bob.x, this.bob.y - 26, 'info');
            HG.haptics.impact('LIGHT');
            HG.sfx.play('struggle');
          }
        }
      }
      // 한 번도 안 뛰었으면 중간쯤에서 한 번은 점프
      if (!r.jump && !r.jumped && r.stun <= 0 && !r.struggling && !r.warned &&
          r.meters < r.startMeters * T.forceJumpAt && r.meters > 3) {
        this._startJump();
      }

      if (!r.jump) {
        if (this.pressing) {
          const gain = sp.tensionGain * R.holdTensionRate * (r.struggling ? R.struggleTensionMul : 1);
          r.tension += gain * tensionMul * dt;
          const tMul = U.lerp(R.reelMulLow, R.reelMulHigh, U.clamp(r.tension, 0, 1));
          r.meters -= rod.reelSpeed * tMul * (r.struggling ? R.struggleReelMul : 1) * dt;
          r.tick = (r.tick || 0) - dt;
          if (r.tick <= 0) { r.tick = 0.1 - r.tension * 0.05; HG.sfx.play('reel', { t: r.tension }); }
        } else {
          r.tension -= (r.struggling ? R.struggleReleaseDecay : R.releaseDecay) * dt;
          if (r.stun <= 0) r.meters += sp.pullSpeed * (r.struggling ? 1 : R.calmDrift) * dt;
        }
      }
    }
    r.tension = U.clamp(r.tension, 0, 1.2);
    r.meters = Math.min(r.meters, CONFIG.cast.maxMeters * 1.05);

    // 좌우 저항 (화면에서 물고기가 이리저리)
    if (r.struggling) {
      r.lx += r.lxV * dt;
      if (Math.abs(r.lx) > 0.85) r.lxV = -r.lxV;
      r.wiggle += dt * 22;
      r.splashT -= dt;
      if (r.splashT <= 0) {
        r.splashT = 0.12;
        HG.fx.splash(this.bob.x, this.bob.y, 4, HG.scene.distToScale(this.bob.d) * 0.8);
      }
    } else {
      r.lx += (0 - r.lx) * dt * 0.6;
      r.wiggle += dt * 6;
    }

    const d = r.meters / CONFIG.cast.maxMeters;
    this.bob.d = d;
    this.bob.lx = r.lx;
    this.bob.x = HG.scene.lateralToX(r.lx, d);
    this.bob.y = HG.scene.distToY(d);
    this.fishPos = { x: this.bob.x, y: this.bob.y };
    if (r.jump) {
      const k = r.jump.t / r.jump.dur;
      this.fishPos.y -= r.jump.h * Math.sin(k * Math.PI);
    }

    // 느슨함 (점프·기절 중엔 안 셈)
    if (r.tension < R.slackThreshold && !r.jump && r.stun <= 0) r.slack += dt;
    else r.slack = Math.max(0, r.slack - dt * 2);

    // 판정
    if (r.tension >= 1) {
      HG.fx.shake(CONFIG.fx.shakeOnSnap);
      HG.haptics.notify('ERROR');
      HG.sfx.play('snap');
      HG.fx.pop('툭!', this.bob.x, this.bob.y - 20, 'bad');
      this._fail('줄이 끊어졌어요!', '텐션이 빨간색이면 손을 떼세요', true);
    } else if (r.slack >= R.slackLimit) {
      HG.haptics.notify('WARNING');
      HG.sfx.play('escape');
      this._fail('바늘이 빠졌어요…', '줄이 너무 느슨하면 도망가요');
    } else if (r.meters <= R.catchMeters) {
      this._land();
    }
  },

  _startJump() {
    const r = this.reel;
    const T = CONFIG.trick;
    const s = HG.scene.distToScale(this.bob.d);
    r.jump = { t: 0, dur: T.jumpTime, dir: r.lx > 0 ? -1 : 1, h: T.jumpHeight * (0.4 + 0.6 * s) };
    r.jumped = true;
    r.struggling = false;
    r.warned = false;
    HG.fx.splash(this.bob.x, this.bob.y, 16, s * 1.2);
    HG.haptics.impact('MEDIUM');
    HG.sfx.play('jump');
    HG.fx.pop('점프!', this.bob.x, Math.max(HG.scene.L.safeTop + 200, this.bob.y - r.jump.h - 30), 'big');
  },

  // ── 그리기 ────────────────────────────────────────────
  rodTip() {
    const S = HG.scene;
    const b = S.L.rodBase;
    let ang = -1.32; // 위쪽 살짝 오른쪽
    let len = 190;
    if (this.state === 'ready' && this.charging) {
      // 뒤로 젖힘: 짧아 보이고(원근) 오른쪽으로 기울어짐
      ang = -1.32 + this.power * 0.75;
      len = 190 - this.power * 70;
    } else if (this.state === 'casting') {
      const k = HG.U.clamp(this.stateT / 0.18, 0, 1);
      ang = HG.U.lerp(-0.6, -1.4, HG.U.easeOutCubic(k));
    } else if ((this.state === 'reeling' || this.state === 'boss') && this.bob) {
      // 물고기 쪽으로 살짝 기울임
      const dx = this.bob.x - b.x;
      ang = -1.32 + HG.U.clamp(dx / 400, -0.4, 0.4);
      len = 180;
    }
    return { x: b.x + Math.cos(ang) * len, y: b.y + Math.sin(ang) * len };
  },

  draw(ctx) {
    const S = HG.scene;
    const L = S.L;
    const U = HG.U;
    const t = this.t;
    HG.ui.begin();

    if (this.state === 'harbor') {
      HG.harbor.draw(ctx, this);
      HG.fx.drawTop(ctx);
      HG.hud.draw(ctx, this);
      return;
    }
    if (this.state === 'ending') {
      HG.ending.draw(ctx, this);
      return;
    }
    if (this.state === 'dex') {
      HG.dex.draw(ctx, this);
      HG.fx.drawTop(ctx);
      if (this.toastMsg) HG.hud._toast(ctx, this, L);
      return;
    }

    S.drawBackground(ctx, t);
    HG.fx.drawWater(ctx);

    const tip = this.rodTip();
    const reel = this.state === 'reeling' ? this.reel : null;

    // 물속 물고기 그림자 (입질·릴링 중)
    if (this.bob && (this.state === 'bite' || (this.state === 'reeling' && !reel.jump))) {
      const s = S.distToScale(this.bob.d);
      const len = (60 + 40 * this.fish.size) * s;
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#0d2e45';
      const wig = reel ? Math.sin(reel.wiggle) : Math.sin(t * 8) * 0.3;
      ctx.translate(this.bob.x, this.bob.y + 10 * s);
      ctx.rotate(reel ? (reel.lxV > 0 && reel.struggling ? Math.PI : 0) + wig * 0.15 : 0);
      ctx.beginPath();
      ctx.ellipse(len * 0.1, 0, len * 0.45, len * 0.16, 0, 0, U.TAU);
      ctx.moveTo(len * 0.5, 0);
      ctx.lineTo(len * 0.75, -len * 0.18 + wig * 4);
      ctx.lineTo(len * 0.75, len * 0.18 + wig * 4);
      ctx.fill();
      ctx.restore();
    }

    // 저항 예고: 물고기 위치에서 번쩍
    if (reel && reel.warned && !reel.struggling) {
      const s = S.distToScale(this.bob.d);
      const k = 0.5 + 0.5 * Math.sin(t * 40);
      ctx.strokeStyle = `rgba(255,225,77,${0.5 + 0.5 * k})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(this.bob.x, this.bob.y + 6 * s, (40 + 8 * k) * s, (14 + 3 * k) * s, 0, 0, U.TAU);
      ctx.stroke();
    }

    // 낚싯줄
    const hideLine = this.state === 'retrieve' && (this.snapped || (this.bob && this.bob.gone));
    if (this.bob && this.state !== 'landing' && this.state !== 'caught' && !hideLine) {
      const end = reel && this.fishPos ? this.fishPos : this.bob;
      const bx = end.x, by = end.y;
      let sag = 26;
      if (reel) sag = U.lerp(36, 0, U.clamp(reel.tension, 0, 1));
      ctx.strokeStyle = reel && reel.tension > CONFIG.reel.dangerZone ? 'rgba(255,90,80,0.95)' : 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      const mx = (tip.x + bx) / 2, my = (tip.y + by) / 2 + sag;
      ctx.quadraticCurveTo(mx, my, bx, by);
      ctx.stroke();
    }

    // 공중의 물고기 + 기절 표시
    if (reel) this._drawHookedFish(ctx);
    if (this.boss) HG.boss.draw(ctx, this, tip);

    // 찌
    if (this.bob && !hideLine && (this.state === 'casting' || this.state === 'waiting' || this.state === 'bite' || this.state === 'retrieve')) {
      this._drawBobber(ctx);
    }

    // 선착장 + 낚시꾼
    let bend = 0;
    if (reel) bend = -0.3 - reel.tension * 0.9;
    if (this.boss && this.state === 'boss') bend = -0.4 - this.boss.tension * 0.9;
    if (this.state === 'bite') bend = -0.5 - Math.abs(Math.sin(t * 30)) * 0.2;
    S.drawPier(ctx, t, tip, {
      bend,
      lean: this.charging ? -this.power : 0,
      cooler: (c, x, y) => HG.hud.coolerLabel(c, x, y, this),
    });

    if (this.state === 'reeling' || this.state === 'boss') HG.combat.drawShots(ctx);
    if (this.boss) HG.boss.drawOverlay(ctx, this);
    this._drawEscapees(ctx);
    HG.fx.drawTop(ctx);

    // 날아오르는 물고기
    if (this.state === 'landing') this._drawLanding(ctx);

    HG.hud.draw(ctx, this);
  },

  _drawBobber(ctx) {
    const S = HG.scene, U = HG.U;
    const b = this.bob;
    const s = S.distToScale(b.d) * (this.state === 'casting' ? U.lerp(1.2, 1, b.flyK || 0) : 1);
    let y = b.y;
    let sink = 0;
    if (this.state === 'waiting') {
      y += Math.sin(this.t * 2.2) * 1.2 * s;
      sink = b.nib > 0 ? Math.sin((b.nib / 0.3) * Math.PI) * 0.45 : 0;
    } else if (this.state === 'bite') {
      sink = 0.8 + Math.sin(this.t * 25) * 0.1;
    }
    const r = 7 * s;
    ctx.save();
    ctx.translate(b.x, y + sink * r * 2);
    // 몸통 (아래 흰색, 위 빨간색) — 수면 아래 부분은 잘라냄
    ctx.save();
    if (this.state !== 'casting') {
      ctx.beginPath();
      ctx.rect(-r * 2, -r * 6, r * 4, r * 6 - sink * r * 2 + r * 0.3);
      ctx.clip();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.1, 0, 0, U.TAU);
    ctx.fill();
    ctx.fillStyle = '#ff4433';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.2, r, r * 0.9, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ff4433';
    ctx.fillRect(-r * 0.18, -r * 3, r * 0.36, r * 2.2);
    ctx.strokeStyle = '#33141a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.1, 0, 0, U.TAU);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // 입질 느낌표
    if (this.state === 'bite') {
      const k = U.clamp(this.stateT / 0.15, 0, 1);
      const sc = U.easeOutBack(k) * (1 + Math.sin(this.t * 20) * 0.06);
      const ex = b.x, ey = b.y - 46 * Math.max(0.7, s);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.scale(sc, sc);
      ctx.fillStyle = '#ffdf3a';
      ctx.strokeStyle = '#1d2a3a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, U.TAU);
      ctx.fill();
      ctx.stroke();
      ctx.font = U.font(34, 900);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#d6261b';
      ctx.fillText('!', 0, 2);
      ctx.restore();
      // 남은 시간 링
      const left = 1 - this.stateT / this.biteWindow;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ex, ey, 30, -Math.PI / 2, -Math.PI / 2 + U.TAU * left);
      ctx.stroke();
    }
  },

  _drawHookedFish(ctx) {
    const U = HG.U, S = HG.scene;
    const r = this.reel, p = this.fishPos;
    if (!p) return;
    const s = S.distToScale(this.bob.d);
    if (r.jump) {
      const k = r.jump.t / r.jump.dur;
      const len = (70 + 40 * this.fish.size) * (0.5 + 0.7 * s);
      HG.fish.draw(ctx, this.fish.sp, p.x, p.y, {
        len,
        flip: r.jump.dir > 0,
        rot: (k - 0.5) * 1.2 * (r.jump.dir > 0 ? 1 : -1),
        wag: Math.sin(this.t * 30),
        face: r.stun > 0 ? 'shock' : this.fish.sp.look.face,
      });
      if (r.netT > 0) HG.combat._net(ctx, p.x, p.y, len * 0.55);
    }
    // 기절 별
    if (r.stun > 0) {
      ctx.fillStyle = '#ffe14d';
      ctx.strokeStyle = '#1d2a3a';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        const a = this.t * 6 + (i * U.TAU) / 3;
        const sx = p.x + Math.cos(a) * 26 * Math.max(0.6, s);
        const sy = p.y - 22 * Math.max(0.6, s) + Math.sin(a) * 7;
        this._star(ctx, sx, sy, 6);
      }
    }
  },

  _star(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },

  _drawEscapees(ctx) {
    const U = HG.U;
    for (const e of this.escapees) {
      if (e.t < 0 || e.t > 0.8) continue;
      const k = e.t / 0.8;
      const x = U.lerp(e.x0, e.x1, k);
      const y = U.lerp(e.y0, e.y1, k) - Math.sin(k * Math.PI) * 110;
      HG.fish.draw(ctx, e.sp, x, y, { len: 46, rot: k * 6, flip: e.x1 > e.x0, wag: Math.sin(this.t * 30), face: 'smug' });
    }
  },

  _drawLanding(ctx) {
    const U = HG.U;
    const f = this.fish;
    const l = this.landing;
    const k = U.clamp(this.stateT / 0.9, 0, 1);
    const e = U.easeOutCubic(k);
    const x = U.lerp(l.x0, l.x1, e);
    const y = U.lerp(l.y0, l.y1, e) - Math.sin(k * Math.PI) * 120;
    const len = U.lerp(50, 150 + 50 * f.size, e);
    HG.fish.draw(ctx, f.sp, x, y, {
      len,
      rot: (1 - k) * Math.PI * 2.5,
      wag: Math.sin(this.t * 30),
      face: 'shock',
    });
  },
};
