/* 숫자·시간 표기 (한국식 만/억/조/경 단위) */
var Fmt = (function () {
  var UNITS = ['', '만', '억', '조', '경', '해', '자', '양', '구', '간', '정', '재', '극',
    '항하사', '아승기', '나유타', '불가사의', '무량대수'];

  function commas(n) {
    return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // 1,234 / 1.23만 / 12.3만 / 123만 / 1234만 / 1.23억 ...
  function num(n) {
    if (n !== n) return '0';
    if (!isFinite(n)) return '∞';
    var neg = n < 0;
    n = Math.abs(n);
    var out;
    if (n < 10000) {
      out = n < 10 && n % 1 !== 0 ? (Math.floor(n * 10) / 10).toString() : commas(n);
    } else {
      var idx = Math.floor(Math.log10(n) / 4);
      if (idx >= UNITS.length) {
        out = n.toExponential(2).replace('e+', 'e');
      } else {
        var v = n / Math.pow(10, idx * 4);
        if (v >= 9999.5) { idx++; v /= 10000; }
        var d = v >= 100 ? 0 : v >= 10 ? 1 : 2;
        var p = Math.pow(10, d);
        var s = (Math.floor(v * p) / p).toFixed(d);
        if (d > 0) s = s.replace(/\.?0+$/, '');
        out = s + UNITS[idx];
      }
    }
    return (neg ? '-' : '') + out;
  }

  // 초 → "3시간 12분" / "4분 5초" / "12초"
  function time(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return h + '시간' + (m ? ' ' + m + '분' : '');
    if (m > 0) return m + '분' + (s ? ' ' + s + '초' : '');
    return s + '초';
  }

  // 0:00 형태 (부스트 남은 시간 등)
  function clock(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  return { num: num, time: time, clock: clock, commas: commas, UNITS: UNITS };
})();

if (typeof module !== 'undefined') module.exports = Fmt;
