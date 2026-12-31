// 보스전
//  bossIntro : 등장 연출 (2.6초)
//  boss      : 누르고 있으면 감아서 보스 HP를 깎음. 손을 떼면 HP가 조금씩 회복.
//              주기적으로 '약점 노출' → 수면 위로 떠오름 → 아무 데나 연타하면 무기 발사(맨손이면 꿀밤)
//  특수 패턴 : thrash(몸부림 강화) / ink(먹물: 탭해서 닦기) / grab(촉수: 예고 뒤 텐션 급상승) / dark(암흑)
HG.boss = {
  INTRO: 2.6,

  start(g) {
    const P = HG.player;
    const region = P.region();
    const sp = CONFIG.bosses[region.boss];
    const BF = CONFIG.bossFight;
    g.charging = false;
    g.fish = null;
    g.reel = null;
    HG.combat.reset();
    g.bob = { d: BF.distance, lx: 0, x: 0, y: 0 };
    g.boss = {
      id: region.boss, sp,
      rematch: P.d.bosses.includes(region.boss),
      hp: sp.hp, maxHp: sp.hp,
      tension: CONFIG.reel.startTension,
      slack: 0,
      struggling: false, struggleLeft: 0, warned: false,
      nextStruggle: HG.U.randRange(sp.struggleEvery),
      frenzy: 0, nextFrenzy: sp.frenzyEvery * 0.7,
      surface: 0,
      lx: 0, lxV: 0, wiggle: 0, splashT: 0,
      hits: 0, hitT: 0,
      ink: [],
      grab: null, nextGrab: 5,
      dark: 0, nextDark: 3,
    };
    this._place(g);
    g.setState('bossIntro');
    HG.fx.shake(8);
    HG.haptics.notify('WARNING');
    HG.sfx.play('bossIntro');
  },

  _place(g) {
    const b = g.boss, S = HG.scene;
    const d = CONFIG.bossFight.distance;
    g.bob.d = d;
    g.bob.lx = b.lx;
    g.bob.x = S.lateralToX(b.lx, d);
    g.bob.y = S.distToY(d);
    g.fishPos = { x: g.bob.x, y: g.bob.y - b.surface * 34 * S.distToScale(d) };
  },

  // ── 입력 ──
  // true 를 돌려주면 게임 쪽 처리는 생략
  onPress(g, x, y) {
    const b = g.boss;
    if (!b || g.state !== 'boss') return g.state === 'bossIntro';
    // 먹물 닦기
    for (let i = b.ink.length - 1; i >= 0; i--) {
      const k = b.ink[i];
      if (Math.hypot(x - k.x, y - k.y) < k.r) {
        b.ink.splice(i, 1);
        HG.fx.splash(x, y, 8, 0.7, '#2b1d33');
        HG.fx.pop('슥슥!', x, y - 10, 'info');
        HG.sfx.play('wipe');
        return false; // 닦으면서 계속 감기
      }
    }
    if (b.frenzy > 0) {
      this.attack(g, x, y);
      return true;
    }
    return false;
  },

  attack(g, x, y) {
    const b = g.boss;
    if (!b || b.frenzy <= 0) return;
    const w = HG.player.weapon();
    if (w) {
      HG.combat.fireAtBoss(g, w, b.sp.frenzyCdMul);
    } else {
      if (HG.combat.cd > 0) return;
      HG.combat.cd = HG.combat.cdMax = CONFIG.bossFight.minAttackGap;
      // 맨손 꿀밤
      const p = g.fishPos;
      this._damage(g, b.sp.bareDamage, p.x + HG.U.rand(-30, 30), p.y + HG.U.rand(-20, 10), '꿀밤!');
      HG.fx.shake(2);
      HG.haptics.impact('LIGHT');
      HG.sfx.play('bonk');
    }
  },

  shotHit(g, s) {
    const b = g.boss;
    if (!b || g.state !== 'boss') return;
    HG.combat._impactFx(s.type, s.hx, s.hy);
    const dmg = s.w.damage * CONFIG.bossFight.weaponDamageMul;
    this._damage(g, dmg, s.hx, s.hy, null);
    HG.fx.shake(s.type === 'rocket' ? 9 : 4);
    HG.haptics.impact(s.type === 'rocket' ? 'HEAVY' : 'MEDIUM');
    HG.sfx.play('hitS', { type: s.type });
  },

  _damage(g, dmg, x, y, label) {
    const b = g.boss;
    b.hp = Math.max(0, b.hp - dmg);
    b.hits++;
    b.hitT = 0.25;
    HG.fx.pop((label ? label + ' ' : '') + '-' + Math.round(dmg * 10) / 10, x, y - 30, 'good');
    if (b.hp <= 0) this._win(g);
  },

  // ── 갱신 ──
  update(dt, g) {
    const b = g.boss;
    if (!b) return;
    const U = HG.U, R = CONFIG.reel, BF = CONFIG.bossFight;
    const sp = b.sp;
    b.wiggle += dt * (b.struggling ? 18 : 5);
    b.hitT = Math.max(0, b.hitT - dt);

    if (g.state === 'bossIntro') {
      b.lx = Math.sin(g.stateT * 2) * 0.3;
      this._place(g);
      if (g.stateT > 0.4 && Math.random() < dt * 8) {
        HG.fx.splash(g.bob.x + U.rand(-60, 60), g.bob.y, 4, 0.9);
      }
      if (g.stateT >= this.INTRO) g.setState('boss');
      return;
    }

    const rod = HG.player.rod();
    const tensionMul = 1 / rod.tensionLimit;
    const reelMul = rod.reelSpeed / CONFIG.upgrades.reelSpeed.values[0];

    // 먹물 서서히 흐려짐
    for (const k of b.ink) k.life -= dt;
    b.ink = b.ink.filter((k) => k.life > 0);

    if (b.frenzy > 0) {
      // 약점 노출: 감기·저항 없음, 텐션은 안정
      b.frenzy -= dt;
      b.surface = Math.min(1, b.surface + dt * 4);
      b.tension += (0.35 - b.tension) * Math.min(1, dt * 2);
      b.struggling = false;
      b.warned = false;
      b.slack = 0;
      b.dark = 0;
      b.lx += (Math.sin(g.t * 1.5) * 0.25 - b.lx) * dt;
      if (b.frenzy <= 0) {
        b.nextFrenzy = sp.frenzyEvery;
        b.nextStruggle = U.randRange(sp.struggleEvery) * 0.6;
        HG.fx.pop('잠수!', g.fishPos.x, g.fishPos.y - 50, 'info');
        HG.player.tutMark('frenzy');
        HG.sfx.play('dive');
        HG.fx.splash(g.bob.x, g.bob.y, 22, 1.3);
      }
    } else {
      b.surface = Math.max(0, b.surface - dt * 3);
      b.nextFrenzy -= dt;
      if (b.nextFrenzy <= 0 && !b.struggling && !b.grab) {
        this._startFrenzy(g);
      } else {
        this._struggle(dt, g);
        this._special(dt, g);
      }

      // 감기 / 풀기
      if (g.pressing) {
        const thrash = sp.special === 'thrash' ? 1.3 : 1;
        const gain = sp.tensionGain * R.holdTensionRate * (b.struggling ? R.struggleTensionMul * thrash : 1);
        b.tension += gain * tensionMul * dt;
        const tMul = U.lerp(R.reelMulLow, R.reelMulHigh, U.clamp(b.tension, 0, 1));
        b.hp -= sp.reelDps * tMul * reelMul * (b.struggling ? R.struggleReelMul : 1) * dt;
        b.tick = (b.tick || 0) - dt;
        if (b.tick <= 0) { b.tick = 0.1 - b.tension * 0.05; HG.sfx.play('reel', { t: b.tension }); }
      } else {
        b.tension -= (b.struggling ? R.struggleReleaseDecay : R.releaseDecay) * dt;
        b.hp = Math.min(b.maxHp, b.hp + sp.regen * (b.struggling ? 1.5 : 1) * dt);
      }

      if (b.tension < R.slackThreshold) b.slack += dt;
      else b.slack = Math.max(0, b.slack - dt * 2);
    }
    b.tension = U.clamp(b.tension, 0, 1.2);

    // 좌우 움직임
    if (b.struggling) {
      b.lx += b.lxV * dt;
      if (Math.abs(b.lx) > 0.7) { b.lxV = -b.lxV; b.lx = U.clamp(b.lx, -0.7, 0.7); }
      b.splashT -= dt;
      if (b.splashT <= 0) {
        b.splashT = 0.1;
        HG.fx.splash(g.bob.x + U.rand(-30, 30), g.bob.y, 5, 1);
        if (sp.special === 'thrash') HG.fx.shake(1.5);
      }
    } else if (b.frenzy <= 0) {
      b.lx += (0 - b.lx) * dt * 0.4;
    }
    this._place(g);

    // 판정
    if (b.hp <= 0) {
      this._win(g);
    } else if (b.tension >= 1) {
      HG.fx.shake(CONFIG.fx.shakeOnSnap * 1.3);
      HG.haptics.notify('ERROR');
      HG.sfx.play('snap');
      HG.fx.pop('툭!', g.bob.x, g.bob.y - 20, 'bad');
      this._lose(g, '줄이 끊어졌어요!', '보스가 버틸 땐 손을 떼세요', true);
    } else if (b.slack >= R.slackLimit * 1.5) {
      HG.haptics.notify('WARNING');
      HG.sfx.play('escape');
      this._lose(g, '보스가 바늘을 뱉었어요!', '너무 오래 손을 떼면 놓쳐요');
    }
  },

  _struggle(dt, g) {
    const b = g.boss, sp = b.sp, U = HG.U, R = CONFIG.reel;
    if (b.struggling) {
      b.struggleLeft -= dt;
      if (b.struggleLeft <= 0) {
        b.struggling = false;
        b.nextStruggle = U.randRange(sp.struggleEvery);
      }
      return;
    }
    b.nextStruggle -= dt;
    if (!b.warned && b.nextStruggle <= R.telegraph) {
      b.warned = true;
      HG.haptics.impact('LIGHT');
      HG.sfx.play('warn');
    }
    if (b.nextStruggle <= 0) {
      b.warned = false;
      b.struggling = true;
      b.struggleLeft = U.randRange(sp.struggleDur);
      b.lxV = (Math.random() < 0.5 ? -1 : 1) * U.rand(0.5, 0.9);
      HG.fx.pop(sp.special === 'thrash' ? '대난동!' : '버틴다!', g.bob.x, g.bob.y - 40, 'info');
      HG.haptics.impact('MEDIUM');
      HG.sfx.play('struggle');
      if (sp.special === 'ink' && Math.random() < 0.65) this._spray(g);
    }
  },

  _special(dt, g) {
    const b = g.boss, sp = b.sp, U = HG.U, BF = CONFIG.bossFight, L = HG.scene.L;
    if (sp.special === 'grab') {
      if (b.grab) {
        b.grab.t += dt;
        if (b.grab.phase === 'warn' && b.grab.t >= BF.grabWarn) {
          b.grab = { phase: 'hit', t: 0, x: b.grab.x };
          b.tension += BF.grabTension * (g.pressing ? 1 : 0.5);
          HG.fx.shake(9);
          HG.haptics.notify('ERROR');
          HG.sfx.play('grab');
          HG.fx.pop('촉수 공격!', b.grab.x, L.pierTop - 70, 'bad');
          HG.fx.splash(b.grab.x, L.pierTop - 10, 18, 1.2);
        } else if (b.grab.phase === 'hit' && b.grab.t >= 0.6) {
          b.grab = null;
          b.nextGrab = U.rand(4.5, 7);
        }
      } else if (!b.struggling) {
        b.nextGrab -= dt;
        if (b.nextGrab <= 0) {
          b.grab = { phase: 'warn', t: 0, x: U.rand(L.W * 0.2, L.W * 0.8) };
          HG.haptics.impact('MEDIUM');
          HG.sfx.play('grabWarn');
        }
      }
    } else if (sp.special === 'dark') {
      if (b.dark > 0) {
        b.dark -= dt;
      } else {
        b.nextDark -= dt;
        if (b.nextDark <= 0) {
          b.dark = 4;
          b.nextDark = U.rand(5, 8);
          HG.fx.pop('…암흑…', L.W / 2, L.H * 0.35, 'bad');
          HG.sfx.play('dark');
        }
      }
    }
  },

  _spray(g) {
    const b = g.boss, U = HG.U, L = HG.scene.L;
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      b.ink.push({
        x: U.rand(50, L.W - 50), y: U.rand(L.safeTop + 140, L.pierTop + 40),
        r: U.rand(40, 70), life: 6, seed: Math.random() * 100,
      });
    }
    HG.fx.pop('먹물 발사!', g.bob.x, g.bob.y - 60, 'bad');
    HG.sfx.play('ink');
    HG.fx.splash(g.bob.x, g.bob.y, 20, 1.2, '#2b1d33');
    g.toast('먹물은 탭해서 닦을 수 있어요!');
  },

  _startFrenzy(g) {
    const b = g.boss;
    b.frenzy = b.sp.frenzyTime;
    b.struggling = false;
    b.warned = false;
    b.grab = null;
    b.nextGrab = Math.max(b.nextGrab, 2.5);
    b.ink.length = 0;
    HG.combat.cd = 0;
    g.slowmo(0.25);
    HG.fx.splash(g.bob.x, g.bob.y, 30, 1.6);
    HG.fx.shake(6);
    HG.haptics.notify('SUCCESS');
    HG.sfx.play('frenzy');
  },

  _win(g) {
    const b = g.boss;
    if (!b || g.state !== 'boss') return;
    const P = HG.player;
    const rec = P.beatBoss(b.id, b.rematch ? CONFIG.bossFight.rematchRewardMul : 1);
    g.fish = {
      id: b.id, sp: b.sp, isBoss: true, size: 1.3, kg: b.sp.kg || 0,
      quote: b.sp.quote, mult: 1, price: rec.reward,
      isFirst: rec.first, unlocked: rec.unlocked, hits: b.hits,
    };
    const from = g.fishPos;
    g.landing = { x0: from.x, y0: from.y, x1: HG.scene.L.W / 2, y1: HG.scene.L.H * 0.4 };
    g.boss = null;
    g.reel = null;
    g.slowmo(0.5);
    g.setState('landing');
    HG.fx.pop('보스 격파!', HG.scene.L.W / 2, HG.scene.L.H * 0.3, 'big');
    HG.fx.splash(from.x, from.y, 40, 1.8);
    HG.fx.shake(14);
    HG.fx.flash(0.7);
    HG.fx.confetti();
    HG.haptics.notify('SUCCESS');
    HG.sfx.play('bossWin');
  },

  _lose(g, text, sub, snapped) {
    g.boss = null;
    g._fail(text, sub + ' · 다시 도전할 수 있어요', snapped);
  },

  // ── 그리기 (물/보스/줄) ──
  draw(ctx, g, tip) {
    const b = g.boss;
    if (!b) return;
    const U = HG.U, S = HG.scene;
    const s = S.distToScale(CONFIG.bossFight.distance);
    const x = g.bob.x, y = g.bob.y;
    const intro = g.state === 'bossIntro' ? U.clamp(g.stateT / 1.2, 0, 1) : 1;
    const len = 260 * s * 1.6;

    // 물속 그림자
    const sh = (1 - b.surface) * intro;
    if (sh > 0.01) {
      ctx.save();
      ctx.globalAlpha = 0.5 * sh;
      ctx.translate(x, y + 16 * s);
      const w = Math.sin(b.wiggle) * 0.08;
      ctx.rotate(w);
      ctx.fillStyle = '#081a26';
      ctx.beginPath();
      ctx.ellipse(0, 0, len * 0.5 * intro, len * 0.17 * intro, 0, 0, U.TAU);
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const a = (i / 4 - 0.5) * 1.6;
        ctx.beginPath();
        ctx.ellipse(Math.sin(a) * len * 0.45, Math.cos(a) * len * 0.12, len * 0.12, len * 0.04, a + Math.sin(g.t * 3 + i) * 0.3, 0, U.TAU);
        ctx.fill();
      }
      ctx.restore();
      // 거품
      if (Math.random() < 0.3) HG.fx.splash(x + U.rand(-len * 0.4, len * 0.4), y, 1, 0.5, 'rgba(255,255,255,0.8)');
    }

    // 낚싯줄
    if (g.state === 'boss') {
      const p = g.fishPos;
      const sag = U.lerp(36, 0, U.clamp(b.tension, 0, 1));
      ctx.strokeStyle = b.tension > CONFIG.reel.dangerZone ? 'rgba(255,90,80,0.95)' : 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo((tip.x + p.x) / 2, (tip.y + p.y) / 2 + sag, p.x, p.y);
      ctx.stroke();
    }

    // 떠오른 보스
    if (b.surface > 0.01) {
      const p = g.fishPos;
      ctx.save();
      // 수면 아래는 잘라냄
      ctx.beginPath();
      ctx.rect(0, 0, S.L.W, y + 8 * s);
      ctx.clip();
      const rise = U.easeOutBack(b.surface);
      HG.fish.draw(ctx, b.sp, p.x, y + len * 0.35 * (1 - rise) - 10 * s, {
        len, wag: Math.sin(g.t * 6) * 0.5,
        rot: Math.sin(g.t * 2) * 0.06,
        face: b.hitT > 0 ? 'shock' : b.sp.look.face,
        blink: b.hitT > 0.15,
        t: g.t,
      });
      ctx.restore();
      // 물결 고리
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + 6 * s, len * 0.55, len * 0.1, 0, 0, U.TAU);
      ctx.stroke();
      // 약점 표시
      if (b.frenzy > 0) {
        const k = 0.5 + 0.5 * Math.sin(g.t * 14);
        ctx.strokeStyle = `rgba(255,70,60,${0.6 + 0.4 * k})`;
        ctx.lineWidth = 4;
        const ty = p.y - len * 0.05;
        ctx.beginPath();
        ctx.arc(x, ty, 26 + k * 6, 0, U.TAU);
        ctx.moveTo(x - 40, ty); ctx.lineTo(x - 16, ty);
        ctx.moveTo(x + 16, ty); ctx.lineTo(x + 40, ty);
        ctx.moveTo(x, ty - 40); ctx.lineTo(x, ty - 16);
        ctx.moveTo(x, ty + 16); ctx.lineTo(x, ty + 40);
        ctx.stroke();
      }
    }

    // 저항 예고
    if (b.warned && !b.struggling && g.state === 'boss') {
      const k = 0.5 + 0.5 * Math.sin(g.t * 40);
      ctx.strokeStyle = `rgba(255,225,77,${0.5 + 0.5 * k})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y + 6 * s, len * 0.5, len * 0.14, 0, 0, U.TAU);
      ctx.stroke();
    }
  },

  // 선착장 위에 덮이는 것들 (촉수/먹물/암흑)
  drawOverlay(ctx, g) {
    const b = g.boss;
    if (!b) return;
    const U = HG.U, L = HG.scene.L;

    if (b.grab) {
      const gx = b.grab.x;
      if (b.grab.phase === 'warn') {
        const k = b.grab.t / CONFIG.bossFight.grabWarn;
        ctx.strokeStyle = `rgba(255,60,50,${0.4 + 0.6 * Math.abs(Math.sin(g.t * 20))})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(gx, L.pierTop - 6, 40 + 20 * k, 10 + 4 * k, 0, 0, U.TAU);
        ctx.stroke();
        ctx.font = U.font(26, 900);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        U.strokeText(ctx, '⚠ 촉수!', gx, L.pierTop - 50, '#ff5a4a', '#1d0606', 6);
      } else {
        // 촉수가 솟구쳐 데크를 내려침
        const k = U.clamp(b.grab.t / 0.25, 0, 1) * (1 - U.clamp((b.grab.t - 0.35) / 0.25, 0, 1));
        const top = L.pierTop - 10 - 200 * k;
        const col = b.sp.look.color, out = b.sp.look.outline;
        ctx.lineCap = 'round';
        for (const pass of [0, 1]) {
          ctx.strokeStyle = pass ? col : out;
          ctx.lineWidth = pass ? 26 : 32;
          ctx.beginPath();
          ctx.moveTo(gx - 20, L.pierTop - 4);
          ctx.quadraticCurveTo(gx + 40, (top + L.pierTop) / 2, gx + 10 * Math.sin(g.t * 10), top);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        for (let i = 1; i < 5; i++) {
          const yy = U.lerp(L.pierTop - 4, top, i / 5);
          ctx.beginPath();
          ctx.arc(gx + 6, yy, 4, 0, U.TAU);
          ctx.fill();
        }
      }
    }

    // 먹물
    for (const k of b.ink) {
      const a = U.clamp(k.life / 1.5, 0, 1) * 0.92;
      ctx.fillStyle = `rgba(30,18,38,${a})`;
      ctx.beginPath();
      ctx.arc(k.x, k.y, k.r * 0.7, 0, U.TAU);
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * U.TAU + k.seed;
        const d = k.r * (0.55 + 0.2 * Math.sin(k.seed * 3 + i));
        const cx = k.x + Math.cos(ang) * d, cy = k.y + Math.sin(ang) * d;
        ctx.moveTo(cx + k.r * 0.3, cy);
        ctx.arc(cx, cy, k.r * (0.22 + 0.1 * Math.sin(k.seed + i * 2)), 0, U.TAU);
      }
      ctx.fill();
      // 흘러내림
      for (let i = 0; i < 2; i++) {
        const dx = (i ? 0.3 : -0.25) * k.r;
        const len = k.r * 0.5 + (6 - k.life) * (6 + i * 4);
        U.roundRect(ctx, k.x + dx - 5, k.y, 10, len, 5);
        ctx.fill();
      }
    }

    // 암흑
    if (b.dark > 0 || b.sp.special === 'dark') {
      const p = g.fishPos;
      const strong = b.dark > 0 ? U.clamp(Math.min(b.dark, 4 - b.dark) / 0.5, 0, 1) : 0;
      const base = 0.25;
      const a = base + (0.88 - base) * strong;
      const rg = ctx.createRadialGradient(p.x, p.y, 40, p.x, p.y, Math.max(L.W, L.H) * 0.8);
      rg.addColorStop(0, `rgba(5,2,12,${a * 0.2})`);
      rg.addColorStop(0.25, `rgba(5,2,12,${a})`);
      rg.addColorStop(1, `rgba(5,2,12,${Math.min(1, a + 0.08)})`);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, L.W, L.H);
      if (strong > 0.3) {
        // 어둠 속 눈들
        const rnd = U.seeded(7);
        for (let i = 0; i < 8; i++) {
          const ex = rnd() * L.W, ey = L.safeTop + 120 + rnd() * (L.H * 0.6);
          const open = Math.sin(g.t * 2 + i * 3) > -0.6;
          if (!open) continue;
          ctx.fillStyle = `rgba(255,220,90,${strong * 0.9})`;
          ctx.beginPath();
          ctx.ellipse(ex, ey, 7, 4, 0, 0, U.TAU);
          ctx.fill();
          ctx.fillStyle = '#000';
          ctx.fillRect(ex - 1, ey - 3, 2, 6);
        }
      }
    }
  },

  // ── 화면 UI ──
  drawHud(ctx, g) {
    const b = g.boss;
    if (!b) return;
    const U = HG.U, L = HG.scene.L, R = CONFIG.reel;
    const hud = HG.hud;

    if (g.state === 'bossIntro') {
      const k = U.clamp(g.stateT / 0.4, 0, 1);
      const fade = g.stateT > this.INTRO - 0.4 ? (this.INTRO - g.stateT) / 0.4 : 1;
      ctx.save();
      ctx.globalAlpha = U.clamp(fade, 0, 1);
      ctx.fillStyle = 'rgba(10,0,0,0.45)';
      ctx.fillRect(0, L.H * 0.3, L.W, 130);
      ctx.fillStyle = '#ff3b30';
      ctx.fillRect(0, L.H * 0.3, L.W, 5);
      ctx.fillRect(0, L.H * 0.3 + 125, L.W, 5);
      const s = U.easeOutBack(k);
      ctx.translate(L.W / 2, L.H * 0.3 + 65);
      ctx.scale(s, s);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = U.font(15, 900);
      U.strokeText(ctx, '⚠ WARNING ⚠  보스 출현', 0, -36, '#ffd23a', '#1d0606', 4);
      ctx.font = U.font(34, 900);
      U.strokeText(ctx, b.sp.name, 0, 2, '#fff', '#1d0606', 7);
      ctx.font = U.font(14, 800);
      U.strokeText(ctx, b.sp.intro, 0, 38, '#ffd8d0', '#1d0606', 4);
      ctx.restore();
      return;
    }

    // 상단 패널: 보스 HP + 텐션
    const pw = L.W - 40, px = 20, py = L.safeTop + 52;
    hud._pill(ctx, px - 6, py - 6, pw + 12, 84, 'rgba(30,10,16,0.78)');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = U.font(14, 900);
    ctx.fillStyle = '#ffd23a';
    ctx.fillText('👑 ' + b.sp.name, px + 8, py + 9);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = U.font(12, 800);
    ctx.fillText(`${Math.ceil(b.hp)} / ${b.maxHp}`, px + pw - 8, py + 9);
    const bx = px + 8, bw = pw - 16;
    U.roundRect(ctx, bx, py + 20, bw, 14, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fill();
    const hr = U.clamp(b.hp / b.maxHp, 0, 1);
    if (hr > 0.01) {
      U.roundRect(ctx, bx, py + 20, Math.max(14, bw * hr), 14, 7);
      ctx.fillStyle = b.hitT > 0 ? '#fff' : '#ff3b5c';
      ctx.fill();
    }
    // 텐션
    const ty = py + 48, tbx = px + 52, tbw = pw - 64;
    ctx.textAlign = 'left';
    ctx.font = U.font(13, 800);
    ctx.fillStyle = '#fff';
    ctx.fillText('텐션', px + 8, ty + 8);
    U.roundRect(ctx, tbx, ty, tbw, 16, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,70,60,0.35)';
    U.roundRect(ctx, tbx + tbw * R.dangerZone, ty, tbw * (1 - R.dangerZone), 16, 8);
    ctx.fill();
    const tv = U.clamp(b.tension, 0, 1);
    const danger = tv > R.dangerZone;
    if (tv > 0.01) {
      U.roundRect(ctx, tbx, ty, Math.max(16, tbw * tv), 16, 8);
      ctx.fillStyle = danger ? '#ff4d3d' : tv > 0.55 ? '#facc15' : '#4ade80';
      ctx.fill();
    }

    // 경고/상태 문구
    let warn = null, col = '#ffe14d';
    if (b.frenzy > 0) { warn = '💥 약점 노출! 연타! 💥'; col = '#ff7a2f'; }
    else if (danger) { warn = '줄이 끊어지기 직전! 손을 떼요!'; col = '#ff6b5a'; }
    else if (b.slack > 0.6) { warn = '줄이 느슨해요! 감아요!'; col = '#ff6b5a'; }
    else if (b.struggling) warn = '보스가 버티는 중!';
    else if (b.warned) warn = '⚠ 곧 버텨요! 손 뗄 준비';
    if (warn) {
      ctx.font = U.font(b.frenzy > 0 ? 24 : 20, 900);
      ctx.textAlign = 'center';
      const bounce = Math.sin(g.t * 12) * 2;
      U.strokeText(ctx, warn, L.W / 2, py + 108 + bounce, col, '#1d2a3a', 5);
    }
    if (b.frenzy > 0) {
      const fw = 160, fr = b.frenzy / b.sp.frenzyTime;
      U.roundRect(ctx, (L.W - fw) / 2, py + 126, fw, 8, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fill();
      U.roundRect(ctx, (L.W - fw) / 2, py + 126, fw * fr, 8, 4);
      ctx.fillStyle = '#ff7a2f';
      ctx.fill();
    }

    HG.combat.drawHud(ctx, g);

    // 하단 안내
    let text;
    if (b.frenzy > 0) text = HG.player.weapon() ? '🎯 아무 데나 연타! 무기 난사!' : '✊ 아무 데나 연타! 꿀밤 공격!';
    else if (b.ink.length) text = '먹물을 탭해서 닦아요!';
    else text = g.pressing ? '감는 중… 버티면 손 떼기!' : '누르면 감기 · 오래 떼면 보스 체력 회복';
    const y = L.H - L.safeBottom - 30;
    ctx.font = U.font(16, 800);
    const w = ctx.measureText(text).width + 36;
    hud._pill(ctx, (L.W - w) / 2, y - 20, w, 40, b.frenzy > 0 ? 'rgba(214,80,27,0.9)' : 'rgba(20,40,60,0.65)');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText(text, L.W / 2, y + 1);
  },
};

// ── 엔딩 ─────────────────────────────────────────────────
HG.ending = {
  LINES: [
    { who: '미지의 무언가', text: '…너, 끝까지 놓지 않았구나.' },
    { who: '나', text: '낚시꾼은 줄을 놓지 않는다! (사실 손에 쥐 났음)' },
    { who: '미지의 무언가', text: '나는 심해에서 천 년 동안 혼자였어.' },
    { who: '미지의 무언가', text: '…혹시 나랑 한강 가서 라면 먹을래?' },
    { who: '나', text: '…좋아. 근데 너 냄비에 안 들어갈 것 같은데.' },
    { who: '', text: '그렇게 한강엔 전설이 하나 더 생겼다.' },
  ],
  idx: 0,
  t: 0,

  start(g) {
    this.idx = 0;
    this.t = 0;
    HG.player.d.ending = true;
    HG.save.persist();
    g.setState('ending');
  },

  onPress(g) {
    if (this.t < 0.3) return;
    if (this.idx < this.LINES.length) {
      this.idx++;
      this.t = 0;
    }
  },

  update(dt) {
    this.t += dt;
  },

  draw(ctx, g) {
    const U = HG.U, L = HG.scene.L;
    const { W, H } = L;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0b0f2e');
    bg.addColorStop(0.5, '#2b2160');
    bg.addColorStop(1, '#f08a5d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // 별
    const rnd = U.seeded(3);
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 50; i++) {
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(g.t + i));
      ctx.fillRect(rnd() * W, rnd() * H * 0.5, 2, 2);
    }
    ctx.globalAlpha = 1;
    // 두 주인공
    const cy = H * 0.42;
    HG.fish.draw(ctx, CONFIG.bosses.unknown, W * 0.62, cy + Math.sin(g.t * 1.5) * 6, {
      len: 200, face: 'happy', t: g.t, blink: g.t % 4 < 0.15,
    });
    // 낚시꾼 (간단한 앞모습)
    const px = W * 0.26, py = cy + 50;
    ctx.fillStyle = '#3d6fb8';
    U.roundRect(ctx, px - 28, py - 10, 56, 70, 18);
    ctx.fill();
    ctx.fillStyle = '#e9b949';
    U.roundRect(ctx, px - 20, py - 4, 40, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#f0c9a0';
    ctx.beginPath();
    ctx.arc(px, py - 32, 22, 0, U.TAU);
    ctx.fill();
    ctx.fillStyle = '#1b1b22';
    ctx.beginPath();
    ctx.arc(px - 8, py - 34, 3, 0, U.TAU);
    ctx.arc(px + 8, py - 34, 3, 0, U.TAU);
    ctx.fill();
    ctx.strokeStyle = '#1b1b22';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, py - 26, 8, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.fillStyle = '#f1e3b5';
    ctx.beginPath();
    ctx.ellipse(px, py - 50, 30, 8, 0, 0, U.TAU);
    ctx.fill();
    ctx.fillStyle = '#e8d49a';
    ctx.beginPath();
    ctx.arc(px, py - 52, 18, Math.PI, 0);
    ctx.fill();
    // 라면 냄비 김
    ctx.fillStyle = '#c9ccd3';
    U.roundRect(ctx, W * 0.42, py + 30, 50, 26, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const sx = W * 0.42 + 12 + i * 13;
      ctx.beginPath();
      ctx.moveTo(sx, py + 26);
      ctx.quadraticCurveTo(sx + 6 * Math.sin(g.t * 3 + i), py + 10, sx, py - 4);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (this.idx < this.LINES.length) {
      const ln = this.LINES[this.idx];
      const bw = W - 40, bh = 120, by = H - L.safeBottom - 40 - bh;
      U.roundRect(ctx, 20, by, bw, bh, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#1d2a3a';
      ctx.stroke();
      if (ln.who) {
        ctx.font = U.font(14, 900);
        ctx.fillStyle = ln.who === '나' ? '#2f7fd6' : '#7c3aed';
        ctx.textAlign = 'left';
        ctx.fillText(ln.who, 38, by + 22);
      }
      ctx.textAlign = 'center';
      ctx.font = U.font(17, 800);
      ctx.fillStyle = '#1d2a3a';
      const shown = ln.text.slice(0, Math.floor(this.t * 30));
      const lines = HG.hud._wrap(ctx, shown, bw - 40);
      lines.forEach((s, i) => ctx.fillText(s, W / 2, by + 56 + i * 24));
      ctx.font = U.font(12, 700);
      ctx.fillStyle = '#9ca3af';
      ctx.fillText('탭해서 계속 ▶', W / 2, by + bh - 14);
      return;
    }

    // 결과 화면
    const d = HG.player.d;
    const species = Object.keys(d.stats.count).filter((id) => CONFIG.fish[id]).length;
    const total = Object.keys(CONFIG.fish).length;
    const cw = W - 48, ch = 300, cx = 24, cyy = H * 0.5 - 40;
    U.roundRect(ctx, cx, cyy, cw, ch, 22);
    ctx.fillStyle = 'rgba(255,250,240,0.97)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1d2a3a';
    ctx.stroke();
    ctx.font = U.font(28, 900);
    ctx.fillStyle = '#c2410c';
    ctx.fillText('🏆 한강 낚시왕 등극! 🏆', W / 2, cyy + 40);
    ctx.font = U.font(16, 800);
    ctx.fillStyle = '#1d2a3a';
    const rows = [
      `총 잡은 물고기  ${d.stats.caught}마리`,
      `벌어들인 코인  🪙 ${d.stats.earned.toLocaleString()}`,
      `발견한 어종  ${species} / ${total}`,
      `쓰러뜨린 보스  ${d.bosses.length} / 4`,
    ];
    rows.forEach((r, i) => ctx.fillText(r, W / 2, cyy + 88 + i * 32));
    ctx.font = U.font(13, 700);
    ctx.fillStyle = '#6b7280';
    ctx.fillText('도감을 채우고 기록을 갱신해 보세요!', W / 2, cyy + 222);
    HG.ui.button(ctx, 'ending-continue', cx + 30, cyy + ch - 64, cw - 60, 50, {
      label: '🎣 계속 낚시하기', size: 18, color: '#22a86b',
      onTap: () => g.goHarbor(),
    });
  },
};
