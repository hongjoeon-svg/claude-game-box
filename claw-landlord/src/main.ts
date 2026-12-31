// =====================================================================
//  뽑기방 건물주 — 진입점
//  1단계: 기계 1대 / 집게 조작 → 물리로 집기 → 배출구 → 코인
//  2단계: 업그레이드 상점, 인형 등급, 저장/불러오기, 광고 부스트 자리
//  3단계: 기계 추가, 자동 뽑기 알바, 오프라인 수익, "내 뽑기방" 화면
// =====================================================================
import './style.css';
import { CONFIG } from './config';
import { preloadSprites } from './assets';
import { Machine, MachineEvent } from './game/Machine';
import { MachineRenderer } from './render/MachineRenderer';
import { Effects } from './fx/Effects';
import { sfx } from './audio/Sfx';
import { haptic } from './platform/haptics';
import { Controls } from './ui/Controls';
import { Hud } from './ui/Hud';
import { mountDebugPanel } from './ui/DebugPanel';
import { Shop } from './ui/Shop';
import {
  clawStatsFor, upgradeCost, UpgradeId, UPGRADE_IDS, machineCost, albaCost, totalPerSec, offlineEarnings, tierMul,
} from './game/progress';
import { Arcade, ArcadeEvent } from './game/Arcade';
import { ArcadeRenderer, FLOOR_W, FLOOR_H, hitSlot, slotCenter, albaName, fmtRate } from './render/ArcadeRenderer';
import { FloorPanel } from './ui/FloorPanel';
import { format } from './ui/Hud';
import { loadGame, saveGame, resetGame, recordCatch } from './game/save';
import { adsEnabled, showRewardedAd } from './platform/ads';

// ---- 게임 진행 상태 (자동 저장됨) ----
const game = loadGame();

// ---- 가벼운 한국어 멘트 ----
const LINES = {
  empty: ['허공만 꽉!', '공기 한 줌 획득', '조준이 살짝…', '집게: 여기 아니야?'],
  slip: ['앗… 놓쳤다!', '손끝에서 툭…', '인형이 탈출했다', '집게야 힘 좀 내…', '아까비!!'],
  slipTop: ['꼭대기에서 덜컹…', '다 올라와 놓고?!'],
  slipCarry: ['거의 다 왔는데!!', '배출구 코앞에서…'],
  saved: ['휴… 버텼다!', '심장 떨어질 뻔', '제발제발제발'],
  win: ['득템!', '뽑았다!', '나이스 캐치!'],
  narrowWin: ['겨우 뽑았다!!', '아슬아슬 성공!', '기적의 집게!'],
  bonus: ['덤이다! 굴러 들어옴', '럭키! 떨어진 김에 쏙'],
  rare: ['✨희귀 득템!✨', '✨반짝반짝 희귀!✨'],
  legend: ['👑전설 강림!👑', '👑이게 뽑히네?!👑'],
  double: ['두 마리 동시!!', '원 플러스 원!'],
};
const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];

// ---- 초기화 ----
preloadSprites();
const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const machine = new Machine(clawStatsFor(game.upgrades));
const renderer = new MachineRenderer();
const fx = new Effects();
const controls = new Controls();
const hud = new Hud();
const shop = new Shop();
const arcade = new Arcade();
const arcadeRenderer = new ArcadeRenderer();
const floorFx = new Effects(); // 뽑기방 화면 전용 연출 (좌표계가 달라서 따로)
const floorPanel = new FloorPanel();
arcade.sync(game.machines, game.alba, game.upgrades.dollQuality);
hud.setCoins(game.coins, 'instant');
hud.setCaught(game.caught);

// ---- 화면: 'play' = 1호기 직접 플레이 / 'floor' = 내 뽑기방 ----
type View = 'play' | 'floor';
let view: View = 'play';
const appEl = document.getElementById('app')!;
const arcadeBtn = document.getElementById('arcadeBtn') as HTMLButtonElement;
const arcadeBadge = arcadeBtn.querySelector('.badge') as HTMLElement;
const rateText = document.getElementById('rateText')!;
let perSec = 0; // 알바 전체 초당 수익 (구매할 때마다 다시 계산)

// ---- 토스트 메시지 (상단에 잠깐) ----
const toastEl = document.getElementById('toast')!;
let toastTimer = 0;
function toast(msg: string, sec = 1.6): void {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), sec * 1000);
}

// ---- 저장 ----
let resetting = false;
function save(): void {
  if (!resetting) saveGame(game);
}
// 백그라운드에서는 자동 저장 안 함 → lastSeen 이 "떠난 시각"으로 남아 오프라인 수익 계산이 맞음
setInterval(() => {
  if (!document.hidden) save();
}, CONFIG.save.autosaveSeconds * 1000);
window.addEventListener('pagehide', save);

/** 코인 변경은 전부 여기로 → HUD·상점·뽑기방 패널 갱신 */
function addCoins(n: number, mode: 'pop' | 'quiet' = 'pop'): void {
  game.coins += n;
  if (n > 0) game.totalEarned += n;
  hud.setCoins(game.coins, mode);
  refreshUi();
}

/** 살 수 있는 기계/알바가 있는지 (뽑기방 버튼 ! 표시) */
function arcadeAffordable(): boolean {
  const mc = machineCost(game.machines + 1);
  if (mc !== null && mc <= game.coins) return true;
  for (let k = 2; k <= game.machines; k++) {
    const c = albaCost(k, game.alba[k - 1]);
    if (c !== null && c <= game.coins) return true;
  }
  return false;
}

function recomputeRate(): void {
  perSec = totalPerSec(game.machines, game.alba, game.upgrades.dollQuality);
  arcade.sync(game.machines, game.alba, game.upgrades.dollQuality);
}

function refreshUi(): void {
  shop.update(game);
  floorPanel.update(game, perSec);
  arcadeBadge.hidden = view === 'floor' || !arcadeAffordable();
  rateText.textContent = view === 'play' && perSec > 0 ? `+${fmtRate(perSec)}/초` : '';
}

// ---- 상점 ----
/** 구매 — 상점과 뽑기방 패널이 같이 씀. id: "up:clawPower" / "machine" / "alba:3" */
function buy(id: string): boolean {
  if (id.startsWith('up:')) {
    const up = id.slice(3) as UpgradeId;
    if (!UPGRADE_IDS.includes(up)) return false;
    const cost = upgradeCost(up, game.upgrades[up]);
    if (cost === null || game.coins < cost) return false;
    game.upgrades[up] += 1;
    machine.setStats(clawStatsFor(game.upgrades));
    if (up === 'dollQuality') recomputeRate(); // 알바 기계 인형도 좋아짐
    addCoins(-cost);
    if (up === 'clawSize' && !machine.isIdle) toast('집게 크기는 이번 판이 끝나면 바뀌어요');
    if (up === 'clawSize' && game.upgrades.clawSize === CONFIG.upgrades.clawSize.doubleGrabLevel) {
      toast('🦀 이제 두 마리 동시 잡기가 가능해요!', 2.4);
    }
  } else if (id === 'machine') {
    const k = game.machines + 1;
    const cost = machineCost(k);
    if (cost === null || game.coins < cost) return false;
    game.machines = k;
    recomputeRate();
    addCoins(-cost);
    floorPanel.select(k - 1);
    const c = slotCenter(k - 1);
    floorFx.confetti(c.x, c.y, 40);
    floorFx.floatText(c.x, c.y - 10, `${k}호기 입고!`, '#ffe14d', 20);
    if (k === CONFIG.arcade.maxMachines) {
      floorFx.showBanner('🏢 뽑기방 만석!', '건물주 엔딩은 곧 공개…', '#ffd23f', 3);
      sfx.legendWin();
    } else {
      toast(`🎰 ${k}호기 입고! 알바를 고용하면 자동으로 뽑아요`, 2.4);
    }
  } else if (id.startsWith('alba:')) {
    const k = Number(id.slice(5));
    if (!(k >= 2 && k <= game.machines)) return false;
    const lv = game.alba[k - 1];
    const cost = albaCost(k, lv);
    if (cost === null || game.coins < cost) return false;
    game.alba[k - 1] = lv + 1;
    recomputeRate();
    addCoins(-cost);
    const c = slotCenter(k - 1);
    floorFx.stars(c.x, c.y, 8);
    if (lv === 0) {
      floorFx.floatText(c.x, c.y - 10, `${albaName(k)} 출근!`, '#7ee0ff', 18);
      toast(`🧑‍🔧 알바 ${albaName(k)} 출근! ${k}호기가 알아서 뽑아요`, 2.2);
    } else {
      floorFx.floatText(c.x, c.y - 10, `Lv.${lv + 1}!`, '#7ee0ff', 20);
    }
  } else {
    return false;
  }
  sfx.buy();
  haptic('medium');
  save();
  return true;
}
shop.onBuy = buy;
floorPanel.onAction = (act) => {
  sfx.unlock();
  if (act === 'play') setView('play');
  else buy(act);
};
/** 레버/뽑기 버튼은 1호기 화면 + 상점 닫힘 + 집게 대기 중일 때만 */
function syncControls(): void {
  controls.setEnabled(view === 'play' && !shop.isOpen && machine.isIdle);
}
shop.onOpenChange = () => {
  sfx.button();
  syncControls();
};

function setView(v: View): void {
  if (view === v) return;
  view = v;
  appEl.classList.toggle('floor-view', v === 'floor');
  arcadeBtn.classList.toggle('on', v === 'floor');
  (arcadeBtn.querySelector('.lbl') as HTMLElement).textContent = v === 'floor' ? '🕹️ 1호기로' : '🏢 뽑기방';
  if (v === 'floor') floorPanel.select(-1);
  sfx.button();
  syncControls();
  refreshUi();
}
arcadeBtn.addEventListener('click', () => {
  sfx.unlock();
  setView(view === 'play' ? 'floor' : 'play');
});

// 뽑기방 화면에서 기계 누르기
let floorXf = { scale: 1, ox: 0, oy: 0 }; // 그릴 때 쓴 변환 (터치 좌표 → 뽑기방 좌표)
canvas.addEventListener('pointerdown', (e) => {
  if (view !== 'floor') return;
  sfx.unlock();
  const r = canvas.getBoundingClientRect();
  const px = (e.clientX - r.left) * dpr;
  const py = (e.clientY - r.top) * dpr;
  const i = hitSlot((px - floorXf.ox) / floorXf.scale, (py - floorXf.oy) / floorXf.scale);
  floorPanel.select(i === floorPanel.selected ? -1 : i);
  if (i >= 0) sfx.button();
  refreshUi();
});
shop.onReset = () => {
  // 저장이 다시 덮어쓰지 않도록 저장을 막고 새로고침
  resetting = true;
  resetGame();
  location.reload();
};

// ---- 광고 부스트 (광고 끄면 버튼 숨김) ----
const boostBtn = document.getElementById('boostBtn') as HTMLButtonElement;
boostBtn.hidden = !adsEnabled();
const boostActive = () => Date.now() < game.boostUntil;
boostBtn.addEventListener('click', async () => {
  if (boostActive()) return;
  sfx.unlock();
  boostBtn.disabled = true;
  const ok = await showRewardedAd('coin_boost');
  boostBtn.disabled = false;
  if (!ok) return;
  game.boostUntil = Date.now() + CONFIG.ads.boostSeconds * 1000;
  sfx.boost();
  toast(`🔥 ${CONFIG.ads.boostSeconds / 60}분 동안 코인 ${CONFIG.ads.boostMultiplier}배!`);
  save();
  updateBoostUi();
});
let lastBoostLabel = '';
function updateBoostUi(): void {
  const active = boostActive();
  hud.setBoost(active);
  let label: string;
  if (active) {
    const left = Math.ceil((game.boostUntil - Date.now()) / 1000);
    label = `🔥 ${CONFIG.ads.boostMultiplier}배 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  } else {
    label = `📺 코인 ${CONFIG.ads.boostMultiplier}배`;
  }
  if (label !== lastBoostLabel) {
    boostBtn.textContent = label;
    boostBtn.classList.toggle('active', active);
    lastBoostLabel = label;
  }
}
updateBoostUi();

const debug = new URLSearchParams(location.search).has('debug');
if (debug) {
  mountDebugPanel(
    (on) => (renderer.debug = on),
    () => machine.setStats(clawStatsFor(game.upgrades)), // 슬라이더 값 즉시 반영
    (n) => addCoins(n),
  );
  (window as unknown as { __game: unknown }).__game = {
    machine, game, controls, CONFIG, shop, addCoins, arcade, recomputeRate, setView, checkOffline,
    getView: () => view, getPerSec: () => perSec,
  };
}

controls.onFirstTouch = () => sfx.unlock();
controls.onDrop = () => {
  if (shop.isOpen || view !== 'play') return;
  if (machine.drop()) {
    haptic('light');
    controls.setEnabled(false);
  }
};
hud.onMuteToggle = (m) => sfx.setMuted(m);

// 이번 판에 아슬아슬한 순간이 있었는지 (성공 멘트 고르기용)
let hadWobble = false;

// ---- 기계 이벤트 → 소리·연출·코인 ----
machine.onEvent = (e: MachineEvent) => {
  switch (e.type) {
    case 'descend':
      hadWobble = false;
      sfx.descend();
      break;
    case 'touch':
      sfx.touch();
      break;
    case 'close':
      sfx.clunk();
      fx.shake(CONFIG.fx.shakeOnGrab);
      haptic('medium');
      break;
    case 'grab':
      for (const d of e.dolls) fx.stars(d.body.position.x, d.body.position.y - d.radius, 4);
      if (e.dolls.length > 1) fx.floatText(machine.headX, machine.headY + 90, pick(LINES.double), '#ffe14d', 20);
      break;
    case 'empty':
      fx.floatText(machine.headX, machine.headY + 40, pick(LINES.empty), '#cfd6ff', 18);
      sfx.miss();
      break;
    case 'wobble':
      hadWobble = true;
      sfx.creak();
      haptic('light');
      break;
    case 'saved':
      fx.floatText(machine.headX, machine.headY + 70, pick(LINES.saved), '#7ee0ff', 18);
      sfx.saved();
      break;
    case 'slip': {
      fx.puff(e.x, e.y);
      sfx.slip();
      if (e.x < machine.partitionX + 6) {
        // 배출구 위에서 빠짐 → 어차피 들어감. 실패 멘트 대신 두근두근
        fx.floatText(e.x + 30, e.y, '어? 어?!', '#ffffff', 18);
        break;
      }
      const lines = e.phase === 'top' ? LINES.slipTop : e.phase === 'carry' ? LINES.slipCarry : LINES.slip;
      fx.showBanner(pick(lines), '', '#ff8fb1', 1.3);
      fx.shake(CONFIG.fx.shakeOnDrop);
      haptic('fail');
      break;
    }
    case 'topStop':
      sfx.topStop();
      fx.shake(1);
      break;
    case 'release':
      break;
    case 'collected': {
      const grade = CONFIG.grades[e.doll.grade];
      const boost = boostActive() ? CONFIG.ads.boostMultiplier : 1;
      const value = Math.round(e.doll.def.value * grade.valueMul * boost);
      addCoins(value);
      game.caught += 1;
      recordCatch(game, e.doll.def.id, e.doll.grade);
      hud.setCaught(game.caught);

      const isRare = e.doll.grade === 'rare';
      const isLegend = e.doll.grade === 'legend';
      let title = e.bonus ? pick(LINES.bonus) : hadWobble ? pick(LINES.narrowWin) : pick(LINES.win);
      if (isRare) title = pick(LINES.rare);
      if (isLegend) title = pick(LINES.legend);
      const gradeTag = e.doll.grade === 'common' ? '' : `[${grade.label}] `;
      fx.showBanner(title, `${gradeTag}${e.doll.def.name} · "${pick(e.doll.def.quips)}"`, isLegend ? '#ffd23f' : isRare ? '#9fe3ff' : '#ffe14d', isLegend ? 2.6 : 1.8);
      fx.floatText(e.x + 20, e.y - 40, `+${value}`, '#ffe14d', isLegend ? 34 : isRare ? 30 : 26);
      fx.coins(e.x, e.y - 10, isLegend ? 40 : isRare ? 22 : 12);
      fx.confetti(machine.W / 2, 150, isLegend ? 90 : isRare ? 55 : 36);
      fx.shake(CONFIG.fx.shakeOnWin * (isLegend ? 1.8 : 1));
      sfx.win();
      if (isRare) sfx.rareWin();
      if (isLegend) sfx.legendWin();
      setTimeout(() => sfx.coin(), 380);
      haptic(isLegend ? 'heavy' : 'success');
      save();
      break;
    }
    case 'idle':
      syncControls();
      break;
  }
};

// ---- 알바 기계 이벤트 → 코인 (뽑기방 화면에서만 연출) ----
arcade.onEvent = (e: ArcadeEvent) => {
  const c = slotCenter(e.k - 1);
  if (e.type === 'miss') {
    if (view === 'floor' && Math.random() < 0.35) floorFx.floatText(c.x, c.y + 28, '앗!', '#cfd6ff', 13);
    return;
  }
  const boost = boostActive() ? CONFIG.ads.boostMultiplier : 1;
  const value = Math.max(1, Math.round(e.doll.value * CONFIG.grades[e.grade].valueMul * tierMul(e.k) * boost));
  game.autoEarned += value;
  addCoins(value, 'quiet');
  if (view !== 'floor') return;
  const big = e.grade !== 'common';
  floorFx.floatText(c.x, c.y - 6, `${e.grade === 'legend' ? '👑' : e.grade === 'rare' ? '✨' : ''}+${format(value)}`, big ? '#9fe3ff' : '#ffe14d', big ? 18 : 15);
  floorFx.coins(c.x - 34, c.y + 30, big ? 8 : 3);
  sfx.autoCoin(big);
};

// ---- 오프라인 수익 ----
const offlinePop = document.getElementById('offlinePop')!;
const offlineAdBtn = document.getElementById('offlineAd') as HTMLButtonElement;
let offlinePending = 0; // 팝업에 표시 중인 금액 (이미 지급됨, 광고 보면 추가 지급)

function fmtDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}시간 ${m}분`;
  if (m > 0) return `${m}분`;
  return `${Math.floor(sec)}초`;
}

/** 떠나 있던 시간만큼 알바 수익 지급. 길면 팝업, 짧으면 조용히 */
function checkOffline(awaySec: number): void {
  if (perSec <= 0 || awaySec <= 1) return;
  const { seconds, coins } = offlineEarnings(awaySec, perSec);
  if (coins <= 0) return;
  // 먼저 지급해 두고(팝업 중 앱이 꺼져도 안전) 팝업은 보여주기만
  game.coins += coins;
  game.totalEarned += coins;
  game.autoEarned += coins;
  save();
  if (awaySec < CONFIG.offline.minSeconds) {
    addCoins(0, 'quiet');
    return;
  }
  offlinePending = coins;
  const capped = awaySec > CONFIG.offline.maxHours * 3600;
  document.getElementById('offlineSub')!.textContent = `알바들이 ${fmtDuration(seconds)} 동안 열일했어요${capped ? ' (최대치!)' : ''}`;
  document.getElementById('offlineCoins')!.textContent = format(coins);
  document.getElementById('offlineNote')!.textContent =
    `최대 ${CONFIG.offline.maxHours}시간까지 쌓여요 · 켜 둘 때의 ${Math.round(CONFIG.offline.efficiency * 100)}%`;
  offlineAdBtn.hidden = !adsEnabled();
  offlineAdBtn.textContent = `📺 광고 보고 ${CONFIG.offline.adMultiplier}배 받기`;
  offlinePop.hidden = false;
  controls.setEnabled(false);
}
function closeOffline(): void {
  offlinePop.hidden = true;
  offlinePending = 0;
  sfx.coin();
  haptic('success');
  addCoins(0, 'pop');
  syncControls();
}
document.getElementById('offlineTake')!.addEventListener('click', () => {
  sfx.unlock();
  closeOffline();
});
offlineAdBtn.addEventListener('click', async () => {
  sfx.unlock();
  offlineAdBtn.disabled = true;
  const ok = await showRewardedAd('offline_double');
  offlineAdBtn.disabled = false;
  if (ok && offlinePending > 0) {
    const extra = offlinePending * (CONFIG.offline.adMultiplier - 1);
    game.autoEarned += extra;
    game.coins += extra;
    game.totalEarned += extra;
    sfx.boost();
    toast(`📺 ${CONFIG.offline.adMultiplier}배! +${format(extra)} 추가`);
    save();
  }
  closeOffline();
});

// ---- 캔버스 크기 (레티나 대응) ----
let dpr = 1;
function resize(): void {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  const r = canvas.getBoundingClientRect();
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
}
new ResizeObserver(resize).observe(canvas);
resize();

// ---- 메인 루프: 물리는 60Hz 고정 스텝, 그리기는 화면 주사율대로 ----
const STEP_MS = 1000 / 60;
let acc = 0;
let last = performance.now();
let prevCable = machine.cableLen;
let prevTrolley = machine.trolleyX;

function frame(now: number): void {
  const dtMs = Math.min(100, now - last); // 탭 전환 후 폭주 방지
  last = now;
  acc += dtMs;

  machine.moveInput = view === 'play' ? controls.value : 0;
  let steps = 0;
  while (acc >= STEP_MS && steps < 5) {
    machine.step();
    acc -= STEP_MS;
    steps++;
  }
  if (steps === 5) acc = 0;

  const dt = dtMs / 1000;
  // 모터 소리: 집게가 움직이는 만큼
  const moving = Math.abs(machine.cableLen - prevCable) + Math.abs(machine.trolleyX - prevTrolley);
  sfx.motor(Math.min(1, moving / (dt * 140 + 0.0001)), machine.cableLen > prevCable ? 0.6 : 1);
  prevCable = machine.cableLen;
  prevTrolley = machine.trolleyX;

  arcade.update(dt);
  fx.update(dt);
  floorFx.update(dt);
  hud.update(dt);
  updateBoostUi();

  // 그리기: 캐비닛이 화면에 꽉 차게 (비율 유지)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (view === 'play') {
    const scale = Math.min(canvas.width / renderer.viewW, canvas.height / renderer.viewH);
    const ox = (canvas.width - renderer.viewW * scale) / 2;
    const oy = (canvas.height - renderer.viewH * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    renderer.draw(ctx, machine, fx, dt, '뽑기방 1호기');
  } else {
    // 뽑기방: 기계 12자리가 화면에 꽉 차게
    const scale = Math.min(canvas.width / FLOOR_W, canvas.height / FLOOR_H);
    const ox = (canvas.width - FLOOR_W * scale) / 2;
    const oy = (canvas.height - FLOOR_H * scale) / 2;
    floorXf = { scale, ox, oy };
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    const range = machine.maxX - machine.minX;
    arcadeRenderer.draw(ctx, arcade, {
      machines: game.machines,
      alba: game.alba,
      nextCost: machineCost(game.machines + 1),
      coins: game.coins,
      perSec,
      selected: floorPanel.selected,
      playerClawX: range > 0 ? (machine.trolleyX - machine.minX) / range : 0,
    }, floorFx, dt);
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 앱이 백그라운드로 가면 소리 끄고 저장 → 돌아오면 비운 시간만큼 오프라인 수익
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    sfx.motor(0);
    hiddenAt = Date.now();
    save();
  } else if (hiddenAt > 0) {
    const away = (Date.now() - hiddenAt) / 1000;
    hiddenAt = 0;
    checkOffline(away);
  }
});

// ---- 시작: 처음 화면 갱신 + 지난번 종료 이후 오프라인 수익 ----
recomputeRate();
refreshUi();
checkOffline((Date.now() - game.lastSeen) / 1000);
