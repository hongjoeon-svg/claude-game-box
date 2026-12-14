/* 화면 위 DOM UI: 코인 표시 */
var UI = (function () {
  var el = {};
  var shown = { coins: null };

  function init() {
    el.coins = document.getElementById('coins');
    el.sub = document.getElementById('subline');
  }

  function update() {
    var st = State.data;
    var c = Fmt.num(st.coins);
    if (c !== shown.coins) {
      shown.coins = c;
      el.coins.textContent = c;
      el.coins.classList.remove('bump'); void el.coins.offsetWidth; el.coins.classList.add('bump');
    }
    var sub = '갈아버린 물건 ' + Fmt.commas(st.shredded) + '개';
    if (sub !== shown.sub) { shown.sub = sub; el.sub.textContent = sub; }
  }

  return { init: init, update: update };
})();
