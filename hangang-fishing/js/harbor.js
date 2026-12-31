// 항구 화면: 물고기 판매 + 장비 업그레이드 상점
HG.harbor = {
  tab: 'sell', // 'sell' | 'shop' | 'weapon' | 'map'
  line: '',
  lineT: 0,
  coinFly: [],
  flash: null, // { key, t } 업그레이드 반짝

  LINES: {
    hello: ['어서 와~ 오늘 좀 잡았어?', '한강 수산 문 열었습니다~', '물 좋은 놈으로 가져왔지?'],
    empty: ['빈손이네? 낚시부터 하고 와~', '아이스박스가 텅텅 비었구먼.'],
    sell: ['싱싱하네! 또 와~', '오케이, 계산 끝!', '이 정도면 오늘 장사 했다!'],
    rare: ['오~ {name}! 귀한 놈이네!', '이야, {name}를 다 잡아오고!', '{name}?! 이거 사진 찍어도 돼?'],
    travel: ['조심히 다녀와~', '거긴 물고기가 더 세다던데?', '배 멀미약 챙겼어?'],
    big: ['와 이거 월척이네!', '이 덩치 봐라, 팔 아프겠다!'],
    buy: ['좋은 선택이야!', '이걸로 대물 한번 노려봐~', '장비빨도 실력이지!'],
    poor: ['코인이 좀 모자라는데…', '외상은 안 돼~'],
    weapon: ['그걸로 낚시를…? 뭐, 잡기만 하면 되지!', '물고기한테 미안해지는 무기네…', '사용법은 묻지 마~'],
    equip: ['오늘은 그걸로 가는구나!', '장비 바꿨네~'],
  },

  enter() {
    this.tab = 'sell';
    this.coinFly.length = 0;
    this.say(HG.player.d.basket.length ? 'hello' : 'empty');
  },

  say(kind, vars = {}) {
    this.line = HG.U.pick(this.LINES[kind]).replace(/\{(\w+)\}/g, (_, k) => vars[k] || '');
    this.lineT = 0;
  },

  update(dt) {
    this.lineT += dt;
    for (const c of this.coinFly) c.t += dt;
    this.coinFly = this.coinFly.filter((c) => c.t < c.delay + 0.7);
    if (this.flash) {
      this.flash.t += dt;
      if (this.flash.t > 0.8) this.flash = null;
    }
  },

  layout() {
    const L = HG.scene.L;
    const aTop = L.safeTop + 58;
    const goY = L.H - L.safeBottom - 78;
    return {
      aTop,
      counterY: aTop + 152,
      pTop: aTop + 170,
      pBottom: goY - 14,
      goY,
      px: 14,
      pw: L.W - 28,
    };
  },

  // ── 행동 ──
  // 광고 보고 2배로 팔기
  sellDouble() {
    if (!HG.player.d.basket.length) return;
    HG.ads.showRewardedAd('doubleSell').then((ok) => {
      if (ok) this.sell(CONFIG.ads.sellMul);
    });
  },

  sell(mul = 1) {
    const d = HG.player.d;
    if (!d.basket.length) { this.say('empty'); return; }
    const rare = d.basket.find((f) => ['희귀', '전설'].includes(CONFIG.fish[f.id].grade));
    const hasBig = d.basket.some((f) => f.kg >= CONFIG.fish[f.id].weight[1] * 0.85);
    const n = d.basket.length;
    const total = HG.player.sellAll(mul);
    if (rare) this.say('rare', { name: CONFIG.fish[rare.id].name });
    else this.say(hasBig ? 'big' : 'sell');
    const lay = this.layout();
    const L = HG.scene.L;
    for (let i = 0; i < Math.min(14, 4 + n * 2); i++) {
      this.coinFly.push({
        x: L.W / 2 + HG.U.rand(-60, 60), y: lay.pBottom - 40 + HG.U.rand(-10, 10),
        t: 0, delay: i * 0.05,
      });
    }
    HG.fx.pop(`+${total.toLocaleString()} 코인${mul > 1 ? ` (×${mul})` : ''}`, L.W / 2, lay.pBottom - 90, 'big');
    HG.haptics.notify('SUCCESS');
    HG.sfx.play('sell');
    HG.player.tutMark('sell');
  },

  buy(key) {
    if (HG.player.buyUpgrade(key)) {
      this.say('buy');
      this.flash = { key, t: 0 };
      HG.haptics.notify('SUCCESS');
      HG.sfx.play('buy');
    } else {
      this.say('poor');
      HG.sfx.play('deny');
    }
  },

  // ── 그리기 ──
  draw(ctx, g) {
    const L = HG.scene.L, U = HG.U;
    const lay = this.layout();
    this._background(ctx, g, lay);
    this._stall(ctx, g, lay);

    // 패널
    U.roundRect(ctx, lay.px, lay.pTop, lay.pw, lay.pBottom - lay.pTop, 22);
    ctx.fillStyle = '#fff8ea';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1d2a3a';
    ctx.stroke();

    // 탭
    const basketN = HG.player.d.basket.length;
    const tabs = [
      ['sell', `🐟 판매${basketN ? ` ${basketN}` : ''}`],
      ['shop', '🛠 장비'],
      ['weapon', '🔫 무기'],
      ['map', '🗺 지역'],
    ];
    const tw = (lay.pw - 24 - 8 * (tabs.length - 1)) / tabs.length;
    const ty = lay.pTop + 12;
    tabs.forEach(([id, label], i) => {
      HG.ui.button(ctx, 'tab-' + id, lay.px + 12 + i * (tw + 8), ty, tw, 40, {
        label, size: 14,
        color: this.tab === id ? '#2f7fd6' : '#c9d3dd',
        textColor: this.tab === id ? '#fff' : '#3b4a5a',
        onTap: () => { this.tab = id; if (id === 'shop') HG.player.tutMark('shop'); },
      });
    });

    const cTop = ty + 56;
    if (this.tab === 'sell') this._sellTab(ctx, g, lay, cTop);
    else if (this.tab === 'shop') this._shopTab(ctx, g, lay, cTop);
    else if (this.tab === 'weapon') this._weaponTab(ctx, g, lay, cTop);
    else this._mapTab(ctx, g, lay, cTop);

    // 낚시하러 가기
    HG.ui.button(ctx, 'go-fish', 24, lay.goY, L.W - 48, 58, {
      label: '🎣 낚시하러 가기', size: 20, color: '#22a86b',
      onTap: () => g.leaveHarbor(),
    });

    // 날아가는 코인
    const target = HG.hud.coinPillCenter();
    for (const c of this.coinFly) {
      const k = U.clamp((c.t - c.delay) / 0.6, 0, 1);
      if (k <= 0) continue;
      const e = k * k;
      const x = U.lerp(c.x, target.x, e);
      const y = U.lerp(c.y, target.y, e) - Math.sin(k * Math.PI) * 60;
      this._coin(ctx, x, y, 9);
    }
  },

  _coin(ctx, x, y, r) {
    const U = HG.U;
    ctx.fillStyle = '#f5b819';
    ctx.strokeStyle = '#8a5a00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, U.TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe680';
    ctx.beginPath();
    ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.4, 0, U.TAU);
    ctx.fill();
  },

  _background(ctx, g, lay) {
    const L = HG.scene.L;
    const sky = ctx.createLinearGradient(0, 0, 0, lay.counterY);
    sky.addColorStop(0, '#ffb877');
    sky.addColorStop(1, '#ffe2b8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, L.W, L.H);
    // 물 (뒤쪽)
    const wy = lay.aTop + 40;
    const water = ctx.createLinearGradient(0, wy, 0, L.H);
    water.addColorStop(0, '#5e9fbf');
    water.addColorStop(1, '#2d6b90');
    ctx.fillStyle = water;
    ctx.fillRect(0, wy, L.W, L.H - wy);
    // 부두 바닥
    ctx.fillStyle = '#a7a39a';
    ctx.fillRect(0, lay.counterY - 10, L.W, L.H - lay.counterY + 10);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 2;
    for (let x = -20; x < L.W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, lay.counterY - 10);
      ctx.lineTo(x + 30, L.H);
      ctx.stroke();
    }
    // 정박한 작은 배
    const bx = L.W - 70, by = wy + 30 + Math.sin(g.t * 1.5) * 2;
    ctx.fillStyle = '#f4f4f4';
    ctx.beginPath();
    ctx.moveTo(bx - 50, by);
    ctx.lineTo(bx + 50, by);
    ctx.lineTo(bx + 36, by + 18);
    ctx.lineTo(bx - 40, by + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d94c3a';
    ctx.fillRect(bx - 46, by + 2, 92, 4);
    ctx.fillStyle = '#e9eef2';
    ctx.fillRect(bx - 18, by - 16, 26, 16);
  },

  _stall(ctx, g, lay) {
    const L = HG.scene.L, U = HG.U;
    const sx = 26, sw = L.W - 52, aTop = lay.aTop;

    // 기둥
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(sx + 8, aTop + 20, 8, lay.counterY - aTop - 20);
    ctx.fillRect(sx + sw - 16, aTop + 20, 8, lay.counterY - aTop - 20);

    // 상인
    const mx = sx + 82, my = aTop + 80 + Math.sin(g.t * 2) * 1.5;
    ctx.fillStyle = '#3d7fc4'; // 앞치마 셔츠
    U.roundRect(ctx, mx - 30, my + 16, 60, 50, 14);
    ctx.fill();
    ctx.fillStyle = '#f0c9a0';
    ctx.beginPath();
    ctx.arc(mx, my, 24, 0, U.TAU);
    ctx.fill();
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // 머리띠
    ctx.fillStyle = '#e8473c';
    ctx.fillRect(mx - 24, my - 16, 48, 7);
    // 눈/입 (웃는 얼굴)
    ctx.strokeStyle = '#2a1a10';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(mx - 8, my + 1, 4, Math.PI * 1.1, Math.PI * 1.9);
    ctx.moveTo(mx + 12, my + 1);
    ctx.arc(mx + 8, my + 1, 4, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mx, my + 8, 7, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,110,120,0.4)';
    ctx.beginPath();
    ctx.arc(mx - 15, my + 9, 4, 0, U.TAU);
    ctx.arc(mx + 15, my + 9, 4, 0, U.TAU);
    ctx.fill();

    // 차양 (줄무늬)
    const ah = 34;
    ctx.save();
    U.roundRect(ctx, sx, aTop, sw, ah, 8);
    ctx.clip();
    for (let i = 0, x = sx; x < sx + sw; x += 26, i++) {
      ctx.fillStyle = i % 2 ? '#fff' : '#e8473c';
      ctx.fillRect(x, aTop, 26, ah);
    }
    ctx.restore();
    // 차양 물결 끝
    for (let i = 0, x = sx; x < sx + sw - 1; x += 26, i++) {
      ctx.fillStyle = i % 2 ? '#fff' : '#e8473c';
      ctx.beginPath();
      ctx.arc(x + 13, aTop + ah, 13, 0, Math.PI);
      ctx.fill();
    }
    ctx.strokeStyle = '#1d2a3a';
    ctx.lineWidth = 2.5;
    U.roundRect(ctx, sx, aTop, sw, ah, 8);
    ctx.stroke();

    // 간판
    U.roundRect(ctx, L.W / 2 - 70, aTop - 30, 140, 34, 10);
    ctx.fillStyle = '#2f4a68';
    ctx.fill();
    ctx.stroke();
    ctx.font = U.font(18, 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('한강 수산', L.W / 2, aTop - 12);

    // 진열대 (얼음 + 물고기 장식)
    const cy = lay.counterY;
    ctx.fillStyle = '#8a5c33';
    U.roundRect(ctx, sx, cy - 34, sw, 40, 8);
    ctx.fill();
    ctx.strokeStyle = '#1d2a3a';
    ctx.stroke();
    ctx.fillStyle = '#dff3ff';
    U.roundRect(ctx, sx + 10, cy - 44, sw - 20, 16, 6);
    ctx.fill();
    const deco = ['bungeo', 'ingeo', 'bungeo'];
    deco.forEach((id, i) => {
      HG.fish.draw(ctx, CONFIG.fish[id], sx + sw - 150 + i * 50, cy - 46, { len: 46, rot: 0.1 * (i - 1), face: 'sad' });
    });

    // 말풍선
    if (this.line) {
      const k = U.clamp(this.lineT / 0.2, 0, 1);
      const bx = mx + 40, by = aTop + 50;
      ctx.font = U.font(15, 800);
      const w = Math.min(L.W - bx - 16, ctx.measureText(this.line).width + 26);
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(U.easeOutBack(k), U.easeOutBack(k));
      U.roundRect(ctx, 0, -18, w, 36, 14);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#1d2a3a';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(2, 4);
      ctx.lineTo(-12, 14);
      ctx.lineTo(4, 12);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1d2a3a';
      ctx.textAlign = 'left';
      ctx.fillText(this.line, 13, 1, w - 22);
      ctx.restore();
    }
  },

  _sellTab(ctx, g, lay, top) {
    const U = HG.U, L = HG.scene.L;
    const P = HG.player;
    const basket = P.d.basket;
    const px = lay.px + 12, pw = lay.pw - 24;
    const sellY = lay.pBottom - 70;

    // 종별로 묶기
    const groups = {};
    for (const f of basket) {
      const gr = groups[f.id] || (groups[f.id] = { id: f.id, n: 0, kg: 0, coins: 0, trick: 0 });
      gr.n++;
      if ((f.mult || 1) > 1) gr.trick++;
      gr.kg += f.kg;
      gr.coins += P.price(f);
    }
    const list = Object.values(groups).sort((a, b) => b.coins - a.coins);

    ctx.textBaseline = 'middle';
    if (!list.length) {
      ctx.textAlign = 'center';
      ctx.font = U.font(17, 800);
      ctx.fillStyle = '#7b8794';
      ctx.fillText('아이스박스가 비었어요', L.W / 2, (top + sellY) / 2 - 12);
      ctx.font = U.font(14, 700);
      ctx.fillText('낚시하러 가서 물고기를 잡아오세요!', L.W / 2, (top + sellY) / 2 + 14);
    }
    const rowH = Math.min(58, (sellY - top - 8) / Math.max(1, list.length));
    list.forEach((gr, i) => {
      const y = top + i * rowH;
      const sp = CONFIG.fish[gr.id];
      U.roundRect(ctx, px, y, pw, rowH - 6, 12);
      ctx.fillStyle = i % 2 ? '#fdf0d8' : '#fbe7c4';
      ctx.fill();
      HG.fish.draw(ctx, sp, px + 34, y + (rowH - 6) / 2, { len: Math.min(52, rowH), face: 'sad' });
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1d2a3a';
      ctx.font = U.font(16, 900);
      ctx.fillText(`${sp.name} ×${gr.n}`, px + 70, y + (rowH - 6) / 2 - 8);
      ctx.font = U.font(12, 700);
      ctx.fillStyle = '#6b7280';
      ctx.fillText(`${gr.kg.toFixed(2)}kg · ${sp.grade}${gr.trick ? ` · ✨트릭샷 ${gr.trick}` : ''}`, px + 70, y + (rowH - 6) / 2 + 11);
      ctx.textAlign = 'right';
      ctx.font = U.font(17, 900);
      ctx.fillStyle = '#b45309';
      ctx.fillText(`🪙 ${gr.coins.toLocaleString()}`, px + pw - 12, y + (rowH - 6) / 2);
    });

    const total = P.basketTotal();
    if (!total || !CONFIG.ads.enabled) {
      HG.ui.button(ctx, 'sell-all', px, sellY, pw, 58, {
        label: total ? `전부 팔기  🪙 +${total.toLocaleString()}` : '팔 물고기 없음',
        size: 19, color: '#ff7a2f', disabled: !total,
        onTap: () => this.sell(),
      });
    } else {
      // 그냥 팔기 | 광고 보고 2배
      const bw = (pw - 8) / 2;
      const mul = CONFIG.ads.sellMul;
      HG.ui.button(ctx, 'sell-all', px, sellY, bw, 58, {
        label: '전부 팔기', sub: `🪙 +${total.toLocaleString()}`, size: 18, color: '#ff7a2f',
        onTap: () => this.sell(),
      });
      const free = HG.ads.noAds() && CONFIG.ads.removeAdsSkipsRewarded;
      HG.ui.button(ctx, 'sell-ad', px + bw + 8, sellY, bw, 58, {
        label: free ? `${mul}배로 팔기` : `📺 ${mul}배로 팔기`, sub: `🪙 +${Math.round(total * mul).toLocaleString()}`,
        size: 18, color: '#8b5cf6',
        onTap: () => this.sellDouble(),
      });
    }
  },

  buyWeapon(id) {
    if (HG.player.buyWeapon(id)) {
      this.say('weapon');
      this.flash = { key: id, t: 0 };
      HG.haptics.notify('SUCCESS');
      HG.sfx.play('buy');
    } else {
      this.say('poor');
      HG.sfx.play('deny');
    }
  },

  _weaponTab(ctx, g, lay, top) {
    const U = HG.U;
    const P = HG.player;
    const px = lay.px + 12, pw = lay.pw - 24;
    const ids = Object.keys(CONFIG.weapons);
    const gap = 6;
    const ch = Math.min(80, (lay.pBottom - 12 - top - gap * (ids.length - 1)) / ids.length);

    ids.forEach((id, i) => {
      const w = CONFIG.weapons[id];
      const owned = P.d.weapons.owned.includes(id);
      const equipped = P.d.weapons.equipped === id;
      const locked = P.weaponLocked(id);
      const y = top + i * (ch + gap);
      const flash = this.flash && this.flash.key === id ? 1 - this.flash.t / 0.8 : 0;

      U.roundRect(ctx, px, y, pw, ch, 12);
      ctx.fillStyle = equipped ? '#dbeafe' : '#fdf0d8';
      ctx.fill();
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,225,77,${flash * 0.8})`;
        ctx.fill();
      }
      ctx.lineWidth = equipped ? 2.5 : 2;
      ctx.strokeStyle = equipped ? '#2f7fd6' : 'rgba(29,42,58,0.25)';
      ctx.stroke();

      const cy = y + ch / 2;
      ctx.globalAlpha = locked ? 0.45 : 1;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = U.font(Math.min(26, ch * 0.4), 400);
      ctx.fillText(w.icon, px + 24, cy);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1d2a3a';
      ctx.font = U.font(15, 900);
      ctx.fillText(w.name, px + 46, cy - ch * 0.24);
      ctx.font = U.font(11, 700);
      ctx.fillStyle = '#4b5563';
      ctx.fillText(`위력 ${w.damage}m · 장전 ${w.cooldown}초 · 범위 ${w.radius} · 트릭 +${w.trick}`, px + 46, cy + 1, pw - 46 - 100);
      ctx.fillStyle = '#7b8794';
      ctx.fillText(locked ? `🔒 ${w.lockText}` : w.desc, px + 46, cy + ch * 0.26, pw - 46 - 100);
      ctx.globalAlpha = 1;

      const bw = 88, bh = Math.min(44, ch - 18);
      const bx = px + pw - bw - 8, by = cy - bh / 2;
      if (equipped) {
        HG.ui.button(ctx, 'w-' + id, bx, by, bw, bh, { label: '장착 중', size: 14, color: '#2f7fd6', onTap: () => {} });
      } else if (owned) {
        HG.ui.button(ctx, 'w-' + id, bx, by, bw, bh, {
          label: '장착', size: 15, color: '#22a86b',
          onTap: () => { P.equipWeapon(id); this.say('equip'); },
        });
      } else if (locked) {
        HG.ui.button(ctx, 'w-' + id, bx, by, bw, bh, { label: '🔒', size: 16, disabled: true });
      } else {
        HG.ui.button(ctx, 'w-' + id, bx, by, bw, bh, {
          label: '구매', sub: `🪙 ${w.price.toLocaleString()}`, size: 15,
          color: P.d.coins >= w.price ? '#ff7a2f' : '#9aa3ad',
          onTap: () => this.buyWeapon(id),
        });
      }
    });
  },

  // 지역 이동
  _mapTab(ctx, g, lay, top) {
    const U = HG.U, P = HG.player;
    const px = lay.px + 12, pw = lay.pw - 24;
    const regs = CONFIG.regions;
    const gap = 8;
    const ch = Math.min(100, (lay.pBottom - 12 - top - gap * (regs.length - 1)) / regs.length);
    regs.forEach((r, i) => {
      const y = top + i * (ch + gap);
      const open = P.d.regions.includes(r.id);
      const here = P.d.region === r.id;
      const th = HG.scene.THEMES[r.theme];
      // 지역 색 띠
      U.roundRect(ctx, px, y, pw, ch, 12);
      const bg = ctx.createLinearGradient(px, 0, px + pw, 0);
      bg.addColorStop(0, open ? th.sky[1] : '#c9ccd1');
      bg.addColorStop(0.35, open ? '#fdf6e8' : '#e5e7eb');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = here ? 3 : 2;
      ctx.strokeStyle = here ? '#22a86b' : 'rgba(29,42,58,0.25)';
      ctx.stroke();

      const cy = y + ch / 2;
      ctx.globalAlpha = open ? 1 : 0.55;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1d2a3a';
      ctx.font = U.font(16, 900);
      ctx.fillText((open ? '' : '🔒 ') + r.name, px + 14, cy - ch * 0.26);
      ctx.font = U.font(11, 700);
      ctx.fillStyle = '#4b5563';
      ctx.fillText(r.desc, px + 14, cy, pw - 14 - 100);
      const found = r.fish.filter((id) => P.d.stats.count[id]).length;
      const boss = CONFIG.bosses[r.boss];
      const bossTxt = P.bossBeaten(r.id) ? `👑 ${boss.name} 격파!` : `👑 ${Math.min(P.regionCount(r.id), r.bossUnlock)}/${r.bossUnlock}`;
      ctx.fillStyle = '#7b8794';
      ctx.fillText(open ? `🐟 ${found}/${r.fish.length}종  ·  ${bossTxt}` : '이전 지역 보스를 쓰러뜨리면 열려요', px + 14, cy + ch * 0.26, pw - 14 - 100);
      ctx.globalAlpha = 1;

      const bw = 84, bh = Math.min(42, ch - 20);
      const bx = px + pw - bw - 8, by = cy - bh / 2;
      if (here) {
        HG.ui.button(ctx, 'rg-' + r.id, bx, by, bw, bh, { label: '여기!', size: 14, color: '#22a86b', onTap: () => {} });
      } else if (open) {
        HG.ui.button(ctx, 'rg-' + r.id, bx, by, bw, bh, {
          label: '이동', size: 15, color: '#2f7fd6',
          onTap: () => { g.travel(r.id); this.say('travel'); },
        });
      } else {
        HG.ui.button(ctx, 'rg-' + r.id, bx, by, bw, bh, { label: '🔒', size: 16, disabled: true });
      }
    });
  },

  _shopTab(ctx, g, lay, top) {
    const U = HG.U;
    const P = HG.player;
    const px = lay.px + 12, pw = lay.pw - 24;
    const keys = Object.keys(CONFIG.upgrades);
    const gap = 8;
    const ch = Math.min(104, (lay.pBottom - 12 - top - gap * (keys.length - 1)) / keys.length);

    keys.forEach((key, i) => {
      const up = CONFIG.upgrades[key];
      const lv = P.d.upgrades[key];
      const max = up.values.length - 1;
      const cost = P.nextCost(key);
      const y = top + i * (ch + gap);
      const flash = this.flash && this.flash.key === key ? 1 - this.flash.t / 0.8 : 0;

      U.roundRect(ctx, px, y, pw, ch, 14);
      ctx.fillStyle = '#fdf0d8';
      ctx.fill();
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,225,77,${flash * 0.8})`;
        ctx.fill();
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(29,42,58,0.25)';
      ctx.stroke();

      const cy = y + ch / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = U.font(28, 400);
      ctx.fillText(up.icon, px + 28, cy - 4);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#1d2a3a';
      ctx.font = U.font(15, 900);
      ctx.fillText(up.name, px + 54, cy - ch * 0.26);
      // 레벨 칸
      for (let k = 0; k < max; k++) {
        ctx.fillStyle = k < lv ? '#2f7fd6' : 'rgba(29,42,58,0.15)';
        U.roundRect(ctx, px + 54 + k * 12, cy - 5, 9, 9, 3);
        ctx.fill();
      }
      ctx.font = U.font(12, 700);
      ctx.fillStyle = '#4b5563';
      const now = up.fmt(up.values[lv]);
      const next = lv < max ? ` → ${up.fmt(up.values[lv + 1])}` : ' (최대)';
      ctx.fillText(now + next, px + 54 + max * 12 + 6, cy, pw - 54 - max * 12 - 6 - 104);
      ctx.font = U.font(11, 600);
      ctx.fillStyle = '#7b8794';
      ctx.fillText(up.desc, px + 54, cy + ch * 0.27, pw - 54 - 102);

      const bw = 92, bh = Math.min(48, ch - 22);
      if (cost == null) {
        HG.ui.button(ctx, 'up-' + key, px + pw - bw - 10, cy - bh / 2, bw, bh, {
          label: 'MAX', size: 16, color: '#a855f7', disabled: false, onTap: () => {},
        });
      } else {
        const can = P.d.coins >= cost;
        HG.ui.button(ctx, 'up-' + key, px + pw - bw - 10, cy - bh / 2, bw, bh, {
          label: '강화', sub: `🪙 ${cost.toLocaleString()}`, size: 16,
          color: can ? '#ff7a2f' : '#9aa3ad', onTap: () => this.buy(key),
        });
      }
    });
  },
};
