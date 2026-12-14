/* 게임 진행 상태 */
var State = (function () {
  function fresh() {
    return {
      coins: 0,
      totalEarned: 0,     // 이번 회사에서 번 총 코인
      shredded: 0,        // 갈아버린 물건 수
    };
  }
  var api = { data: fresh(), fresh: fresh };
  return api;
})();
