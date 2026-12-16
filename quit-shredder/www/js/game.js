/* =========================================================================
 * 게임 본체: 화면 배치, 물건 등장·선반·투입·파쇄, 입력, 그리기
 * 좌표계: 화면 폭을 항상 390 단위로 두고(세로 길이는 기기에 따라 늘어남) 그림
 * ========================================================================= */
var Game = (function () {
  var W = 390, H = 844, s = 1, dpr = 1, k = 1;
  var app, canvas, ctx;
  var L = {};
  var shelf = [], hopper = [], flying = [], belt = [];
  var feedAcc = 0, beltPhase = 0, gearRot = 0;
  var earnEma = 0, finishEma = 0;
  var combo = 0, comboT = 99, comboShow = 0, comboBest = 0;
  var bossCd = 3, bossWarn = 0;
  var spawnT = 0.4, time = 0, bladePhase = 0, jolt = 0;
  var drag = null;
  var bg = null;
  var R = Math.random;
  var listeners = {};

  function on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); }
  function emit(ev, a, b) { (listeners[ev] || []).forEach(function (fn) { fn(a, b); }); }

  // ================================================================ 수치 (economy)
  function S() { return State.data; }
  function dps() { return Econ.dps(S()); }
  function coinMult() { return Econ.coinMult(S()); }
  function mouthW() { return Econ.mouthWidth(S()); }
  function bossDef() { return CONFIG.items.filter(function (d) { return d.boss; })[0]; }

  function pickDef() {
    var rows = Econ.spawnTable(S()), r = R();
    for (var i = 0; i < rows.length; i++) { r -= rows[i].p; if (r <= 0) return rows[i].def; }
    return rows[rows.length - 1].def;
  }

  // ================================================================ 배치
  function init() {
    app = document.getElementById('app');
    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
  }

  function resize() {
    var r = app.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    s = r.width / W; H = r.height / s; k = dpr * s;
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    canvas.style.width = r.width + 'px';
    canvas.style.height = r.height + 'px';
    var hud = document.getElementById('hud').getBoundingClientRect();
    var bar = document.getElementById('bottombar').getBoundingClientRect();
    L.top = (hud.bottom - r.top) / s + 2;
    hudCoinCache = null;
    L.bottom = (bar.top - r.top) / s - 4;
    var ph = L.bottom - L.top;
    L.ph = ph;
    L.cx = 195;
    L.shelfY = L.top + ph * 0.36;
    L.mouthY = L.top + ph * 0.565;
    L.bodyW = 244;
    L.bodyH = Math.max(92, ph * 0.19);
    L.bodyBottom = L.mouthY + L.bodyH;
    L.bin = { x0: L.cx - L.bodyW / 2 + 12, x1: L.cx + L.bodyW / 2 - 12, top: L.bodyBottom, floor: L.bottom - 2 };
    L.beltY = L.mouthY - 14;
    L.beltX0 = -4; L.beltX1 = L.cx - L.bodyW / 2 - 14;
    L.feederTop = Math.max(L.shelfY + 22, L.beltY - 74);
    FX.setBin(L.bin, k);
    Items.clearCache();
    bg = null;
  }

  // ================================================================ 선반
  function slotX(i, n) {
    var w = 352 / n;
    return 19 + w * (i + 0.5);
  }
  function shelfScale(def, n) {
    var w = 352 / n;
    var maxH = L.shelfY - L.top - 14;
    return Math.min(1, (w - 8) / def.w, maxH / def.h);
  }

  function spawn(forceDef) {
    var def = forceDef || pickDef();
    var it = {
      def: def, x: 0, y: L.top - def.h, vy: 0, rot: (R() - 0.5) * 0.5, sc: 1,
      st: 'fall', hp: def.hp, max: def.hp, wob: 0, landed: false, emitAcc: 0, src: 'manual',
    };
    shelf.push(it);
    var n = shelf.length;
    it.x = slotX(n - 1, n);
    it.sc = shelfScale(def, n);
    return it;
  }

  // ================================================================ 본사 빌딩
  function bossPresent() {
    var all = shelf.concat(hopper, flying);
    for (var i = 0; i < all.length; i++) if (all[i].def.boss) return true;
    return false;
  }
  function bossUpdate(dt) {
    var b = bossDef();
    if (!b || Econ.unlockedTier(S()) < b.tier || bossPresent()) return;
    bossCd -= dt;
    if (bossCd > 0) return;
    // 선반이 꽉 차 있으면 하나 치우고 자리 만들기
    if (shelf.length >= CONFIG.spawn.shelfMax) {
      var gone = shelf.shift();
      FX.emit('paper', gone.x, gone.y, Items.colors(gone.def), 10, 'mouth');
    }
    var it = spawn(b);
    it.vy = 200;
    it.boss = true;
    FX.pop(Theme.name(b) + ' 도착!', L.cx, L.shelfY - 120, { size: 22, color: '#ff8787', max: 2 });
    Sfx.fanfare();
    emit('bossArrive', it);
  }

  // ================================================================ 투입
  function hopperCount() { return hopper.length + flying.length; }

  // ================================================================ 자동 투입기
  function feederUpdate(dt) {
    var rate = Econ.feederRate(S());
    beltPhase += dt * (belt.length ? 1 : 0.25);
    gearRot += dt * (rate > 0 ? 3 : 0);
    if (rate <= 0) return;
    var vis = CONFIG.upgrades.feeder.visualPerSec;
    var bundle = Math.max(1, Math.ceil(rate / vis));
    feedAcc = Math.min(feedAcc + rate * dt, bundle * 3);
    var bx = L.beltX1;
    if (feedAcc >= bundle && belt.length < 3) {
      feedAcc -= bundle;
      var def = pickDef();
      belt.push({ def: def, x: L.beltX0 - 30, y: 0, sc: Math.min(0.5, 40 / def.w, 44 / def.h), rot: 0, st: 'belt', hp: def.hp * bundle, max: def.hp * bundle, bundle: bundle, emitAcc: 0, src: 'auto', wob: 0 });
    }
    // 벨트 위 이동 (앞 물건에 막히면 멈춤)
    for (var i = 0; i < belt.length; i++) {
      var it = belt[i];
      var stopX = i === 0 ? bx : belt[i - 1].x - 34;
      it.x = Math.min(stopX, it.x + 110 * dt);
      it.y = L.beltY - it.def.h * it.sc / 2;
    }
    // 끝에 닿았고 입구에 자리가 있으면 퐁
    var head = belt[0];
    if (head && head.x >= bx - 0.5 && hopperCount() < CONFIG.hopper.autoMax) {
      belt.shift();
      head.st = 'fly'; head.t = 0; head.dur = 0.34;
      head.x0 = head.x; head.y0 = head.y; head.r0 = 0; head.sc0 = head.sc;
      flying.push(head);
    }
  }

  function tryInsert(it, how) {
    if (hopperCount() >= CONFIG.hopper.manualMax) {
      toast('파쇄기가 꽉 찼어요! 탭해서 꾹 밀어넣기');
      Sfx.error(); Haptics.impact('light');
      it.st = 'shelf'; it.wob = 1;
      return false;
    }
    var idx = shelf.indexOf(it);
    if (idx >= 0) shelf.splice(idx, 1);
    it.st = 'fly'; it.t = 0; it.dur = how === 'drag' ? 0.16 : 0.3;
    it.x0 = it.x; it.y0 = it.y; it.r0 = it.rot; it.sc0 = it.sc;
    flying.push(it);
    Sfx.click();
    return true;
  }

  function landInHopper(it) {
    var fi = flying.indexOf(it);
    if (fi >= 0) flying.splice(fi, 1);
    it.st = 'queue'; it.rot = 0;
    it.sc = Math.min(1, (mouthW() + 14) / it.def.w);
    hopper.push(it);
    Sfx.insert(it.def.tier);
    Haptics.impact('light');
    if (it.src === 'manual') bumpCombo();
    emit('insert', it);
  }

  // ================================================================ 콤보
  function bumpCombo() {
    if (comboT <= Econ.comboWindow(S())) combo++; else combo = 1;
    comboT = 0; comboShow = 1;
    if (combo > comboBest) comboBest = combo;
    if (combo >= 2 && combo % 5 === 0) {
      FX.pop(combo + ' 콤보!', 330, L.mouthY - 92, { size: 16, color: '#ffd43b' });
    }
  }
  function comboUpdate(dt) {
    comboT += dt;
    if (combo > 0 && comboT > Econ.comboWindow(S())) {
      if (combo >= 5) FX.pop('콤보 끊김', 330, L.mouthY - 70, { size: 12, color: '#adb5bd' });
      combo = 0;
    }
    comboShow = Math.max(0, comboShow - dt * 4);
  }
  function comboMult() { return combo > 0 ? Econ.comboMult(S(), combo) : 1; }

  // 대기열에서 i번째 물건의 중심 위치
  function hopperPos(i) {
    var y = L.mouthY;
    for (var j = 0; j <= i; j++) {
      var it = hopper[j];
      var h = it.def.h * it.sc;
      if (j === 0) {
        var p = 1 - Math.max(0, it.hp) / it.max;
        var top = L.mouthY - h * (1 - p);
        if (j === i) return { x: L.cx, y: top + h / 2 };
        y = top;
      } else {
        var hh = h * 0.62;
        if (j === i) return { x: L.cx + (j % 2 ? 6 : -6), y: y - hh / 2 };
        y -= hh;
      }
    }
    return { x: L.cx, y: y };
  }

  // ================================================================ 파쇄
  function shredUpdate(dt) {
    var cur = hopper[0];
    var mat = cur ? cur.def.material : null;
    var mcfg = mat ? CONFIG.materials[mat] : null;
    // 소리: load = 남은 내구도 비율(모터가 버거워함), intensity = 빨리 갈릴수록 알갱이 촘촘
    var secs = cur ? cur.max / Math.max(1e-9, dps()) : 1;
    Sfx.shredTick(!!cur, mat, Math.max(0.6, Math.min(1.6, 1.6 - secs * 0.25)), cur ? Math.max(0, cur.hp) / cur.max : 0, Econ.boostActive(S()));
    if (!cur) return;
    bladePhase += dt * (9 - mcfg.hardness * 4);
    damage(cur, dps() * dt);
    Haptics.grind(dt, mcfg.hardness);
    if (mcfg.hardness > 0.3) FX.shake(mcfg.hardness * dt * (cur.def.boss ? 2.2 : 0.9));
    if (cur.def.boss && R() < dt * 14) FX.emit('metal', L.cx + (R() - 0.5) * mouthW(), L.mouthY - 4, ['#fff3bf'], 3, 'mouth');
  }

  function damage(cur, amt) {
    var before = cur.hp;
    cur.hp -= amt;
    var used = Math.min(before, amt);
    var mcfg = CONFIG.materials[cur.def.material];
    var size = Math.max(0.6, Math.min(5, (cur.def.w * cur.def.h) / (56 * 66)));
    cur.emitAcc += mcfg.particles * size * particleScale() * used / cur.max;
    var n = Math.floor(cur.emitAcc);
    if (n > 0) {
      cur.emitAcc -= n;
      var cols = Items.colors(cur.def);
      var nm = Math.round(n * 0.18);
      FX.emit(cur.def.material, L.cx, L.bodyBottom - 2, cols, n - nm, 'out');
      if (nm) FX.emit(cur.def.material, L.cx, L.mouthY - 6, cols, nm, 'mouth');
    }
    if (cur.hp <= 0) finish(cur);
  }

  // 초당 여러 개가 갈릴 때는 파티클을 줄여서 화면·성능 유지
  function particleScale() { return Math.max(0.25, Math.min(1, 2.5 / Math.max(0.01, finishRate()))); }
  function finishRate() { return finishEma / 4; }
  function incomeRate() { return earnEma / 4; }

  function finish(it) {
    hopper.shift();
    var d = it.def;
    var cm = comboMult();
    var reward = d.value * (it.bundle || 1) * coinMult() * cm;
    earnEma += reward;
    finishEma += 1;
    var st = S();
    st.coins += reward; st.totalEarned += reward; st.shredded++;
    var big = d.tier >= 3;
    if (d.boss) {
      FX.pop('+' + Fmt.num(reward), L.cx, L.mouthY - 90, { size: 48, big: true, color: '#ffd43b', max: 3, vy: -40 });
      FX.pop(Theme.name(d) + ' 파쇄 완료', L.cx, L.mouthY - 140, { size: 20, color: '#ff8787', max: 3, vy: -30 });
      FX.shake(1);
      bossCd = CONFIG.boss.respawnSec;
      st.bossKills = (st.bossKills || 0) + 1;
    } else {
      FX.pop('+' + Fmt.num(reward), L.cx + (R() - 0.5) * 50, L.mouthY - 36, {
        size: 18 + d.tier * 5, big: big, color: d.tier >= 3 ? '#ffd43b' : '#fff3bf', max: 1 + d.tier * 0.15,
      });
    }
    FX.emit(d.material, L.cx, L.mouthY - 4, Items.colors(d), Math.round((6 + d.tier * 4) * particleScale()), 'mouth');
    // 큰 물건: 충격파 링 + 코인이 위 코인 숫자로 날아감
    if (d.tier >= 3 || d.boss) FX.ring(L.cx, L.mouthY, d.boss ? 260 : 70 + d.tier * 22, d.boss ? '#ffd43b' : '#fff3bf');
    if (d.tier >= 2 && particleScale() > 0.5) { var hc = hudCoin(); FX.coins(L.cx, L.mouthY - 20, hc.x, hc.y, d.boss ? 24 : 2 + d.tier * 2); }
    Sfx.finish(d.material, d.tier, Math.min(combo, 14));
    if (d.boss) { Sfx.fanfare(); Haptics.success(); }
    Haptics.impact(d.tier >= 3 ? 'heavy' : 'light');
    if (d.tier >= 3) FX.shake(0.25 + d.tier * 0.1);
    emit('finish', it, reward);
  }

  function pushShred() {
    var cur = hopper[0];
    if (!cur) return;
    jolt = 1;
    Sfx.push();
    Haptics.impact('medium');
    FX.shake(0.12);
    if (combo > 0) comboT = Math.min(comboT, 0.0); // 밀어넣기도 콤보 유지
    damage(cur, dps() * CONFIG.push.seconds + 0.0001);
  }

  // ================================================================ 업데이트
  function update(dt) {
    time += dt;
    jolt = Math.max(0, jolt - dt * 8);

    // 등장
    spawnT -= dt;
    if (spawnT <= 0) {
      if (shelf.length < CONFIG.spawn.shelfMax) spawn();
      spawnT = CONFIG.spawn.interval * (0.85 + R() * 0.3);
    }

    // 선반
    var n = shelf.length;
    for (var i = 0; i < n; i++) {
      var it = shelf[i];
      var tsc = shelfScale(it.def, n);
      it.sc += (tsc - it.sc) * Math.min(1, dt * 10);
      if (it.st === 'drag') continue;
      var tx = slotX(i, n);
      it.x += (tx - it.x) * Math.min(1, dt * 9);
      var ground = L.shelfY - it.def.h * it.sc / 2;
      if (it.st === 'fall') {
        it.vy += 1700 * dt; it.y += it.vy * dt;
        if (it.y >= ground) {
          it.y = ground;
          if (!it.landed) { it.landed = true; Sfx.land(it.def.tier); it.wob = 1; }
          if (it.vy > 260) it.vy *= -0.26; else { it.vy = 0; it.st = 'shelf'; }
        }
      } else {
        it.y += (ground - it.y) * Math.min(1, dt * 12);
      }
      it.rot *= Math.max(0, 1 - dt * 6);
      it.wob = Math.max(0, it.wob - dt * 3.5);
    }

    // 날아가는 중
    for (var f = flying.length - 1; f >= 0; f--) {
      var fl = flying[f];
      fl.t += dt / fl.dur;
      var tgtSc = Math.min(1, (mouthW() + 14) / fl.def.w);
      // 대기열 맨 위 위치로
      var top = hopper.length ? hopperPos(hopper.length - 1) : null;
      var ty = top ? top.y - fl.def.h * tgtSc * 0.6 : L.mouthY - fl.def.h * tgtSc / 2;
      var t = Math.min(1, fl.t), e = t * t * (3 - 2 * t);
      fl.x = fl.x0 + (L.cx - fl.x0) * e;
      fl.y = fl.y0 + (ty - fl.y0) * e - Math.sin(t * Math.PI) * 60;
      fl.sc = fl.sc0 + (tgtSc - fl.sc0) * e;
      fl.rot = fl.r0 * (1 - e) + Math.sin(t * Math.PI) * 0.5;
      if (fl.t >= 1) landInHopper(fl);
    }

    bossUpdate(dt);
    comboUpdate(dt);
    feederUpdate(dt);
    shredUpdate(dt);
    FX.update(dt);
    // 최근 4초 기준 초당 수익 (지수 이동 평균)
    var decay = Math.exp(-dt / 4);
    earnEma *= decay; finishEma *= decay;
  }

  // ================================================================ 입력
  function toDesign(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  }

  function hitShelf(p) {
    for (var i = shelf.length - 1; i >= 0; i--) {
      var it = shelf[i];
      var hw = it.def.w * it.sc / 2 + 10, hh = it.def.h * it.sc / 2 + 12;
      if (Math.abs(p.x - it.x) < hw && Math.abs(p.y - it.y) < hh) return it;
    }
    return null;
  }

  function overShredder(p) {
    return Math.abs(p.x - L.cx) < L.bodyW / 2 + 6 && p.y > L.mouthY - 70 && p.y < L.bodyBottom + 10;
  }

  function onDown(e) {
    Sfx.unlock();
    var p = toDesign(e);
    var it = hitShelf(p);
    if (it) {
      drag = { it: it, id: e.pointerId, sx: p.x, sy: p.y, ox: it.x - p.x, oy: it.y - p.y, t0: performance.now(), moved: false, lx: p.x, ly: p.y, lt: performance.now(), vx: 0, vy: 0 };
      try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
      return;
    }
    if (overShredder(p)) { pushShred(); emit('push'); }
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var p = toDesign(e);
    var now = performance.now();
    var dtm = Math.max(1, now - drag.lt) / 1000;
    drag.vx = drag.vx * 0.5 + (p.x - drag.lx) / dtm * 0.5;
    drag.vy = drag.vy * 0.5 + (p.y - drag.ly) / dtm * 0.5;
    drag.lx = p.x; drag.ly = p.y; drag.lt = now;
    if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) > 9) {
      drag.moved = true; drag.it.st = 'drag';
    }
    if (drag.moved) {
      drag.it.x = p.x + drag.ox; drag.it.y = p.y + drag.oy;
      drag.it.rot = Math.max(-0.4, Math.min(0.4, drag.vx * 0.0006));
    }
  }

  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag; drag = null;
    var it = d.it;
    if (shelf.indexOf(it) < 0) return;
    if (!d.moved) {
      if (it.st === 'fall' || it.st === 'shelf') tryInsert(it, 'tap');
      return;
    }
    var p = { x: it.x, y: it.y };
    // 파쇄기 위에 놓거나, 파쇄기 쪽으로 휙 던지면 투입
    var toward = (L.cx - it.x) * d.vx + (L.mouthY - it.y) * d.vy;
    var speed = Math.hypot(d.vx, d.vy);
    if (overShredder(p) || (Math.abs(p.x - L.cx) < 150 && p.y > L.shelfY - 40 && p.y < L.mouthY + 30) || (speed > 700 && toward > 0)) {
      tryInsert(it, 'drag');
    } else {
      it.st = 'shelf'; it.wob = 0.6;
    }
  }

  // ================================================================ 그리기
  function render() {
    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (!bg) bg = buildBg();
    ctx.drawImage(bg, 0, 0, W, H);
    drawClock();
    ctx.save();
    ctx.translate(FX.shakeX, FX.shakeY);

    // 선반 위 물건 (HUD 아래에서 떨어져 나오는 것처럼 위쪽은 잘라냄)
    ctx.save();
    ctx.beginPath(); ctx.rect(-20, L.top - 6, W + 40, H); ctx.clip();
    for (var i = 0; i < shelf.length; i++) if (shelf[i].st !== 'drag') drawItem(shelf[i]);
    ctx.restore();

    drawFeeder();

    // 파쇄통 + 쌓인 조각 + 파티클
    drawBinBack();
    FX.drawPile(ctx);
    FX.draw(ctx);
    FX.drawRings(ctx);
    drawBinFront();

    // 파쇄기
    var working = hopper.length > 0;
    var hard = working ? CONFIG.materials[hopper[0].def.material].hardness : 0;
    var jx = working ? Math.sin(time * 90) * (0.5 + hard * 1.4) : 0;
    var jy = jolt * 3;
    drawBody(jx, working);
    // 대기열 물건 (입구 아래로는 잘려 보이게)
    ctx.save();
    ctx.beginPath(); ctx.rect(-50, -200, W + 100, L.mouthY + 200); ctx.clip();
    for (var h = hopper.length - 1; h >= 0; h--) {
      var it = hopper[h];
      var pos = hopperPos(h);
      it.x += (pos.x - it.x) * 0.5; it.y = pos.y;
      var shakeIt = h === 0 ? (R() - 0.5) * (1.5 + hard * 3) : 0;
      ctx.save();
      ctx.translate(it.x + shakeIt + jx, it.y + jy);
      if (h > 0) ctx.scale(0.62, 0.62);
      Items.drawSprite(ctx, it.def, k, 0, 0, it.sc);
      if (it.bundle > 1) drawBadge(it.bundle, it.def.w * it.sc / 2 - 4, -it.def.h * it.sc / 2 + 4);
      ctx.restore();
    }
    ctx.restore();
    drawLid(jx, working);
    drawLcd(jx);
    drawCombo();

    // 날아가는 물건, 끌고 있는 물건
    for (var f = 0; f < flying.length; f++) drawItem(flying[f]);
    if (drag && drag.moved) drawItem(drag.it, true);

    FX.drawPops(ctx);
    FX.drawCoins(ctx);
    ctx.restore();
  }

  function drawItem(it, lifted) {
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot);
    var sq = it.wob ? Math.sin(it.wob * 12) * it.wob * 0.08 : 0;
    var sc = it.sc * (lifted ? 1.08 : 1);
    if (lifted) { ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 10; }
    ctx.scale(1 + sq, 1 - sq);
    Items.drawSprite(ctx, it.def, k, 0, 0, sc);
    if (it.bundle > 1) drawBadge(it.bundle, it.def.w * sc / 2 - 2, -it.def.h * sc / 2 + 2);
    ctx.restore();
  }

  function drawBadge(n, x, y) {
    var t = '×' + n;
    ctx.font = '900 10px ' + Items.FONT;
    var w = ctx.measureText(t).width + 8;
    ctx.fillStyle = '#e03131'; Items.rr(ctx, x - w / 2, y - 7, w, 14, 7); ctx.fill();
    Items.txt(ctx, t, x, y + 0.5, 10, '#fff', 900);
  }

  // ---------------------------------------------------------------- 자동 투입기
  function drawFeeder() {
    var lvF = Econ.feederLevel(S());
    var x0 = 4, x1 = L.beltX1 + 4, top = L.feederTop, bot = L.beltY - 6;
    if (lvF <= 0) {
      ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.5;
      Items.rr(ctx, x0, top, x1 - x0, L.beltY + 8 - top, 8); ctx.stroke(); ctx.setLineDash([]);
      Items.txt(ctx, '자동', (x0 + x1) / 2, (top + L.beltY) / 2 - 7, 10, 'rgba(255,255,255,.35)', 800);
      Items.txt(ctx, '투입기', (x0 + x1) / 2, (top + L.beltY) / 2 + 7, 10, 'rgba(255,255,255,.35)', 800);
      return;
    }
    // 본체
    var g = ctx.createLinearGradient(0, top, 0, bot);
    g.addColorStop(0, Theme.pal().feeder0); g.addColorStop(1, Theme.pal().feeder1);
    ctx.fillStyle = g; Items.rr(ctx, x0, top, x1 - x0, bot - top, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x0 + 4, top + 4, x1 - x0 - 8, 3);
    // 톱니
    var gx = x0 + 16, gy = top + (bot - top) / 2 + 2;
    ctx.save(); ctx.translate(gx, gy); ctx.rotate(gearRot);
    ctx.fillStyle = '#d0ebff';
    for (var i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.fillRect(-2, -9, 4, 5); }
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#1971c2'; ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, 6.3); ctx.fill();
    ctx.restore();
    Items.txt(ctx, 'Lv.' + lvF, x1 - 16, gy - 6, 9.5, '#fff', 900);
    Items.txt(ctx, '투입기', x1 - 16, gy + 7, 7.5, '#d0ebff', 800);
    // 벨트
    var by = L.beltY;
    ctx.fillStyle = '#212529'; Items.rr(ctx, L.beltX0, by, L.beltX1 - L.beltX0 + 6, 9, 4.5); ctx.fill();
    ctx.strokeStyle = '#495057'; ctx.lineWidth = 1.5;
    var off = (beltPhase * 110) % 10;
    ctx.save(); ctx.beginPath(); ctx.rect(L.beltX0, by, L.beltX1 - L.beltX0 + 6, 9); ctx.clip();
    for (var bx = L.beltX0 - 10 + off; bx < L.beltX1 + 6; bx += 10) { ctx.beginPath(); ctx.moveTo(bx, by + 1); ctx.lineTo(bx - 3, by + 8); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#adb5bd';
    ctx.beginPath(); ctx.arc(L.beltX1 + 1, by + 4.5, 3, 0, 6.3); ctx.fill();
    // 벨트 위 물건
    for (var j = belt.length - 1; j >= 0; j--) drawItem(belt[j]);
  }

  // ---------------------------------------------------------------- 배경 (캐시)
  function buildBg() {
    var c = document.createElement('canvas');
    c.width = Math.ceil(W * k); c.height = Math.ceil(H * k);
    var g = c.getContext('2d');
    g.scale(k, k);
    var th = Theme.pal();
    var wg = g.createLinearGradient(0, 0, 0, H);
    wg.addColorStop(0, th.wall0); wg.addColorStop(1, th.wall1);
    g.fillStyle = wg; g.fillRect(0, 0, W, H);
    // 벽지 줄무늬
    g.fillStyle = 'rgba(255,255,255,.025)';
    for (var x = 0; x < W; x += 26) g.fillRect(x, 0, 12, H);

    // 창문 (야경)
    var wx = 28, wy = L.top + 8, ww = 160, wh = Math.max(60, L.shelfY - L.top - 70);
    var sg = g.createLinearGradient(0, wy, 0, wy + wh);
    sg.addColorStop(0, th.sky0); sg.addColorStop(1, th.sky1);
    g.fillStyle = '#c9d2de'; Items.rr(g, wx - 5, wy - 5, ww + 10, wh + 10, 5); g.fill();
    g.fillStyle = sg; g.fillRect(wx, wy, ww, wh);
    // 빌딩 실루엣
    var bx = wx;
    var seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    while (bx < wx + ww) {
      var bw = 14 + rnd() * 22, bh = wh * (0.25 + rnd() * 0.6);
      g.fillStyle = '#0e1226'; g.fillRect(bx, wy + wh - bh, bw, bh);
      g.fillStyle = 'rgba(255,214,102,.75)';
      for (var yy = wy + wh - bh + 5; yy < wy + wh - 4; yy += 7) for (var xx = bx + 3; xx < bx + bw - 3; xx += 6) if (rnd() < 0.35) g.fillRect(xx, yy, 2.5, 3);
      bx += bw + 2;
    }
    g.fillStyle = '#fff9db'; g.beginPath(); g.arc(wx + ww - 24, wy + 16, 7, 0, 6.3); g.fill();
    // 블라인드
    g.fillStyle = 'rgba(220,228,240,.92)';
    var bl = wh * 0.32;
    for (var by = wy; by < wy + bl; by += 6) g.fillRect(wx, by, ww, 4);
    g.fillStyle = '#c9d2de'; g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);

    // 사훈 액자
    var px = 228, py = L.top + 26;
    g.fillStyle = '#e9e3d3'; Items.rr(g, px, py, 120, 56, 3); g.fill();
    g.strokeStyle = '#7c5c3b'; g.lineWidth = 4; Items.rr(g, px, py, 120, 56, 3); g.stroke();
    var tm = Theme.cur();
    Items.txt(g, tm.company + ' 사훈', px + 60, py + 14, 8.5, '#7c5c3b', 900);
    Items.txt(g, tm.motto[0], px + 60, py + 31, 10.5, '#3b2f2f', 800);
    Items.txt(g, tm.motto[1], px + 60, py + 45, 10.5, '#3b2f2f', 800);

    // 선반
    var sy = L.shelfY;
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(10, sy + 10, W - 20, 6);
    var pg = g.createLinearGradient(0, sy, 0, sy + 12);
    pg.addColorStop(0, '#c08a55'); pg.addColorStop(1, '#8a5a33');
    g.fillStyle = pg; Items.rr(g, 8, sy, W - 16, 12, 3); g.fill();
    g.fillStyle = '#6d4526';
    g.fillRect(40, sy + 12, 8, 12); g.fillRect(W - 48, sy + 12, 8, 12);
    g.fillStyle = '#fff4e6'; Items.rr(g, W / 2 - 34, sy + 14, 68, 14, 3); g.fill();
    Items.txt(g, '결재 대기함', W / 2, sy + 21.5, 8.5, '#8a5a33', 900);

    // 바닥
    var fy = L.bin.floor + 1;
    g.fillStyle = th.floor; g.fillRect(0, fy, W, H - fy);
    g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(0, fy, W, 2);
    // 파쇄기 그림자
    var shg = g.createRadialGradient(L.cx, fy + 2, 10, L.cx, fy + 2, L.bodyW * 0.7);
    shg.addColorStop(0, 'rgba(0,0,0,.45)'); shg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = shg; g.fillRect(L.cx - L.bodyW, fy - 10, L.bodyW * 2, 30);
    return c;
  }

  function drawClock() {
    var x = 300, y = L.shelfY - 46, r = 20;
    if (y - r < L.top + 90) return;
    ctx.fillStyle = '#f8f9fa'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#343a40'; ctx.lineWidth = 3; ctx.stroke();
    var d = new Date();
    var hr = (d.getHours() % 12 + d.getMinutes() / 60) / 12 * 6.283, mn = d.getMinutes() / 60 * 6.283;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#212529'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(hr) * r * 0.5, y - Math.cos(hr) * r * 0.5); ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(mn) * r * 0.78, y - Math.cos(mn) * r * 0.78); ctx.stroke();
    ctx.fillStyle = '#e03131'; ctx.beginPath(); ctx.arc(x, y, 2, 0, 6.3); ctx.fill();
  }

  // ---------------------------------------------------------------- 파쇄기
  var SH = { lid0: '#e9ecef', lid1: '#9aa3ad' };

  function drawBinBack() {
    var b = L.bin;
    ctx.fillStyle = 'rgba(10,12,20,.55)';
    Items.rr(ctx, b.x0 - 6, b.top - 4, b.x1 - b.x0 + 12, b.floor - b.top + 6, 8); ctx.fill();
  }
  function drawBinFront() {
    var b = L.bin;
    var g = ctx.createLinearGradient(b.x0, 0, b.x1, 0);
    g.addColorStop(0, 'rgba(180,210,255,.10)'); g.addColorStop(0.3, 'rgba(255,255,255,.04)');
    g.addColorStop(0.55, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(180,210,255,.06)');
    ctx.fillStyle = g; Items.rr(ctx, b.x0 - 6, b.top - 4, b.x1 - b.x0 + 12, b.floor - b.top + 6, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(200,215,235,.45)'; ctx.lineWidth = 2;
    Items.rr(ctx, b.x0 - 6, b.top - 4, b.x1 - b.x0 + 12, b.floor - b.top + 6, 8); ctx.stroke();
  }

  function drawBody(jx, working) {
    var x = L.cx - L.bodyW / 2 + jx, y = L.mouthY + 8, w = L.bodyW, h = L.bodyH - 8;
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    var pal = Theme.pal();
    g.addColorStop(0, pal.body0); g.addColorStop(1, pal.body1);
    ctx.fillStyle = g; Items.rr(ctx, x, y, w, h, 12); ctx.fill();
    ctx.fillStyle = pal.accent; ctx.fillRect(x, y + h - 16, w, 5);
    // 배출구
    ctx.fillStyle = '#0b0c10'; Items.rr(ctx, L.cx - mouthW() * 0.45 + jx, y + h - 6, mouthW() * 0.9, 5, 2); ctx.fill();
    // LED
    var blink = working ? (Math.sin(time * 18) > 0 ? '#ffa94d' : '#e8590c') : '#51cf66';
    ctx.fillStyle = blink; ctx.shadowColor = blink; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(x + w - 18, y + 16, 4, 0, 6.3); ctx.fill();
    ctx.shadowBlur = 0;
    Items.txt(ctx, '퇴사각 X-' + (Econ.lv(S(), 'blade') + 1), x + w - 44, y + h - 26, 8, 'rgba(255,255,255,.55)', 800);
    // 광고 부스트 중: 왼쪽 아래 노란 표시
    if (Econ.boostActive(S())) {
      var left = Math.max(0, (S().boost.speedUntil - Date.now()) / 1000);
      var a = 0.75 + Math.sin(time * 8) * 0.25;
      ctx.globalAlpha = a; ctx.fillStyle = '#ffd43b'; Items.rr(ctx, x + 12, y + h - 34, 74, 16, 8); ctx.fill(); ctx.globalAlpha = 1;
      Items.txt(ctx, '속도 ×' + CONFIG.ads.boostMult + ' ' + Fmt.clock(left), x + 49, y + h - 26, 8.5, '#3b2a00', 900);
    }
  }

  // 위 코인 아이콘 위치 (설계 좌표)
  var hudCoinCache = null;
  function hudCoin() {
    if (hudCoinCache) return hudCoinCache;
    var c = document.querySelector('#hud .coin'), r = canvas.getBoundingClientRect();
    if (!c) return { x: L.cx, y: 20 };
    var b = c.getBoundingClientRect();
    hudCoinCache = { x: (b.left + b.width / 2 - r.left) / s, y: (b.top + b.height / 2 - r.top) / s };
    return hudCoinCache;
  }

  function drawLid(jx, working) {
    var mw = mouthW();
    var x = L.cx - L.bodyW / 2 - 8 + jx, y = L.mouthY - 10, w = L.bodyW + 16, h = 22;
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, SH.lid0); g.addColorStop(1, SH.lid1);
    // 입구 앞쪽 립 (물건 앞을 가림)
    ctx.fillStyle = g; Items.rr(ctx, x, L.mouthY - 1, w, h - 9, 6); ctx.fill();
    // 뒤쪽 가장자리 (얇게)
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x + 8, L.mouthY - 1, w - 16, 1.5);
    // 칼날 틈
    var sx = L.cx - mw / 2 + jx;
    ctx.fillStyle = '#0b0c10'; Items.rr(ctx, sx, L.mouthY - 3, mw, 7, 3); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.rect(sx + 2, L.mouthY - 3, mw - 4, 7); ctx.clip();
    var grade = Math.floor(Econ.lv(S(), 'blade') / CONFIG.upgrades.blade.milestoneEvery);
    var teeth = ['#ced4da', '#74c0fc', '#ffd43b', '#ff8787', '#b197fc'][grade % 5];
    ctx.fillStyle = working ? teeth : '#868e96';
    var off = (bladePhase * 7) % 9;
    for (var tx = sx - 9 + off; tx < sx + mw; tx += 9) ctx.fillRect(tx, L.mouthY - 1, 4, 3);
    ctx.restore();
    // 입구 표시 (테두리 강조)
    ctx.strokeStyle = 'rgba(255,170,90,.75)'; ctx.lineWidth = 1.5;
    Items.rr(ctx, sx - 3, L.mouthY - 5, mw + 6, 11, 5); ctx.stroke();
  }

  function drawCombo() {
    if (combo <= 0) return;
    var x = 334, y = L.mouthY - 58, r = 25;
    var win = Econ.comboWindow(S());
    var left = Math.max(0, 1 - comboT / win);
    var sc = 1 + comboShow * 0.25;
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(14,17,24,.75)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r - 2, 0, 6.3); ctx.stroke();
    var hot = combo >= Econ.comboMax(S());
    ctx.strokeStyle = hot ? '#ff6b6b' : '#ffd43b'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r - 2, -Math.PI / 2, -Math.PI / 2 + left * 6.283); ctx.stroke();
    Items.txt(ctx, String(combo), 0, -5, combo >= 100 ? 14 : 17, hot ? '#ff8787' : '#fff', 900);
    Items.txt(ctx, '×' + comboMult().toFixed(2), 0, 11, 8.5, '#ffd43b', 900);
    ctx.restore();
    Items.txt(ctx, hot ? '최대 콤보!' : '콤보', x, y + r + 8, 9, hot ? '#ff8787' : 'rgba(255,255,255,.7)', 900);
  }

  function drawLcd(jx) {
    var w = 176, h = 38, x = L.cx - w / 2 + jx, y = L.mouthY + 20;
    ctx.fillStyle = '#0d1f17'; Items.rr(ctx, x, y, w, h, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; Items.rr(ctx, x, y, w, h, 6); ctx.stroke();
    var cur = hopper[0];
    ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y + 2, w - 8, h - 4); ctx.clip();
    if (cur) {
      Items.txt(ctx, Theme.name(cur.def), L.cx + jx, y + 12, 11.5, '#8cff9a', 900);
      var sub = cur.def.boss ? '남은 내구도 ' + Math.ceil(Math.max(0, cur.hp) / cur.max * 100) + '% · 파쇄기를 연타!' : '"' + Theme.flavor(cur.def) + '"';
      Items.txt(ctx, sub, L.cx + jx, y + 26, 9, cur.def.boss ? '#ff8787' : '#5fd17a', 700);
      var p = 1 - Math.max(0, cur.hp) / cur.max;
      ctx.fillStyle = 'rgba(140,255,154,.18)'; ctx.fillRect(x + 8, y + h - 5, w - 16, 2.5);
      ctx.fillStyle = '#8cff9a'; ctx.fillRect(x + 8, y + h - 5, (w - 16) * p, 2.5);
    } else {
      var msg = '대기 중… 물건을 넣어주세요';
      ctx.font = '800 10px ' + Items.FONT;
      var tw = ctx.measureText(msg).width + 60;
      var ox = (time * 40) % tw;
      Items.txt(ctx, msg, x + w - ox + 0, y + h / 2, 10, '#5fd17a', 800, 'left');
      Items.txt(ctx, msg, x + w - ox + tw, y + h / 2, 10, '#5fd17a', 800, 'left');
    }
    ctx.restore();
  }

  // ================================================================ 기타
  var toastTimer = 0;
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1400);
  }

  // 퇴사 후 새 회사: 화면 위 물건·파쇄통 비우고 배경 다시 그림
  function resetRun() {
    shelf.length = 0; hopper.length = 0; flying.length = 0; belt.length = 0;
    feedAcc = 0; combo = 0; comboT = 99; bossCd = 3; spawnT = 0.6;
    earnEma = 0; finishEma = 0; drag = null;
    FX.clear(); FX.setBin(L.bin, k);
    bg = null;
  }

  // 업그레이드를 샀을 때 화면 반응
  function onBuy(id, n) {
    if (id === 'blade') {
      FX.emit('metal', L.cx, L.mouthY - 4, ['#fff3bf'], 10, 'mouth');
      FX.pop('칼날 강화!', L.cx, L.mouthY - 60, { size: 16, color: '#a5d8ff' });
      var b = CONFIG.upgrades.blade, lvNow = Econ.lv(S(), 'blade');
      if (Math.floor(lvNow / b.milestoneEvery) > Math.floor((lvNow - n) / b.milestoneEvery)) {
        FX.pop('숫돌 갈기! 파쇄량 ×' + b.milestoneMult, L.cx, L.mouthY - 90, { size: 20, color: '#ffd43b', max: 1.8 });
        Sfx.fanfare(); FX.shake(0.3);
      }
    }
    if (id === 'mouth') {
      FX.pop('입구 확장!', L.cx, L.mouthY - 40, { size: 18, color: '#ffc078' });
      FX.shake(0.35); Sfx.fanfare(); Haptics.success();
      emit('tierUnlock', Econ.unlockedTier(S()));
      var b = bossDef();
      if (b && Econ.unlockedTier(S()) >= b.tier) bossCd = 4;
    }
    if (id === 'feeder') {
      FX.pop(Econ.lv(S(), 'feeder') === n ? '자동 투입기 가동!' : '투입 속도 UP!', 40, L.feederTop - 10, { size: 14, color: '#a5d8ff' });
    }
    emit('buy', id, n);
  }

  return {
    init: init, update: update, render: render, resize: resize, on: on, toast: toast, onBuy: onBuy,
    incomeRate: incomeRate, resetRun: resetRun,
    get combo() { return combo; },
    get layout() { return L; },
    debug: { shelf: shelf, hopper: hopper },
  };
})();
