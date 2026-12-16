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

  // ------------------------------------------------------------------ 티어 2: 디지털 스트레스
  function badge(c, s, x, y, h) {
    c.font = '900 ' + (h * 0.62) + 'px ' + FONT;
    var w = Math.max(h, c.measureText(s).width + h * 0.6);
    c.fillStyle = '#fa5252'; rr(c, x - w / 2, y - h / 2, w, h, h / 2); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 2; rr(c, x - w / 2, y - h / 2, w, h, h / 2); c.stroke();
    txt(c, s, x, y + 0.5, h * 0.62, '#fff', 900);
  }

  ART.chat = {
    colors: ['#ffd43b', '#f8f9fa', '#fa5252', '#4dabf7', '#ffffff'],
    draw: function (c, w, h) {
      var x = -w / 2, y = -h / 2 + 4;
      shadow(c, true);
      c.fillStyle = '#f8f9fa'; rr(c, x, y, w, h - 4, 11); c.fill();
      shadow(c, false);
      c.fillStyle = '#ffd43b'; rr(c, x + 7, y + 7, 18, 18, 5); c.fill();
      c.fillStyle = '#5c4300'; c.beginPath(); c.ellipse(x + 16, y + 15, 6, 4.6, 0, 0, 6.3); c.fill();
      c.beginPath(); c.moveTo(x + 13, y + 18); c.lineTo(x + 11, y + 21.5); c.lineTo(x + 16, y + 19); c.fill();
      txt(c, '부장님 (48)', x + 30, y + 12, 8.5, '#212529', 900, 'left');
      txt(c, '방금', x + w - 8, y + 12, 6.5, '#868e96', 700, 'right');
      txt(c, '사진을 보냈습니다', x + 30, y + 24, 7.5, '#495057', 700, 'left');
      c.fillStyle = '#dee2e6'; rr(c, x + 8, y + 33, w - 16, 5, 2.5); c.fill(); rr(c, x + 8, y + 41, w - 30, 5, 2.5); c.fill();
      badge(c, '300+', x + w - 6, y - 1, 15);
    },
  };
  ART.mail = {
    colors: ['#ffffff', '#e9ecef', '#fa5252', '#74c0fc', '#ced4da'],
    draw: function (c, w, h) {
      var x = -w / 2, y = -h / 2 + 6, hh = h - 8;
      shadow(c, true);
      c.fillStyle = '#ffffff'; rr(c, x, y, w, hh, 5); c.fill();
      shadow(c, false);
      c.strokeStyle = '#adb5bd'; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(x + 3, y + 3); c.lineTo(0, y + hh * 0.58); c.lineTo(x + w - 3, y + 3); c.stroke();
      c.beginPath(); c.moveTo(x + 3, y + hh - 3); c.lineTo(-w * 0.14, y + hh * 0.48); c.moveTo(x + w - 3, y + hh - 3); c.lineTo(w * 0.14, y + hh * 0.48); c.stroke();
      c.fillStyle = '#4dabf7'; rr(c, x + 6, y + hh - 14, 22, 9, 2); c.fill();
      txt(c, '긴급', x + 17, y + hh - 9.3, 6.5, '#fff', 900);
      badge(c, '999+', x + w - 8, y - 2, 16);
    },
  };
  ART.excel = {
    colors: ['#2f9e44', '#ffffff', '#ffe3e3', '#fa5252', '#d3f9d8'],
    draw: function (c, w, h) {
      var x = -w / 2, y = -h / 2;
      shadow(c, true);
      c.fillStyle = '#ffffff'; rr(c, x, y, w, h, 5); c.fill();
      shadow(c, false);
      c.fillStyle = '#2f9e44'; rr(c, x, y, w, 12, 5); c.fill(); c.fillRect(x, y + 6, w, 6);
      txt(c, '최종정산.xlsx', x + 6, y + 6.5, 6.5, '#fff', 800, 'left');
      c.fillStyle = '#f1f3f5'; c.fillRect(x + 3, y + 14, w - 6, 8);
      txt(c, 'fx =SUM(A1:Z9…', x + 6, y + 18.3, 6, '#495057', 700, 'left');
      var gx = x + 3, gy = y + 24, cw = (w - 6) / 4, ch = (h - 27) / 5;
      for (var r = 0; r < 5; r++) for (var q = 0; q < 4; q++) {
        var bad = (r + q * 2) % 3 === 0;
        if (bad) { c.fillStyle = '#ffe3e3'; c.fillRect(gx + q * cw, gy + r * ch, cw, ch); txt(c, '#REF!', gx + q * cw + cw / 2, gy + r * ch + ch / 2 + 0.5, 5.6, '#e03131', 900); }
      }
      c.strokeStyle = '#ced4da'; c.lineWidth = 0.8;
      for (var i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(gx + i * cw, gy); c.lineTo(gx + i * cw, gy + 5 * ch); c.stroke(); }
      for (var j = 0; j <= 5; j++) { c.beginPath(); c.moveTo(gx, gy + j * ch); c.lineTo(gx + 4 * cw, gy + j * ch); c.stroke(); }
    },
  };

  // ------------------------------------------------------------------ 티어 3: 사무실 가구
  ART.chair = {
    colors: ['#343a40', '#212529', '#868e96', '#adb5bd', '#495057'],
    draw: function (c, w, h) {
      var y0 = -h / 2;
      shadow(c, true);
      // 등받이
      var g = c.createLinearGradient(-26, 0, 26, 0);
      g.addColorStop(0, '#2b3036'); g.addColorStop(0.5, '#495057'); g.addColorStop(1, '#2b3036');
      c.fillStyle = g; rr(c, -24, y0, 48, 46, 12); c.fill();
      shadow(c, false);
      c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1;
      for (var i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-18, y0 + 9 + i * 9); c.lineTo(18, y0 + 9 + i * 9); c.stroke(); }
      // 팔걸이·좌석
      c.fillStyle = '#212529'; rr(c, -34, y0 + 44, 10, 18, 4); c.fill(); rr(c, 24, y0 + 44, 10, 18, 4); c.fill();
      c.fillStyle = '#343a40'; rr(c, -30, y0 + 52, 60, 14, 6); c.fill();
      c.fillStyle = '#495057'; c.fillRect(-28, y0 + 52, 56, 3);
      // 가스 실린더
      var mg = c.createLinearGradient(-4, 0, 4, 0);
      mg.addColorStop(0, '#868e96'); mg.addColorStop(0.5, '#f1f3f5'); mg.addColorStop(1, '#868e96');
      c.fillStyle = mg; c.fillRect(-3.5, y0 + 66, 7, 18);
      // 별 다리 + 바퀴
      c.strokeStyle = '#212529'; c.lineWidth = 4.5; c.lineCap = 'round';
      [-34, -17, 0, 17, 34].forEach(function (dx) { c.beginPath(); c.moveTo(0, y0 + 84); c.lineTo(dx, y0 + 92 - Math.abs(dx) * 0.05); c.stroke(); });
      c.fillStyle = '#111';
      [-34, -17, 17, 34].forEach(function (dx) { c.beginPath(); c.arc(dx, y0 + 95, 4, 0, 6.3); c.fill(); });
      c.beginPath(); c.arc(0, y0 + 96, 4, 0, 6.3); c.fill();
    },
  };
  ART.printer = {
    colors: ['#dee2e6', '#adb5bd', '#ffffff', '#495057', '#f1f3f5'],
    draw: function (c, w, h) {
      var x = -w / 2, y = -h / 2;
      // 뒤쪽 급지 용지
      c.fillStyle = '#fff'; c.save(); c.translate(0, y + 18); c.rotate(-0.12); c.fillRect(-28, -18, 56, 22); c.restore();
      shadow(c, true);
      var g = c.createLinearGradient(0, y + 14, 0, y + h);
      g.addColorStop(0, '#f1f3f5'); g.addColorStop(1, '#adb5bd');
      c.fillStyle = g; rr(c, x, y + 16, w, h - 16, 9); c.fill();
      shadow(c, false);
      c.fillStyle = '#ced4da'; rr(c, x + 4, y + 16, w - 8, 12, 5); c.fill();
      // 배출구 + 걸린 종이
      c.fillStyle = '#343a40'; rr(c, x + 14, y + 40, w - 28, 7, 3); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x + 22, y + 44); c.lineTo(x + w - 22, y + 44); c.lineTo(x + w - 26, y + 60); c.lineTo(x + w * 0.55, y + 54); c.lineTo(x + w * 0.4, y + 63); c.lineTo(x + 26, y + 57); c.closePath(); c.fill();
      c.strokeStyle = '#ced4da'; c.lineWidth = 1; c.stroke();
      // 조작판
      c.fillStyle = '#212529'; rr(c, x + w - 38, y + 20, 32, 14, 3); c.fill();
      txt(c, '용지걸림', x + w - 22, y + 27.3, 6, '#ff6b6b', 900);
      c.fillStyle = '#fa5252'; c.shadowColor = '#fa5252'; c.shadowBlur = 5;
      c.beginPath(); c.arc(x + 12, y + 26, 3, 0, 6.3); c.fill(); c.shadowBlur = 0;
      // 하단 용지함
      c.fillStyle = '#868e96'; rr(c, x + 10, y + h - 14, w - 20, 8, 3); c.fill();
      c.fillStyle = '#495057'; c.fillRect(-8, y + h - 11, 16, 2);
    },
  };
  ART.board = {
    colors: ['#ffffff', '#ced4da', '#adb5bd', '#e03131', '#1c7ed6', '#ffe066'],
    draw: function (c, w, h) {
      var x = -w / 2, y = -h / 2, bh = h - 24;
      // 다리
      c.strokeStyle = '#868e96'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x + 14, y + bh); c.lineTo(x + 8, y + h - 4); c.moveTo(x + w - 14, y + bh); c.lineTo(x + w - 8, y + h - 4); c.stroke();
      c.fillStyle = '#343a40'; c.beginPath(); c.arc(x + 8, y + h - 3, 3, 0, 6.3); c.arc(x + w - 8, y + h - 3, 3, 0, 6.3); c.fill();
      shadow(c, true);
      c.fillStyle = '#ced4da'; rr(c, x, y, w, bh, 4); c.fill();
      shadow(c, false);
      c.fillStyle = '#fdfdfd'; c.fillRect(x + 4, y + 4, w - 8, bh - 8);
      txt(c, '매출 ↑↑↑', x + 12, y + 16, 11, '#e03131', 900, 'left');
      c.strokeStyle = '#1c7ed6'; c.lineWidth = 2; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(x + 12, y + bh - 14); c.lineTo(x + 28, y + bh - 22); c.lineTo(x + 40, y + bh - 18); c.lineTo(x + 54, y + bh - 34); c.lineTo(x + 64, y + bh - 30); c.stroke();
      c.fillStyle = '#ffe066'; c.save(); c.translate(x + w - 22, y + 22); c.rotate(0.08); c.fillRect(-10, -10, 20, 20); c.restore();
      txt(c, '지우지', x + w - 22, y + 19, 5.5, '#c92a2a', 900); txt(c, '마시오', x + w - 22, y + 26, 5.5, '#c92a2a', 900);
      c.fillStyle = '#868e96'; c.fillRect(x + 10, y + bh - 6, 34, 4);
      c.fillStyle = '#e03131'; c.fillRect(x + 14, y + bh - 8, 14, 3);
    },
  };

  // ------------------------------------------------------------------ 티어 4: 공간
  function roomBox(c, w, h, wall, floor) {
    var x = -w / 2, y = -h / 2;
    shadow(c, true);
    c.fillStyle = '#495057'; rr(c, x, y, w, h, 6); c.fill();
    shadow(c, false);
    c.fillStyle = wall; c.fillRect(x + 5, y + 5, w - 10, h * 0.62);
    c.fillStyle = floor; c.fillRect(x + 5, y + 5 + h * 0.62, w - 10, h * 0.38 - 10);
    c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 1;
    for (var i = 1; i < 5; i++) { c.beginPath(); c.moveTo(x + 5 + i * (w - 10) / 5, y + 5 + h * 0.62); c.lineTo(x + 5 + i * (w - 10) / 5 + (i - 2.5) * 6, y + h - 5); c.stroke(); }
  }
  ART.pantry = {
    colors: ['#ffe8cc', '#c08a55', '#8a5a33', '#adb5bd', '#ffffff', '#495057'],
    draw: function (c, w, h) {
      var x = -w / 2, y = -h / 2;
      roomBox(c, w, h, '#fff4e6', '#d9c3a5');
      // 상부장
      c.fillStyle = '#c08a55'; c.fillRect(x + 8, y + 9, 60, 18);
      c.strokeStyle = '#8a5a33'; c.lineWidth = 1; c.strokeRect(x + 8, y + 9, 30, 18); c.strokeRect(x + 38, y + 9, 30, 18);
      // 냉장고
      c.fillStyle = '#f8f9fa'; rr(c, x + w - 30, y + 12, 22, h - 26, 3); c.fill();
      c.strokeStyle = '#ced4da'; c.beginPath(); c.moveTo(x + w - 30, y + 40); c.lineTo(x + w - 8, y + 40); c.stroke();
      c.fillStyle = '#adb5bd'; c.fillRect(x + w - 13, y + 22, 2, 10); c.fillRect(x + w - 13, y + 46, 2, 12);
      // 카운터
      c.fillStyle = '#8a5a33'; c.fillRect(x + 8, y + h * 0.56, w - 42, 6);
      c.fillStyle = '#c08a55'; c.fillRect(x + 8, y + h * 0.56 + 6, w - 42, h * 0.3);
      // 커피머신
      c.fillStyle = '#212529'; rr(c, x + 14, y + h * 0.56 - 24, 20, 24, 3); c.fill();
      c.fillStyle = '#fa5252'; c.beginPath(); c.arc(x + 29, y + h * 0.56 - 18, 1.8, 0, 6.3); c.fill();
      c.fillStyle = '#fff'; c.fillRect(x + 20, y + h * 0.56 - 8, 7, 8);
      // 머그컵들
      ['#ff8787', '#74c0fc', '#ffd43b'].forEach(function (col, i) {
        c.fillStyle = col; rr(c, x + 42 + i * 10, y + h * 0.56 - 9, 7, 9, 2); c.fill();
      });
      // 텅 빈 믹스커피 상자
      c.fillStyle = '#fff'; c.save(); c.translate(x + 50, y + 40); c.rotate(-0.06);
      c.fillRect(-16, -8, 32, 16); txt(c, '믹스커피', 0, -2.5, 6, '#c92a2a', 900); txt(c, '0개', 0, 4.5, 6.5, '#212529', 900);
      c.restore();
    },
  };
  ART.meeting = {
    colors: ['#dbe4ff', '#8a5a33', '#c08a55', '#495057', '#ffffff', '#a5d8ff'],
    draw: function (c, w, h) {
      var x = -w / 2, y = -h / 2;
      roomBox(c, w, h, '#e7ecf7', '#b8c2d6');
      // 스크린
      c.fillStyle = '#212529'; c.fillRect(-28, y + 10, 56, 30);
      c.fillStyle = '#e7f5ff'; c.fillRect(-25, y + 13, 50, 24);
      c.fillStyle = '#4dabf7'; [8, 14, 6, 18, 11].forEach(function (bh, i) { c.fillRect(-20 + i * 9, y + 33 - bh, 6, bh); });
      txt(c, '3분기 전략(안)', 0, y + 17, 5.5, '#212529', 800);
      // 테이블 + 의자
      c.fillStyle = '#495057';
      for (var i = 0; i < 4; i++) { rr(c, -38 + i * 22, y + h * 0.58, 10, 10, 3); c.fill(); }
      c.fillStyle = '#8a5a33'; c.beginPath(); c.ellipse(0, y + h * 0.74, w * 0.36, 11, 0, 0, 6.3); c.fill();
      c.fillStyle = '#c08a55'; c.beginPath(); c.ellipse(0, y + h * 0.72, w * 0.36, 10, 0, 0, 6.3); c.fill();
      c.fillStyle = '#fff'; c.fillRect(-20, y + h * 0.7, 9, 6); c.fillRect(8, y + h * 0.71, 9, 6);
      // 유리벽 + 회의중 표시
      c.fillStyle = 'rgba(165,216,255,.22)'; c.fillRect(x + 5, y + 5, w - 10, h - 10);
      c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x + 5, y + h * 0.45, w - 10, 6);
      c.fillStyle = '#e03131'; rr(c, x + w - 40, y + 9, 32, 12, 3); c.fill();
      txt(c, '회의중', x + w - 24, y + 15.4, 7, '#fff', 900);
    },
  };
  ART.elevator = {
    colors: ['#ced4da', '#adb5bd', '#868e96', '#f1f3f5', '#495057', '#ffd43b'],
    draw: function (c, w, h) {
      var x = -w / 2, y = -h / 2;
      shadow(c, true);
      c.fillStyle = '#868e96'; rr(c, x, y, w, h, 5); c.fill();
      shadow(c, false);
      // 층 표시
      c.fillStyle = '#111'; rr(c, -18, y + 5, 36, 13, 3); c.fill();
      txt(c, 'B1 ▼', 0, y + 12, 8.5, '#ffa94d', 900);
      // 문 두 짝
      var dy = y + 22, dh = h - 28, dw = (w - 30) / 2;
      [x + 8, x + 8 + dw + 2].forEach(function (dx) {
        var g = c.createLinearGradient(dx, 0, dx + dw, 0);
        g.addColorStop(0, '#adb5bd'); g.addColorStop(0.5, '#f1f3f5'); g.addColorStop(1, '#adb5bd');
        c.fillStyle = g; c.fillRect(dx, dy, dw, dh);
      });
      c.fillStyle = '#495057'; c.fillRect(x + 8 + dw, dy, 2, dh);
      // 버튼 패널
      var px = x + w - 17;
      c.fillStyle = '#495057'; rr(c, px, y + h * 0.42, 12, 30, 3); c.fill();
      c.fillStyle = '#f1f3f5'; c.beginPath(); c.arc(px + 6, y + h * 0.42 + 8, 3, 0, 6.3); c.fill();
      c.fillStyle = '#ffd43b'; c.fillRect(px + 1, y + h * 0.42 + 16, 10, 8);
      c.fillStyle = '#212529'; for (var i = 0; i < 3; i++) c.fillRect(px + 2 + i * 3.5, y + h * 0.42 + 16, 1.6, 8);
      txt(c, '고장', px + 6, y + h * 0.42 + 27.5, 5, '#fff', 900);
    },
  };

  // ------------------------------------------------------------------ 티어 5: 본사 빌딩
  ART.hq = {
    colors: ['#4dabf7', '#1c7ed6', '#a5d8ff', '#868e96', '#ced4da', '#ffd43b'],
    draw: function (c, w, h) {
      var x = -w / 2, y = -h / 2;
      // 옆 별관
      c.fillStyle = '#5c7cfa'; c.fillRect(x, y + h * 0.48, 30, h * 0.52);
      c.fillStyle = 'rgba(255,255,255,.35)';
      for (var a = 0; a < 7; a++) for (var b = 0; b < 2; b++) c.fillRect(x + 4 + b * 13, y + h * 0.5 + 4 + a * 12, 9, 7);
      // 본관
      var bx = x + 24, bw = w - 30, by = y + 26;
      var g = c.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, '#1c7ed6'); g.addColorStop(0.45, '#74c0fc'); g.addColorStop(1, '#1864ab');
      shadow(c, true);
      c.fillStyle = g; c.fillRect(bx, by, bw, h - 26);
      shadow(c, false);
      var seed = 3;
      function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
      for (var r = 0; r < 13; r++) for (var q = 0; q < 6; q++) {
        c.fillStyle = rnd() < 0.3 ? 'rgba(255,236,153,.95)' : 'rgba(255,255,255,.28)';
        c.fillRect(bx + 6 + q * ((bw - 12) / 6), by + 22 + r * 10.5, (bw - 12) / 6 - 3, 6.5);
      }
      // 옥상 간판
      c.fillStyle = '#212529'; rr(c, bx + 14, by - 4, bw - 28, 22, 3); c.fill();
      txt(c, '본 사', bx + bw / 2, by + 7.5, 13, '#ffd43b', 900);
      // 안테나
      c.strokeStyle = '#adb5bd'; c.lineWidth = 2; c.beginPath(); c.moveTo(bx + bw - 22, by - 4); c.lineTo(bx + bw - 22, y + 2); c.stroke();
      c.fillStyle = '#fa5252'; c.beginPath(); c.arc(bx + bw - 22, y + 3, 3, 0, 6.3); c.fill();
      // 입구
      c.fillStyle = '#343a40'; c.fillRect(bx + bw / 2 - 16, y + h - 18, 32, 18);
      c.fillStyle = '#a5d8ff'; c.fillRect(bx + bw / 2 - 13, y + h - 15, 12, 15); c.fillRect(bx + bw / 2 + 1, y + h - 15, 12, 15);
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
