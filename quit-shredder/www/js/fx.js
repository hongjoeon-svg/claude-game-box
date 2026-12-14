/* =========================================================================
 * 연출: 재질별 파티클, 파쇄통에 쌓이는 조각, 숫자 팝업, 화면 흔들림
 *  - paper    : 가늘고 긴 종이 띠가 팔랑팔랑 (+ 작은 색종이)
 *  - plastic  : 삼각 파편이 튀며 굴러감
 *  - digital  : 빛나는 픽셀 조각 + 0/1
 *  - metal    : 불꽃 + 볼트·너트
 *  - concrete : 덩어리 파편 + 먼지 구름
 * 바닥(파쇄통)에 닿은 조각은 오프스크린 캔버스에 '구워서' 쌓아둠 → 개수 제한 없이 가벼움
 * ========================================================================= */
var FX = (function () {
  var parts = [], pops = [], rings = [], flyers = [];
  var trauma = 0, shakeX = 0, shakeY = 0, shakeT = 0;
  var bin = null;        // {x0,x1,floor,top}
  var pile = null, pileCtx = null, cols = null, k = 1;
  var compacting = 0;
  var R = Math.random;
  var MAX_PARTS = 700;

  function rnd(a, b) { return a + R() * (b - a); }
  function pick(a) { return a[(R() * a.length) | 0]; }

  function clear() { parts.length = 0; pops.length = 0; rings.length = 0; flyers.length = 0; compacting = 0; }

  // ---------------------------------------------------------------- 파쇄통(바닥 더미)
  function setBin(b, scaleK) {
    bin = b; k = scaleK;
    pile = document.createElement('canvas');
    pile.width = Math.ceil((b.x1 - b.x0) * k);
    pile.height = Math.ceil((b.floor - b.top) * k);
    pileCtx = pile.getContext('2d');
    pileCtx.scale(k, k);
    cols = new Float32Array(48);
  }

  function colIndex(x) {
    var i = Math.floor((x - bin.x0) / (bin.x1 - bin.x0) * cols.length);
    return Math.max(0, Math.min(cols.length - 1, i));
  }
  function surface(x) { return bin.floor - cols[colIndex(x)]; }

  function bake(p) {
    var c = pileCtx;
    c.save();
    c.translate(p.x - bin.x0, p.y - bin.top);
    c.rotate(p.rot);
    drawPart(c, p, 1);
    c.restore();
    var i = colIndex(p.x);
    var add = Math.max(0.35, (p.w * p.h) / 90);
    cols[i] += add;
    if (i > 0) cols[i - 1] += add * 0.45;
    if (i < cols.length - 1) cols[i + 1] += add * 0.45;
    var avg = 0;
    for (var j = 0; j < cols.length; j++) avg += cols[j];
    avg /= cols.length;
    if (avg > (bin.floor - bin.top) * 0.62 && !compacting) compact();
  }

  // 통이 차면 꾹 눌러 압축 (이미지를 세로로 반 접어 바닥 쪽으로)
  function compact() {
    compacting = 0.35;
    var tmp = document.createElement('canvas');
    tmp.width = pile.width; tmp.height = pile.height;
    tmp.getContext('2d').drawImage(pile, 0, 0);
    pileCtx.save(); pileCtx.setTransform(1, 0, 0, 1, 0, 0);
    pileCtx.clearRect(0, 0, pile.width, pile.height);
    pileCtx.globalAlpha = 0.95;
    pileCtx.drawImage(tmp, 0, pile.height * 0.45, pile.width, pile.height * 0.55);
    pileCtx.restore();
    for (var j = 0; j < cols.length; j++) cols[j] *= 0.55;
    if (window.Sfx) Sfx.compact();
  }

  // ---------------------------------------------------------------- 파티클 생성
  // where: 'out' = 파쇄기 아래 배출구, 'mouth' = 입구 위로 튀는 것
  function emit(mat, x, y, colors, n, where) {
    for (var i = 0; i < n; i++) {
      if (parts.length > MAX_PARTS) parts.shift();
      parts.push(make(mat, x, y, colors, where));
    }
  }

  function make(mat, x, y, colors, where) {
    var up = where === 'mouth';
    var p = {
      x: x + rnd(-1, 1) * (up ? 26 : 60), y: y, vx: rnd(-40, 40), vy: up ? rnd(-260, -120) : rnd(30, 110),
      rot: rnd(0, 6.28), vr: rnd(-6, 6), w: 4, h: 4, color: pick(colors), life: 0, max: 3,
      g: 520, drag: 0.6, kind: 'strip', settle: true, flutter: 0, phase: rnd(0, 6.28), bounce: 0,
    };
    if (mat === 'paper') {
      if (up || R() < 0.18) { p.kind = 'confetti'; p.w = rnd(3, 5); p.h = rnd(3, 6); p.g = 380; p.drag = 2.2; p.flutter = 1; }
      else { p.kind = 'strip'; p.w = rnd(2, 3); p.h = rnd(11, 22); p.g = 360; p.drag = 2.6; p.flutter = 1; p.rot = rnd(-0.3, 0.3); p.vr = rnd(-2, 2); }
    } else if (mat === 'plastic') {
      p.kind = 'shard'; p.w = rnd(4, 9); p.h = rnd(4, 8); p.g = 900; p.drag = 0.4; p.vr = rnd(-14, 14); p.bounce = 0.35;
      p.vx = rnd(-110, 110); p.pts = tri();
      if (up) p.vy = rnd(-320, -160);
    } else if (mat === 'digital') {
      p.kind = R() < 0.25 ? 'bit' : 'pixel'; p.w = p.h = rnd(3, 6); p.g = 300; p.drag = 1.4; p.vr = 0; p.rot = 0;
      p.glow = true; p.ch = R() < 0.5 ? '0' : '1';
    } else if (mat === 'metal') {
      if (R() < 0.55) { p.kind = 'spark'; p.settle = false; p.max = rnd(0.25, 0.6); p.g = 420; p.drag = 0.8; p.vx = rnd(-260, 260); p.vy = up ? rnd(-420, -150) : rnd(-80, 140); p.color = pick(['#fff3bf', '#ffd43b', '#ff922b']); p.w = 1.6; }
      else { p.kind = R() < 0.5 ? 'bolt' : 'shard'; p.w = rnd(4, 8); p.h = rnd(4, 7); p.g = 1000; p.bounce = 0.4; p.vr = rnd(-16, 16); p.pts = tri(); p.vx = rnd(-120, 120); }
    } else if (mat === 'concrete') {
      if (R() < 0.2) { p.kind = 'dust'; p.settle = false; p.max = rnd(0.6, 1.2); p.g = -30; p.drag = 2; p.w = rnd(10, 22); p.color = 'rgba(200,200,200,'; p.vx = rnd(-60, 60); p.vy = up ? rnd(-80, -20) : rnd(-20, 30); }
      else { p.kind = 'chunk'; p.w = rnd(6, 15); p.h = p.w; p.g = 1100; p.bounce = 0.3; p.vr = rnd(-8, 8); p.pts = poly(); p.vx = rnd(-130, 130); if (up) p.vy = rnd(-360, -180); }
    }
    return p;
  }

  function tri() { return [[rnd(-1, -0.3), rnd(-1, -0.2)], [rnd(0.3, 1), rnd(-0.8, 0)], [rnd(-0.4, 0.6), rnd(0.4, 1)]]; }
  function poly() {
    var n = 5 + ((R() * 3) | 0), a = [];
    for (var i = 0; i < n; i++) { var t = i / n * 6.283, r = rnd(0.6, 1); a.push([Math.cos(t) * r, Math.sin(t) * r]); }
    return a;
  }

  // ---------------------------------------------------------------- 숫자 팝업
  function pop(text, x, y, o) {
    o = o || {};
    pops.push({ text: text, x: x, y: y, vy: o.vy || -70, life: 0, max: o.max || 1.1, size: o.size || 20, color: o.color || '#ffe066', big: !!o.big });
    if (pops.length > 40) pops.shift();
  }

  function shake(amount) { trauma = Math.min(1, trauma + amount); }

  // 큰 물건이 갈렸을 때 퍼지는 충격파 링
  function ring(x, y, r, color) {
    rings.push({ x: x, y: y, r: r, color: color || '#fff3bf', life: 0, max: 0.45 });
    if (rings.length > 8) rings.shift();
  }

  // 코인이 곡선을 그리며 위 코인 숫자로 날아감
  function coins(x, y, tx, ty, n) {
    for (var i = 0; i < n; i++) {
      flyers.push({
        x0: x + rnd(-20, 20), y0: y + rnd(-10, 10), tx: tx, ty: ty,
        cx: x + rnd(-130, 130), cy: y - rnd(60, 200),   // 곡선 중간점
        life: -i * 0.035, max: rnd(0.55, 0.75), r: rnd(5, 7),
      });
    }
    if (flyers.length > 80) flyers.splice(0, flyers.length - 80);
  }

  // ---------------------------------------------------------------- 업데이트
  function update(dt) {
    if (compacting > 0) compacting -= dt;
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life += dt;
      p.vy += p.g * dt;
      var d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d; p.vy *= (p.flutter ? d : 1);
      if (p.flutter) {
        p.phase += dt * 7;
        p.x += Math.sin(p.phase) * 22 * dt;
        p.rot += Math.cos(p.phase) * 1.6 * dt;
        if (p.vy > 140) p.vy = 140;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (!p.settle) { if (p.life > p.max) parts.splice(i, 1); continue; }
      if (bin && p.vy > 0 && p.x > bin.x0 + 3 && p.x < bin.x1 - 3 && p.y >= bin.top) {
        var s = surface(p.x);
        if (p.y >= s - p.h * 0.3) {
          if (p.bounce && Math.abs(p.vy) > 160) { p.y = s - p.h * 0.3; p.vy *= -p.bounce; p.vx *= 0.6; p.bounce *= 0.5; continue; }
          p.y = s - p.h * 0.3 * R();
          bake(p);
          parts.splice(i, 1);
          continue;
        }
      }
      // 통 밖으로 튄 건 통 벽에 부딪혀 안으로
      if (bin && p.y > bin.top && (p.x < bin.x0 + 2 || p.x > bin.x1 - 2)) {
        p.x = Math.max(bin.x0 + 3, Math.min(bin.x1 - 3, p.x)); p.vx *= -0.4;
      }
      if (p.y > 3000 || p.life > 8) parts.splice(i, 1);
    }
    for (var ri = rings.length - 1; ri >= 0; ri--) { rings[ri].life += dt; if (rings[ri].life > rings[ri].max) rings.splice(ri, 1); }
    for (var fi = flyers.length - 1; fi >= 0; fi--) {
      var f = flyers[fi];
      f.life += dt;
      if (f.life > f.max) { flyers.splice(fi, 1); if (onCoinArrive) onCoinArrive(); }
    }
    for (var j = pops.length - 1; j >= 0; j--) {
      var q = pops[j];
      q.life += dt; q.y += q.vy * dt; q.vy *= Math.max(0, 1 - 2.2 * dt);
      if (q.life > q.max) pops.splice(j, 1);
    }
    trauma = Math.max(0, trauma - dt * 1.6);
    shakeT += dt;
    var s2 = trauma * trauma * 14;
    shakeX = s2 * (Math.sin(shakeT * 61) * 0.6 + Math.sin(shakeT * 37) * 0.4);
    shakeY = s2 * (Math.sin(shakeT * 53 + 1) * 0.6 + Math.sin(shakeT * 29) * 0.4);
  }

  // ---------------------------------------------------------------- 그리기
  function drawPart(c, p, alpha) {
    var kind = p.kind;
    if (kind === 'strip' || kind === 'confetti') {
      c.fillStyle = p.color; c.globalAlpha = alpha;
      c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    } else if (kind === 'shard' || kind === 'chunk') {
      c.fillStyle = p.color; c.globalAlpha = alpha;
      c.beginPath();
      for (var i = 0; i < p.pts.length; i++) {
        var px = p.pts[i][0] * p.w * 0.6, py = p.pts[i][1] * p.h * 0.6;
        if (i) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.closePath(); c.fill();
      if (kind === 'chunk') { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(-p.w * 0.1, 0, p.w * 0.4, p.h * 0.25); }
    } else if (kind === 'pixel') {
      c.fillStyle = p.color; c.globalAlpha = alpha; c.fillRect(-p.w / 2, -p.w / 2, p.w, p.w);
    } else if (kind === 'bit') {
      c.globalAlpha = alpha; c.fillStyle = p.color;
      c.font = '700 8px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(p.ch, 0, 0);
    } else if (kind === 'bolt') {
      c.globalAlpha = alpha; c.fillStyle = '#adb5bd';
      c.beginPath();
      for (var a = 0; a < 6; a++) { var t = a / 6 * 6.283; c.lineTo(Math.cos(t) * p.w * 0.5, Math.sin(t) * p.w * 0.5); }
      c.closePath(); c.fill();
      c.fillStyle = '#495057'; c.beginPath(); c.arc(0, 0, p.w * 0.2, 0, 6.283); c.fill();
    }
    c.globalAlpha = 1;
  }

  function drawPile(c) {
    if (!pile) return;
    c.drawImage(pile, bin.x0, bin.top, bin.x1 - bin.x0, bin.floor - bin.top);
  }

  function draw(c) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.kind === 'spark') {
        var a = 1 - p.life / p.max;
        c.strokeStyle = p.color; c.globalAlpha = a; c.lineWidth = p.w;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025); c.stroke();
        c.globalAlpha = 1;
        continue;
      }
      if (p.kind === 'dust') {
        var t = p.life / p.max;
        c.fillStyle = p.color + (0.35 * (1 - t)).toFixed(3) + ')';
        c.beginPath(); c.arc(p.x, p.y, p.w * (0.6 + t), 0, 6.283); c.fill();
        continue;
      }
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
      if (p.glow) { c.shadowColor = p.color; c.shadowBlur = 6; }
      drawPart(c, p, 1);
      c.restore();
    }
  }

  function drawRings(c) {
    for (var i = 0; i < rings.length; i++) {
      var g = rings[i], t = g.life / g.max, e = 1 - Math.pow(1 - t, 3);
      c.globalAlpha = (1 - t) * 0.8; c.strokeStyle = g.color; c.lineWidth = 6 * (1 - t) + 1;
      c.beginPath(); c.ellipse(g.x, g.y, g.r * e, g.r * e * 0.45, 0, 0, 6.283); c.stroke();
    }
    c.globalAlpha = 1;
  }

  function drawCoins(c) {
    for (var i = 0; i < flyers.length; i++) {
      var f = flyers[i];
      if (f.life < 0) continue;
      var t = f.life / f.max, e = t * t * (3 - 2 * t), u = 1 - e;
      var x = u * u * f.x0 + 2 * u * e * f.cx + e * e * f.tx;
      var y = u * u * f.y0 + 2 * u * e * f.cy + e * e * f.ty;
      var sq = Math.abs(Math.cos(f.life * 14));   // 빙글빙글 도는 느낌
      var r = f.r * (1 - t * 0.35);
      c.fillStyle = '#e8a400'; c.beginPath(); c.ellipse(x, y + 1, r * Math.max(0.2, sq), r, 0, 0, 6.283); c.fill();
      c.fillStyle = '#ffd43b'; c.beginPath(); c.ellipse(x, y, r * Math.max(0.15, sq) * 0.86, r * 0.86, 0, 0, 6.283); c.fill();
    }
  }

  var onCoinArrive = null;

  function drawPops(c) {
    for (var i = 0; i < pops.length; i++) {
      var q = pops[i];
      var t = q.life / q.max;
      var a = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      var sc = q.life < 0.12 ? 0.6 + q.life / 0.12 * 0.55 : q.life < 0.22 ? 1.15 - (q.life - 0.12) * 1.5 : 1;
      c.save();
      c.globalAlpha = Math.max(0, a);
      c.translate(q.x, q.y); c.scale(sc, sc);
      c.font = '900 ' + q.size + 'px ' + Items.FONT;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = q.size * 0.22; c.strokeStyle = 'rgba(20,16,40,.9)';
      c.strokeText(q.text, 0, 0);
      c.fillStyle = q.color; c.fillText(q.text, 0, 0);
      c.restore();
    }
  }

  return {
    setBin: setBin, clear: clear, emit: emit, ring: ring, coins: coins, drawRings: drawRings, drawCoins: drawCoins,
    set onCoinArrive(fn) { onCoinArrive = fn; }, pop: pop, shake: shake, update: update,
    draw: draw, drawPile: drawPile, drawPops: drawPops,
    get shakeX() { return shakeX; }, get shakeY() { return shakeY; },
    get count() { return parts.length; },
  };
})();
