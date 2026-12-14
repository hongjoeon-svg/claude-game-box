/* 회사 테마: 퇴사할 때마다 다음 회사로 (색감 + 물건 이름) */
var Theme = (function () {
  function quits() { var m = State.data.meta; return (m && m.quits) || 0; }
  function idx() { return quits() % CONFIG.themes.length; }
  function cur() { return CONFIG.themes[idx()]; }
  function next() { return CONFIG.themes[(quits() + 1) % CONFIG.themes.length]; }
  function round(q) { return Math.floor((q == null ? quits() : q) / CONFIG.themes.length) + 1; }
  function over(def) { return cur().items[def.id] || {}; }
  function name(def) { return over(def).name || def.name; }
  function flavor(def) { return over(def).flavor || def.flavor; }
  function company(th, q) {
    th = th || cur();
    var r = round(q);
    return th.company + (r > 1 ? ' (' + r + '회차)' : '');
  }
  function pal() { return cur().pal; }
  return { cur: cur, next: next, name: name, flavor: flavor, company: company, pal: pal, round: round, idx: idx };
})();
