/* =========================================================================
 * 파쇄 대상 그림 — 전부 Canvas 도형으로 직접 그림
 * 각 그림 함수는 (0,0)이 물건 중심, 크기 w×h 안에 그림.
 * 한 번 그린 그림은 오프스크린 캔버스(스프라이트)로 캐시해서 재사용.
 * ========================================================================= */
var Items = (function () {
  var FONT = '-apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
  var cache = {};

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function txt(c, s, x, y, size, color, weight, align) {
    c.font = (weight || 700) + ' ' + size + 'px ' + FONT;
    c.fillStyle = color; c.textAlign = align || 'center'; c.textBaseline = 'middle';
    c.fillText(s, x, y);
  }
  function lines(c, x0, x1, y0, n, gap, color, wobble) {
    c.strokeStyle = color; c.lineWidth = 1.6; c.lineCap = 'round';
    for (var i = 0; i < n; i++) {
      var y = y0 + i * gap;
      var end = x1 - (i % 3 === 2 ? (x1 - x0) * 0.35 : 0);
      c.beginPath(); c.moveTo(x0, y);
      if (wobble) c.quadraticCurveTo((x0 + end) / 2, y + (i % 2 ? 1.5 : -1.5), end, y);
      else c.lineTo(end, y);
      c.stroke();
    }
  }
  function shadow(c, on) {
    if (on) { c.shadowColor = 'rgba(0,0,0,.28)'; c.shadowBlur = 6; c.shadowOffsetY = 3; }
    else { c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0; }
  }
  function stamp(c, s, x, y, r, rot) {
    c.save(); c.translate(x, y); c.rotate(rot || -0.25);
    c.strokeStyle = 'rgba(220,40,50,.85)'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
    txt(c, s, 0, 0.5, r * 0.78, 'rgba(220,40,50,.9)', 900);
    c.restore();
  }

  // ------------------------------------------------------------------ 티어 1
  var ART = {
    postit: {
      colors: ['#ffe66d', '#ffd43b', '#fff3a6', '#fab005'],
      draw: function (c, w, h) {
        var x = -w / 2, y = -h / 2;
        shadow(c, true);
        c.fillStyle = '#ffe066';
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h - 13); c.lineTo(x + w - 13, y + h); c.lineTo(x, y + h); c.closePath(); c.fill();
        shadow(c, false);
        c.fillStyle = '#fff3a6'; c.fillRect(x, y, w, 7);
        c.fillStyle = '#f2c230';
        c.beginPath(); c.moveTo(x + w, y + h - 13); c.lineTo(x + w - 13, y + h - 13); c.lineTo(x + w - 13, y + h); c.closePath(); c.fill();
        txt(c, 'ASAP!!!', 0, y + 21, 12, '#e03131', 900);
        lines(c, x + 8, x + w - 10, y + 34, 2, 7, 'rgba(60,60,120,.55)', true);
      },
    },
    report: {
      colors: ['#ffffff', '#f1f3f5', '#dee2e6', '#e7f0ff'],
      draw: function (c, w, h) {
        var x = -w / 2, y = -h / 2;
        shadow(c, true);
        c.fillStyle = '#fcfcfd'; c.fillRect(x, y, w, h);
        shadow(c, false);
        c.fillStyle = '#e7eefc'; c.fillRect(x, y, w, 15);
        txt(c, '보고서', 0, y + 8, 9.5, '#2b3a67', 900);
        lines(c, x + 7, x + w - 7, y + 25, 5, 7, '#ced4da');
        txt(c, '최종', x + w - 14, y + h - 9, 8, '#e03131', 900);
        c.strokeStyle = '#e03131'; c.lineWidth = 1.4; rr(c, x + w - 25, y + h - 15, 22, 12, 3); c.stroke();
        // 클립
        c.strokeStyle = '#adb5bd'; c.lineWidth = 2; rr(c, x + 6, y - 4, 7, 17, 3.5); c.stroke();
      },
    },
    minutes: {
      colors: ['#fffdf2', '#ffffff', '#d0e4ff', '#f8f9fa'],
      draw: function (c, w, h) {
        var x = -w / 2, y = -h / 2;
        shadow(c, true);
        c.fillStyle = '#fffdf2'; rr(c, x, y + 4, w, h - 4, 3); c.fill();
        shadow(c, false);
        c.strokeStyle = '#a5c8ff'; c.lineWidth = 1;
        for (var i = 0; i < 6; i++) { c.beginPath(); c.moveTo(x + 3, y + 26 + i * 7); c.lineTo(x + w - 3, y + 26 + i * 7); c.stroke(); }
        c.strokeStyle = '#ff8787'; c.beginPath(); c.moveTo(x + 10, y + 6); c.lineTo(x + 10, y + h); c.stroke();
        txt(c, '회의록', 2, y + 16, 10, '#343a40', 900);
        // 스프링
        c.strokeStyle = '#868e96'; c.lineWidth = 2;
        for (var k = 0; k < 6; k++) { c.beginPath(); c.arc(x + 7 + k * 8, y + 4, 3, Math.PI, Math.PI * 2.2); c.stroke(); }
        txt(c, '결론: 없음', 2, y + h - 10, 8.5, '#e03131', 900);
        c.strokeStyle = '#e03131'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x + 9, y + h - 4); c.lineTo(x + w - 7, y + h - 5); c.stroke();
      },
    },
    nightpad: {
      colors: ['#22305a', '#31467e', '#c9d1e0', '#ffffff', '#e03131'],
      draw: function (c, w, h) {
        var x = -w / 2, y = -h / 2;
        shadow(c, true);
        c.fillStyle = '#26345f'; rr(c, x, y + 4, w, h - 4, 6); c.fill();
        shadow(c, false);
        c.fillStyle = '#f8f9fa'; c.fillRect(x + 6, y + 14, w - 12, h - 22);
        // 클립
        var g = c.createLinearGradient(0, y, 0, y + 14);
        g.addColorStop(0, '#e9ecef'); g.addColorStop(1, '#868e96');
        c.fillStyle = g; rr(c, -14, y, 28, 14, 4); c.fill();
        txt(c, '결 재', 0, y + 22, 8.5, '#212529', 900);
        // 결재란 3칸
        var bw = (w - 16) / 3, by = y + 30;
        c.strokeStyle = '#495057'; c.lineWidth = 1;
        ['담당', '팀장', '부장'].forEach(function (s, i) {
          var bx = x + 8 + i * bw;
          c.strokeRect(bx, by, bw, 9); c.strokeRect(bx, by + 9, bw, 15);
          txt(c, s, bx + bw / 2, by + 4.8, 6, '#495057', 700);
        });
        stamp(c, '반려', x + 8 + bw * 2.5, by + 16.5, 9, -0.3);
        lines(c, x + 10, x + w - 10, y + h - 20, 2, 6, '#ced4da');
        // 달 (야근)
        c.fillStyle = '#ffd43b'; c.beginPath(); c.arc(x + w - 9, y + 9, 4, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#26345f'; c.beginPath(); c.arc(x + w - 7, y + 8, 3.4, 0, Math.PI * 2); c.fill();
      },
    },
  };

  // ------------------------------------------------------------------ 스프라이트 캐시
  var PAD = 8;
  function sprite(def, k) {
    var key = def.id + '@' + k.toFixed(3);
    var s = cache[key];
    if (s) return s;
    var art = ART[def.id];
    s = document.createElement('canvas');
    s.width = Math.ceil((def.w + PAD * 2) * k);
    s.height = Math.ceil((def.h + PAD * 2) * k);
    var c = s.getContext('2d');
    c.scale(k, k);
    c.translate(def.w / 2 + PAD, def.h / 2 + PAD);
    if (art) art.draw(c, def.w, def.h);
    else { c.fillStyle = '#ccc'; c.fillRect(-def.w / 2, -def.h / 2, def.w, def.h); }
    cache[key] = s;
    return s;
  }

  function drawSprite(ctx, def, k, x, y, scale) {
    var s = sprite(def, k);
    var w = (def.w + PAD * 2) * scale, h = (def.h + PAD * 2) * scale;
    ctx.drawImage(s, x - w / 2, y - h / 2, w, h);
  }

  function colors(def) { return (ART[def.id] && ART[def.id].colors) || ['#ffffff', '#cccccc']; }
  function clearCache() { cache = {}; }

  return { sprite: sprite, drawSprite: drawSprite, colors: colors, clearCache: clearCache, rr: rr, txt: txt, FONT: FONT, ART: ART, PAD: PAD };
})();
