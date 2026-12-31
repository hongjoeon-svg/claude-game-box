// 무기 & 트릭샷: 물고기가 수면 위로 점프하면 탭해서 쏨
// - 물고기 근처(무기 radius 안)를 탭하면 발사체가 물고기를 따라가 명중
// - 명중하면 남은 거리 감소 + 기절 + 판매가 배수(트릭샷 보너스) + 슬로모션
HG.combat = {
  shots: [],
  cd: 0,      // 남은 쿨타임
  cdMax: 1,
  hintShown: false,

  reset() {
    this.shots.length = 0;
    this.cd = 0;
  },

  update(dt, g) {
    this.cd = Math.max(0, this.cd - dt);
    for (const s of this.shots) {
      s.t += dt;
      if (s.homing && g.fishPos) {
        s.tx = g.fishPos.x;
        s.ty = g.fishPos.y;
      }
      if (!s.done && s.t >= s.dur) {
        s.done = true;
        s.hx = s.tx;
        s.hy = s.ty;
        if (s.boss) HG.boss.shotHit(g, s);
        else if (s.homing && g.state === 'reeling' && g.reel && g.reel.jump) this._hit(g, s);
        else this._miss(g, s);
      }
    }
    this.shots = this.shots.filter((s) => !s.done || s.t < s.dur + 0.5);
  },

  // 점프 중 탭 → 발사 시도
  tryFire(g, x, y) {
    const w = HG.player.weapon();
    if (!w) {
      if (!this.hintShown) {
        this.hintShown = true;
        HG.fx.pop('무기가 없어요!', x, y - 20, 'bad');
        HG.sfx.play('deny');
        g.toast('항구 → 🔫 무기에서 작살을 사면 점프한 물고기를 쏠 수 있어요');
      }
      return false;
    }
    if (this.cd > 0) {
      HG.fx.pop('장전 중…', x, y - 20, 'info');
      HG.sfx.play('reload');
      return false;
    }
    const L = HG.scene.L;
    const ox = L.rodBase.x, oy = L.rodBase.y - 40;
    const fp = g.fishPos;
    const dist = Math.hypot(x - fp.x, y - fp.y);
    const homing = dist <= w.radius + 16; // 손가락 오차 16px
    const tx = homing ? fp.x : x, ty = homing ? fp.y : y;
    const travel = Math.hypot(tx - ox, ty - oy);
    this.shots.push({
      w, type: w.id, ox, oy, tx, ty, homing,
      t: 0, dur: Math.max(0.08, travel / w.speed), done: false,
    });
    this.cd = w.cooldown;
    this.cdMax = w.cooldown;
    HG.haptics.impact('LIGHT');
    HG.sfx.play('fire_' + w.id);
    return true;
  },

  // 보스 약점 노출 중: 어디를 탭해도 보스에게 유도 발사 (쿨타임 × cdMul)
  fireAtBoss(g, w, cdMul) {
    if (this.cd > 0) return false;
    const L = HG.scene.L;
    const ox = L.rodBase.x, oy = L.rodBase.y - 40;
    const fp = g.fishPos;
    const travel = Math.hypot(fp.x - ox, fp.y - oy);
    this.shots.push({
      w, type: w.id, ox, oy, tx: fp.x, ty: fp.y, homing: true, boss: true,
      t: 0, dur: Math.max(0.08, travel / w.speed), done: false,
    });
    this.cd = Math.max(CONFIG.bossFight.minAttackGap, w.cooldown * cdMul);
    this.cdMax = this.cd;
    HG.haptics.impact('LIGHT');
    HG.sfx.play('fire_' + w.id);
    return true;
  },

  _hit(g, s) {
    const r = g.reel, f = g.fish, w = s.w;
    const U = HG.U;
    const T = CONFIG.trick;
    r.stun = Math.max(r.stun || 0, w.stun);
    r.struggling = false;
    r.warned = false;
    r.hits = (r.hits || 0) + 1;
    HG.player.tutMark('jump');
    f.mult = Math.min(T.maxMult, (f.mult || 1) + w.trick);
    r.meters = Math.max(0, r.meters - w.damage);
    if (s.type === 'netgun') r.netT = w.stun;

    const x = s.hx, y = s.hy;
    g.slowmo(T.slowmo);
    HG.fx.shake(s.type === 'rocket' ? CONFIG.fx.shakeOnHit * 1.8 : CONFIG.fx.shakeOnHit);
    HG.haptics.impact('HEAVY');
    HG.sfx.play('hitS', { type: s.type });
    HG.fx.flash(s.type === 'rocket' ? 0.5 : 0.25);
    this._impactFx(s.type, x, y);
    HG.fx.pops = HG.fx.pops.filter((p) => p.text !== '점프!');
    HG.fx.pop(`트릭샷 ×${f.mult.toFixed(1)}`, x, y - 40, 'big');
    HG.fx.pop(`-${w.damage}m`, x, y + 34, 'good');

    // 한 방에 다 끌어오면 바로 포획
    if (r.meters <= CONFIG.reel.catchMeters) {
      HG.fx.pop('원샷 포획!', HG.scene.L.W / 2, y - 80, 'big');
      g._land();
    }
  },

  _miss(g, s) {
    HG.fx.pop('빗나감!', s.tx, s.ty - 16, 'bad');
    HG.sfx.play('miss');
    if (s.ty > HG.scene.L.horizonY) HG.fx.splash(s.tx, s.ty, 6, 0.6);
  },

  _impactFx(type, x, y) {
    const fx = HG.fx;
    if (type === 'watergun') {
      fx.splash(x, y, 26, 1.2, '#9fdcff');
    } else if (type === 'rocket') {
      fx.splash(x, y, 30, 1.6, '#ffb347');
      fx.splash(x, y, 20, 1.2, '#ff5a3c');
      fx.splash(x, y, 14, 0.9, '#fff3a0');
    } else if (type === 'slingshot') {
      fx.splash(x, y, 8, 0.7, '#d9d4c7');
    } else {
      fx.splash(x, y, 14, 1, '#fff6c2');
    }
  },

  // ── 그리기 ──
  drawShots(ctx) {
    const U = HG.U;
    for (const s of this.shots) {
      const k = U.clamp(s.t / s.dur, 0, 1);
      const hx = s.done ? s.hx : U.lerp(s.ox, s.tx, k);
      const hy = s.done ? s.hy : U.lerp(s.oy, s.ty, k) - (s.type === 'slingshot' || s.type === 'netgun' ? Math.sin(k * Math.PI) * 40 : 0);
      const ang = Math.atan2(s.ty - s.oy, s.tx - s.ox);
      const fade = s.done ? U.clamp(1 - (s.t - s.dur) / 0.5, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = fade;
      switch (s.type) {
        case 'harpoon': {
          // 밧줄 + 촉
          ctx.strokeStyle = '#e8dcc0';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(s.ox, s.oy);
          ctx.lineTo(hx, hy);
          ctx.stroke();
          this._spear(ctx, hx, hy, ang, '#c9ccd3', 26);
          break;
        }
        case 'rocket': {
          if (!s.done) {
            // 불꽃 꼬리
            for (let i = 0; i < 6; i++) {
              const bk = U.clamp(k - i * 0.04, 0, 1);
              ctx.fillStyle = i < 2 ? '#fff3a0' : i < 4 ? '#ffb347' : 'rgba(120,120,120,0.5)';
              ctx.beginPath();
              ctx.arc(U.lerp(s.ox, s.tx, bk), U.lerp(s.oy, s.ty, bk), 6 - i * 0.6, 0, U.TAU);
              ctx.fill();
            }
            this._spear(ctx, hx, hy, ang, '#e8473c', 32);
          } else {
            const e = (s.t - s.dur) / 0.5;
            ctx.fillStyle = `rgba(255,170,60,${1 - e})`;
            ctx.beginPath();
            ctx.arc(hx, hy, 20 + 50 * e, 0, U.TAU);
            ctx.fill();
          }
          break;
        }
        case 'slingshot':
          if (!s.done) {
            ctx.fillStyle = '#8d8a80';
            ctx.strokeStyle = '#3a3830';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(hx, hy, 5, 0, U.TAU);
            ctx.fill();
            ctx.stroke();
          }
          break;
        case 'watergun': {
          ctx.strokeStyle = 'rgba(150,215,255,0.85)';
          ctx.lineCap = 'round';
          ctx.lineWidth = 9;
          ctx.beginPath();
          const tail = s.done ? 1 : U.clamp(k - 0.35, 0, 1);
          ctx.moveTo(U.lerp(s.ox, s.tx, tail), U.lerp(s.oy, s.ty, tail));
          ctx.lineTo(hx, hy);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.8)';
          ctx.lineWidth = 3;
          ctx.stroke();
          break;
        }
        case 'netgun': {
          const rad = s.done ? s.w.radius * 0.9 : U.lerp(8, s.w.radius, k);
          this._net(ctx, hx, hy, rad);
          break;
        }
      }
      ctx.restore();
    }
  },

  _spear(ctx, x, y, ang, color, len) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.lineTo(-6, 0);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#1d2a3a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-8, -6);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  },

  _net(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, HG.U.TAU);
    ctx.clip();
    ctx.strokeStyle = 'rgba(245,240,220,0.9)';
    ctx.lineWidth = 1.5;
    for (let i = -r; i <= r; i += 9) {
      ctx.beginPath();
      ctx.moveTo(i - r, -r);
      ctx.lineTo(i + r, r);
      ctx.moveTo(i + r, -r);
      ctx.lineTo(i - r, r);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#a07a3a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, HG.U.TAU);
    ctx.stroke();
  },

  // 릴링 중 왼쪽 아래: 장착 무기 + 쿨타임
  drawHud(ctx, g) {
    const U = HG.U, L = HG.scene.L;
    const w = HG.player.weapon();
    const x = 50, y = L.pierTop - 44, r = 28;
    const jumping = (g.reel && g.reel.jump) || (g.boss && g.boss.frenzy > 0);
    ctx.save();
    if (jumping && w && this.cd <= 0) {
      const p = 1 + Math.sin(g.t * 18) * 0.08;
      ctx.translate(x, y);
      ctx.scale(p, p);
      ctx.translate(-x, -y);
    }
    ctx.fillStyle = w ? (jumping ? '#ff7a2f' : 'rgba(20,40,60,0.7)') : 'rgba(20,40,60,0.4)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, U.TAU);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.font = U.font(26, 400);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(w ? w.icon : '✋', x, y + 1);
    if (w && this.cd > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + U.TAU * (this.cd / this.cdMax));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.font = U.font(12, 800);
    U.strokeText(ctx, w ? w.name : '무기 없음', x, y + r + 12, '#fff', '#1d2a3a', 4);
  },
};
