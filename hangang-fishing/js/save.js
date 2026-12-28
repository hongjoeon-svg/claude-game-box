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
      regions: ['hangang'], // 열린 지역
      region: 'hangang',    // 지금 낚시하는 지역
      bosses: [],           // 쓰러뜨린 보스 id
      ending: false,        // 엔딩 봤는지
      dexClaimed: [],       // 받은 도감 보상 ('hangang', 'rare', 'golden' …)
      tut: {},              // 튜토리얼 단계별 완료 { cast: true, … }
      sound: true,          // 효과음 켜짐
      basket: [],          // 아직 안 판 물고기 [{ id, kg, mult }]
      iap: {},             // 산 상품 { removeAds: true, starterPack: true }
      lastEscaped: [],     // 아이스박스가 넘쳐 놓친 물고기 (6단계: 광고 보고 되살리기)
      stats: {
        caught: 0,         // 누적 마릿수
        earned: 0,         // 누적 판매 코인
        best: {},          // 종별 최고 무게 { bungeo: 0.82 }
        count: {},         // 종별 누적 마릿수
        regionCount: {},   // 지역별 누적 마릿수 (보스 도전 조건)
        variants: {},      // 종별 변종 마릿수 { bungeo: { normal: 3, golden: 1 } }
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
    d.stats.regionCount = d.stats.regionCount || {};
    d.stats.variants = d.stats.variants || {};
    // 예전 저장(변종 기록 전): 잡은 종은 일반 변종으로 기록
    for (const id of Object.keys(d.stats.count)) {
      if (!d.stats.variants[id] && CONFIG.fish[id]) d.stats.variants[id] = { normal: d.stats.count[id] };
    }
    if (!Array.isArray(d.dexClaimed)) d.dexClaimed = [];
    if (!d.iap || typeof d.iap !== 'object') d.iap = {};
    if (!d.tut || typeof d.tut !== 'object') d.tut = {};
    // 이미 진행한 저장이면 기본 튜토리얼은 건너뜀
    if (d.stats.caught > 0) Object.assign(d.tut, { cast: true, bite: true, reel: true });
    d.sound = d.sound !== false;
    d.weapons = { ...base.weapons, ...(d.weapons || {}) };
    d.weapons.owned = (d.weapons.owned || []).filter((id) => CONFIG.weapons[id]);
    if (!d.weapons.owned.includes(d.weapons.equipped)) d.weapons.equipped = d.weapons.owned[0] || null;
    const regionIds = CONFIG.regions.map((r) => r.id);
    if (!Array.isArray(d.regions)) d.regions = [];
    d.regions = d.regions.filter((id) => regionIds.includes(id));
    if (!d.regions.length) d.regions = base.regions;
    if (!d.regions.includes(d.region)) d.region = d.regions[0];
    if (!Array.isArray(d.bosses)) d.bosses = [];
    d.bosses = d.bosses.filter((id) => CONFIG.bosses[id]);
    d.ending = !!d.ending;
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
    const vm = (CONFIG.variants[f.v] || CONFIG.variants.normal).priceMul;
    return Math.round((sp.basePrice + sp.pricePerKg * f.kg) * (f.mult || 1) * vm);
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

  // 넘쳐서 놓친 물고기를 아이스박스로 되돌림 (광고 보상)
  reviveEscaped() {
    const n = this.d.lastEscaped.length;
    this.d.basket.push(...this.d.lastEscaped);
    this.d.lastEscaped = [];
    HG.save.persist();
    return n;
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

  // ── 지역/보스 ──
  region() {
    return CONFIG.regions.find((r) => r.id === this.d.region) || CONFIG.regions[0];
  },

  regionCount(id) {
    return this.d.stats.regionCount[id || this.d.region] || 0;
  },

  bossBeaten(regionId) {
    const r = CONFIG.regions.find((x) => x.id === regionId);
    return !!r && this.d.bosses.includes(r.boss);
  },

  // 보스 도전 가능? (이 지역에서 bossUnlock 마리 이상)
  bossReady() {
    const r = this.region();
    return this.regionCount(r.id) >= r.bossUnlock;
  },

  travel(id) {
    if (!this.d.regions.includes(id)) return false;
    this.d.region = id;
    HG.save.persist();
    return true;
  },

  // 보스 격파 → 보상 + 다음 지역 해금. 새로 열린 지역(없으면 null) 반환
  beatBoss(bossId, rewardMul = 1) {
    const b = CONFIG.bosses[bossId];
    const first = !this.d.bosses.includes(bossId);
    const reward = Math.round(b.reward * rewardMul);
    this.d.coins += reward;
    this.d.stats.earned += reward;
    if (first) this.d.bosses.push(bossId);
    const idx = CONFIG.regions.findIndex((r) => r.id === b.region);
    const next = CONFIG.regions[idx + 1];
    let unlocked = null;
    if (next && !this.d.regions.includes(next.id)) {
      this.d.regions.push(next.id);
      unlocked = next;
    }
    HG.save.persist();
    return { first, unlocked, reward };
  },

  // 잡은 물고기 기록 → 최고 기록이면 true
  addCatch(f) {
    const st = this.d.stats;
    st.regionCount[this.d.region] = (st.regionCount[this.d.region] || 0) + 1;
    this.d.basket.push({ id: f.id, kg: f.kg, mult: f.mult || 1, v: f.v || 'normal' });
    const vs = st.variants[f.id] || (st.variants[f.id] = {});
    const v = f.v || 'normal';
    const isNewVariant = !vs[v];
    vs[v] = (vs[v] || 0) + 1;
    st.caught++;
    st.count[f.id] = (st.count[f.id] || 0) + 1;
    const isBest = !(st.best[f.id] >= f.kg);
    const isFirst = st.count[f.id] === 1;
    if (isBest) st.best[f.id] = f.kg;
    HG.save.persist();
    return { isBest, isFirst, isNewVariant };
  },

  sellAll(mul = 1) {
    const total = Math.round(this.basketTotal() * mul);
    this.d.coins += total;
    this.d.stats.earned += total;
    this.d.basket = [];
    HG.save.persist();
    return total;
  },

  // ── 도감 ──
  hasVariant(id, v) {
    const vs = this.d.stats.variants[id];
    return !!(vs && vs[v]);
  },

  caughtSpecies(id) {
    return !!this.d.stats.count[id];
  },

  // 받을 수 있는 도감 보상 목록 [{ key, label, reward, done, claimed }]
  dexGoals() {
    const D = CONFIG.dex;
    const all = Object.keys(CONFIG.fish);
    const goals = CONFIG.regions.map((r) => ({
      key: r.id, label: `${r.name} 완성`, reward: D.regionReward[r.id] || 0,
      have: r.fish.filter((id) => this.caughtSpecies(id)).length, need: r.fish.length,
    }));
    goals.push({ key: 'rare', label: '💎 희귀 변종 전부', reward: D.rareReward,
      have: all.filter((id) => this.hasVariant(id, 'rare')).length, need: all.length });
    goals.push({ key: 'golden', label: '✨ 황금 변종 전부', reward: D.goldenReward,
      have: all.filter((id) => this.hasVariant(id, 'golden')).length, need: all.length });
    for (const g of goals) {
      g.done = g.have >= g.need;
      g.claimed = this.d.dexClaimed.includes(g.key);
    }
    return goals;
  },

  claimDex(key) {
    const g = this.dexGoals().find((x) => x.key === key);
    if (!g || !g.done || g.claimed) return 0;
    this.d.dexClaimed.push(key);
    this.d.coins += g.reward;
    this.d.stats.earned += g.reward;
    HG.save.persist();
    return g.reward;
  },

  // ── 튜토리얼 ──
  tutDone(k) {
    return !!this.d.tut[k];
  },

  tutMark(k) {
    if (this.d.tut[k]) return;
    this.d.tut[k] = true;
    HG.save.persist();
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
