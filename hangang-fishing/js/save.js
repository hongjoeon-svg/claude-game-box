// 저장/불러오기 (localStorage) + 플레이어 진행 데이터
// 주소 뒤에 ?reset 을 붙이면 저장 데이터를 지우고 새로 시작합니다.

HG.save = {
  KEY: 'hangang-fishing-save',
  VERSION: 1,
  data: null,

  fresh() {
    return {
      v: this.VERSION,
      coins: CONFIG.economy.startCoins,
      upgrades: { castRange: 0, tensionLimit: 0, reelSpeed: 0, coolerCap: 0 },
      weapons: { owned: [], equipped: null },
      regions: ['hangang'], // 열린 지역 (4단계)
      basket: [],          // 아직 안 판 물고기 [{ id, kg, mult }]
      lastEscaped: [],     // 아이스박스가 넘쳐 놓친 물고기 (6단계: 광고 보고 되살리기)
      stats: {
        caught: 0,         // 누적 마릿수
        earned: 0,         // 누적 판매 코인
        best: {},          // 종별 최고 무게 { bungeo: 0.82 }
        count: {},         // 종별 누적 마릿수
      },
    };
  },

  load() {
    if (/[?&]reset\b/.test(location.search)) {
      this._remove();
      // 새로고침할 때마다 지워지지 않게 주소에서 ?reset 제거
      try { history.replaceState(null, '', location.pathname); } catch (e) { /* 무시 */ }
    }
    let d = null;
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw) d = JSON.parse(raw);
    } catch (e) { d = null; }
    // 빠진 필드는 기본값으로 채움 (버전이 올라가도 안 깨지게)
    const base = this.fresh();
    if (!d || typeof d !== 'object') d = base;
    d.upgrades = { ...base.upgrades, ...(d.upgrades || {}) };
    d.stats = { ...base.stats, ...(d.stats || {}) };
    d.stats.best = d.stats.best || {};
    d.stats.count = d.stats.count || {};
    d.weapons = { ...base.weapons, ...(d.weapons || {}) };
    d.weapons.owned = (d.weapons.owned || []).filter((id) => CONFIG.weapons[id]);
    if (!d.weapons.owned.includes(d.weapons.equipped)) d.weapons.equipped = d.weapons.owned[0] || null;
    if (!Array.isArray(d.regions) || !d.regions.length) d.regions = base.regions;
    if (!Array.isArray(d.lastEscaped)) d.lastEscaped = [];
    if (!Array.isArray(d.basket)) d.basket = [];
    d.basket = d.basket.filter((f) => CONFIG.fish[f.id]);
    if (typeof d.coins !== 'number') d.coins = base.coins;
    for (const k of Object.keys(d.upgrades)) {
      const up = CONFIG.upgrades[k];
      if (!up) delete d.upgrades[k];
      else d.upgrades[k] = HG.U.clamp(d.upgrades[k] | 0, 0, up.values.length - 1);
    }
    d.v = this.VERSION;
    this.data = d;
    return d;
  },

  persist() {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.data));
    } catch (e) { /* 저장 공간 없음/사생활 보호 모드: 이번 실행 동안만 유지 */ }
  },

  _remove() {
    try { localStorage.removeItem(this.KEY); } catch (e) { /* 무시 */ }
  },

  reset() {
    this._remove();
    this.data = this.fresh();
    this.persist();
  },
};

// 진행 데이터 계산/변경 도우미
HG.player = {
  get d() { return HG.save.data; },

  upgradeValue(key) {
    const up = CONFIG.upgrades[key];
    return up.values[this.d.upgrades[key]];
  },

  // 현재 낚싯대 수치
  rod() {
    return {
      castRange: this.upgradeValue('castRange'),
      tensionLimit: this.upgradeValue('tensionLimit'),
      reelSpeed: this.upgradeValue('reelSpeed'),
    };
  },

  // f.mult: 트릭샷 배수 (없으면 1)
  price(f) {
    const sp = CONFIG.fish[f.id];
    return Math.round((sp.basePrice + sp.pricePerKg * f.kg) * (f.mult || 1));
  },

  coolerCap() {
    return this.upgradeValue('coolerCap');
  },

  basketWeight() {
    return this.d.basket.reduce((a, f) => a + f.kg, 0);
  },

  // 아이스박스가 넘치면 무작위로 물고기가 탈출 → 탈출한 목록 반환
  resolveOverflow() {
    const cap = this.coolerCap();
    const escaped = [];
    while (this.basketWeight() > cap && this.d.basket.length) {
      const i = Math.floor(Math.random() * this.d.basket.length);
      escaped.push(this.d.basket.splice(i, 1)[0]);
    }
    if (escaped.length) {
      this.d.lastEscaped = escaped;
      HG.save.persist();
    }
    return escaped;
  },

  // ── 무기 ──
  weapon() {
    const id = this.d.weapons.equipped;
    return id ? { id, ...CONFIG.weapons[id] } : null;
  },

  weaponLocked(id) {
    const w = CONFIG.weapons[id];
    return !!(w.unlock && !this.d.regions.includes(w.unlock));
  },

  buyWeapon(id) {
    const w = CONFIG.weapons[id];
    if (this.d.weapons.owned.includes(id) || this.weaponLocked(id) || this.d.coins < w.price) return false;
    this.d.coins -= w.price;
    this.d.weapons.owned.push(id);
    this.d.weapons.equipped = id;
    HG.save.persist();
    return true;
  },

  equipWeapon(id) {
    if (!this.d.weapons.owned.includes(id)) return false;
    this.d.weapons.equipped = id;
    HG.save.persist();
    return true;
  },

  basketTotal() {
    return this.d.basket.reduce((a, f) => a + this.price(f), 0);
  },

  // 잡은 물고기 기록 → 최고 기록이면 true
  addCatch(f) {
    const st = this.d.stats;
    this.d.basket.push({ id: f.id, kg: f.kg, mult: f.mult || 1 });
    st.caught++;
    st.count[f.id] = (st.count[f.id] || 0) + 1;
    const isBest = !(st.best[f.id] >= f.kg);
    const isFirst = st.count[f.id] === 1;
    if (isBest) st.best[f.id] = f.kg;
    HG.save.persist();
    return { isBest, isFirst };
  },

  sellAll() {
    const total = this.basketTotal();
    this.d.coins += total;
    this.d.stats.earned += total;
    this.d.basket = [];
    HG.save.persist();
    return total;
  },

  nextCost(key) {
    const lv = this.d.upgrades[key];
    const up = CONFIG.upgrades[key];
    return lv < up.costs.length ? up.costs[lv] : null;
  },

  buyUpgrade(key) {
    const cost = this.nextCost(key);
    if (cost == null || this.d.coins < cost) return false;
    this.d.coins -= cost;
    this.d.upgrades[key]++;
    HG.save.persist();
    return true;
  },
};
