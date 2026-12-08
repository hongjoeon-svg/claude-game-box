// 1단계 디버그 페이지: 코어 로직을 손으로 만져보기 위한 임시 UI (2단계에서 Phaser 화면으로 대체)
import {
  CATEGORIES, CATEGORY_LABEL, GRADE_FPS, GRADE_LABEL, checkBuild, computePerf, evaluateSale, fairPrice,
  formatWon, generateRequest, isPartUnlocked, loadDefaultCatalog, solveCheapest, targetRatio, unlockedFilter,
  wholesaleCost, createEntitlements, formatStorage,
  type Build, type CustomerRequest, type Part, type Target,
} from '../core';

const cat = loadDefaultCatalog();
const ent = createEntitlements('paid');
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let request: CustomerRequest | null = null;
let build: Build = {};

const repInput = $<HTMLInputElement>('rep');
const seedInput = $<HTMLInputElement>('seed');
const unlockedOnly = $<HTMLInputElement>('unlockedOnly');
const archSelect = $<HTMLSelectElement>('arch');
const priceInput = $<HTMLInputElement>('price');

const rep = () => Number(repInput.value) || 0;

// ── 손님 유형 선택 ──
archSelect.innerHTML = `<option value="">🎲 랜덤 손님 (평판 기준)</option>` +
  cat.archetypes.map((a) => `<option value="${a.id}">${a.name} (평판 ${a.minRep}+)</option>`).join('');

$('newCustomer').onclick = () => {
  const archetypeId = archSelect.value || undefined;
  try {
    request = generateRequest(cat, { seed: Number(seedInput.value), reputation: rep(), archetypeId, entitlements: ent });
  } catch (e) {
    alert(String(e));
    return;
  }
  seedInput.value = String(Number(seedInput.value) + 1);
  build = request.existing ? { ...request.existing } : {};
  priceInput.value = '';
  $('result').innerHTML = '';
  renderAll();
};

$('fillBest').onclick = () => {
  if (!request) return;
  const sol = solveCheapest(cat, {
    targets: request.targets, prefs: request.prefs,
    filter: unlockedOnly.checked ? unlockedFilter(rep(), ent) : undefined,
    locked: request.locked, existing: request.existing,
  });
  if (!sol) return alert('이 부품 목록으론 풀 수 없어요');
  build = { ...sol.build };
  renderAll();
};

$('fillQuote').onclick = () => {
  if (!request?.quote) return;
  build = {};
  for (const id of request.quote.partIds) {
    const p = cat.byId.get(id)!;
    (build as Record<string, Part>)[p.category] = p;
  }
  renderAll();
};

$('clear').onclick = () => {
  build = request?.existing ? { ...request.existing } : {};
  renderAll();
};

unlockedOnly.onchange = () => renderSlots();
repInput.onchange = () => renderSlots();

$('sell').onclick = () => {
  if (!request) return alert('먼저 손님을 입장시켜 주세요');
  const price = Number(priceInput.value) || fairPrice(build, request);
  priceInput.value = String(price);
  const r = evaluateSale(cat, { request, build, price });
  const outcomeText: Record<string, string> = {
    sold: '✅ 판매 성공', boot_fail: '💥 부팅 실패', refused_price: '🙅 예산 초과로 거절',
    refused_perf: '🙅 성능 부족으로 거절', refused_unhappy: '😕 마음에 안 들어 거절', invalid_locked: '⛔ 바꾸면 안 되는 부품을 건드림',
  };
  const stars = '★'.repeat(Math.floor(r.stars)) + (r.stars % 1 ? '½' : '') ;
  $('result').innerHTML = `
    <div><b>${outcomeText[r.outcome]}</b> ${r.stars ? `<span class="stars">${stars}</span> <span class="muted">${r.stars}점</span>` : ''}</div>
    ${r.feedback.map((f) => `<div class="bubble" style="background:${f.positive ? '#e9f7ef' : '#fdeceb'};border-color:${f.positive ? '#bfe5cf' : '#f3c6c1'}">${f.text}</div>`).join('')}
    <table style="margin-top:6px">
      <tr><td>성능 만족</td><td>${pct(r.perfFit)}</td></tr>
      <tr><td>가격 만족</td><td>${pct(r.priceFit)}</td></tr>
      <tr><td>취향 만족</td><td>${pct(r.prefFit)}</td></tr>
      <tr><td>매출 (×${request.quantity})</td><td>${formatWon(r.revenue)}</td></tr>
      <tr><td><b>이익</b></td><td><b style="color:${r.profit >= 0 ? 'var(--ok)' : 'var(--bad)'}">${formatWon(r.profit)}</b></td></tr>
      <tr><td>평판 변화</td><td>${r.repDelta >= 0 ? '+' : ''}${r.repDelta}</td></tr>
    </table>
    <button class="ghost" id="applyRep" style="margin-top:8px">평판 반영하기 (${rep()} → ${Math.max(0, rep() + r.repDelta)})</button>`;
  $('applyRep').onclick = () => { repInput.value = String(Math.max(0, rep() + r.repDelta)); renderSlots(); };
};

// ── 렌더링 ──
function renderAll() {
  renderCustomer();
  renderSlots();
  renderLive();
}

function renderCustomer() {
  const el = $('customer');
  if (!request) { el.innerHTML = '<span class="muted">「손님 입장」을 눌러보세요.</span>'; return; }
  const arch = cat.archetypesById.get(request.archetypeId)!;
  const prefs = Object.entries(request.prefs).filter(([, v]) => v).map(([k]) => ({ white: '화이트', rgb: 'RGB', small: '소형', quiet: '저소음' } as Record<string, string>)[k]);
  el.innerHTML = `
    <h2>${arch.name} <span class="sub">${request.quantity > 1 ? `${request.quantity}대 · ` : ''}예산 ${formatWon(request.budget)}${arch.budgetMode === 'unlimited' ? ' (상관없음)' : ''}</span></h2>
    ${request.lines.map((l) => `<div class="bubble">${l}</div>`).join('')}
    <div style="margin-top:6px">${request.targets.map((t) => `<span class="pill">🎯 ${targetText(t)}</span>`).join('')}
    ${prefs.map((p) => `<span class="pill">💗 ${p}</span>`).join('')}
    ${request.locked ? `<span class="pill">🔒 ${request.locked.map((c) => CATEGORY_LABEL[c]).join('·')} 교체 불가</span>` : ''}</div>
    <div class="sub" style="margin-top:4px">참고: 최저 정답 견적가 ${formatWon(request.referenceCost)}</div>`;
  $('fillQuote').hidden = !request.quote;
}

function renderSlots() {
  const el = $('slots');
  el.innerHTML = '';
  for (const c of CATEGORIES) {
    const row = document.createElement('div');
    row.className = 'slot';
    const locked = request?.locked?.includes(c) ?? false;
    const parts = (cat.byCategory[c] as Part[]).filter((p) => !unlockedOnly.checked || isPartUnlocked(p, rep(), ent) || build[c]?.id === p.id || request?.existing?.[c]?.id === p.id);
    const sel = document.createElement('select');
    sel.disabled = locked;
    sel.innerHTML = `<option value="">— 없음 —</option>` + parts.map((p) =>
      `<option value="${p.id}" ${build[c]?.id === p.id ? 'selected' : ''}>${p.name} · ${formatWon(p.msrp)} ${colorDot(p)}${partSpec(p)}${request?.existing?.[c]?.id === p.id ? ' (손님 것)' : ''}</option>`).join('');
    sel.onchange = () => {
      const p = sel.value ? cat.byId.get(sel.value) : undefined;
      (build as Record<string, Part | undefined>)[c] = p;
      renderLive();
    };
    row.innerHTML = `<b>${CATEGORY_LABEL[c]}${locked ? ' 🔒' : ''}</b>`;
    row.appendChild(sel);
    el.appendChild(row);
  }
  renderLive();
}

function renderLive() {
  const check = checkBuild(build);
  const perf = computePerf(build, cat.games);

  $('check').innerHTML = `
    ${check.ok ? '<div class="issue good">✅ 부팅 가능</div>' : `<div class="issue fatal">💥 부팅 실패 연출: <b>${check.bootFail}</b></div>`}
    ${check.issues.map((i) => `<div class="issue ${i.severity}">${i.severity === 'fatal' ? '⛔' : '⚠️'} ${i.message}</div>`).join('')}
    <table style="margin-top:6px">
      <tr><td>소비 전력</td><td>${check.powerDraw}W ${build.psu ? `/ ${build.psu.wattage}W (${Math.round(check.psuLoad * 100)}%)` : ''}</td></tr>
      <tr><td>발열 / 케이스 배출</td><td>${check.heat}W / ${check.heatCapacity}W</td></tr>
      <tr><td>소음</td><td>${'🔊'.repeat(Math.min(6, check.noise))}</td></tr>
    </table>`;

  const targetRows = request ? request.targets.map((t) => {
    const r = targetRatio(t, perf, cat.gamesById);
    return `<tr><td>🎯 ${targetText(t)}</td><td style="color:${r >= 1 ? 'var(--ok)' : r >= 0.7 ? 'var(--warn)' : 'var(--bad)'}">${pct(r)}</td></tr>`;
  }).join('') : '';
  $('perf').innerHTML = `
    ${targetRows ? `<table>${targetRows}</table><br/>` : ''}
    <table>
      ${cat.games.map((g) => { const x = perf.games[g.id]; return `<tr><td>${g.name}</td><td>${GRADE_LABEL[x.grade]} · ${GRADE_FPS[x.grade]} <span class="muted">(${x.score.toFixed(0)})</span></td></tr>`; }).join('')}
    </table><br/>
    <table>
      <tr><td>게임 종합</td><td>${perf.workloads.gaming.toFixed(0)}</td></tr>
      <tr><td>영상 편집</td><td>${perf.workloads.editing.toFixed(0)}</td></tr>
      <tr><td>방송</td><td>${perf.workloads.streaming.toFixed(0)}</td></tr>
      <tr><td>AI</td><td>${perf.workloads.ai.toFixed(0)}</td></tr>
      <tr><td>사무</td><td>${perf.workloads.office.toFixed(0)}</td></tr>
    </table>`;

  const fair = fairPrice(build, request ?? undefined);
  const cost = wholesaleCost(build, request ?? undefined);
  $('priceInfo').innerHTML = `원가 ${formatWon(cost)} · 적정가(시장가+조립비) <b>${formatWon(fair)}</b>${request ? ` · 손님 예산 ${formatWon(request.budget)}` : ''}`;
  priceInput.placeholder = String(fair);
}

function targetText(t: Target): string {
  if (t.kind === 'game') return `${cat.gamesById.get(t.gameId)?.name} ${GRADE_LABEL[t.minGrade]} 이상`;
  if (t.kind === 'workload') return `${({ gaming: '게임 종합', editing: '영상 편집', office: '사무', ai: 'AI', streaming: '방송' })[t.workload]} ${t.min}점`;
  return `${({ ramGB: 'RAM', vramGB: 'VRAM', storageGB: '저장공간' })[t.spec]} ${t.spec === 'storageGB' ? formatStorage(t.min) : `${t.min}GB`} 이상`;
}

function partSpec(p: Part): string {
  switch (p.category) {
    case 'cpu': return ` [${p.socket} · ${p.tdp}W${p.igpu ? ' · 내장' : ''}${p.stockCooler ? '' : ' · 쿨러별도'}]`;
    case 'mobo': return ` [${p.socket} · ${p.formFactor} · ${p.ramType}]`;
    case 'ram': return ` [${p.ramType}]`;
    case 'gpu': return ` [${p.power}W · ${p.lengthMm}mm]`;
    case 'ssd': return ` [${p.iface}]`;
    case 'psu': return '';
    case 'case': return ` [${p.forms.join('/')} · GPU ${p.maxGpuMm}mm]`;
    case 'cooler': return ` [${p.capacityW}W · ${p.type === 'aio' ? `수랭 ${p.radiatorMm}` : `${p.heightMm}mm`}]`;
  }
}

const colorDot = (p: Part) => (p.color === 'white' ? '⚪' : '') + (p.rgb ? '🌈' : '');
const pct = (x: number) => `${Math.round(x * 100)}%`;

renderAll();
