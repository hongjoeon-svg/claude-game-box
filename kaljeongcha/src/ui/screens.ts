// =====================================================================
//  메뉴 화면들 (DOM): 타이틀 / 노선 선택 / 기록 / 설정 / 상점 / 노선 결과
//  게임 화면 자체는 캔버스 (game/session.ts)
// =====================================================================
import { CONFIG } from '../config';
import { GRADE_COLOR, GRADE_EMOJI, GRADE_LABEL, formatCm } from '../core/judge';
import type { LineSummary } from '../core/run';
import { isLineUnlocked, ownedSkins, totalStars, type ApplyResult, type SaveData, type Settings } from '../core/save';
import { LINES, lineById, stationSpeed, type LineId } from '../data/lines';
import { SKIN_UNLOCKS, unlockText } from '../data/shop';
import { drawTrainPreview } from '../render/preview';
import { SKINS, skinById } from '../render/themes';
import { confirmDialog, h, stars } from './dom';

export type ScreenName = 'title' | 'lines' | 'records' | 'settings' | 'shop' | 'result' | 'game';

export interface LastResult {
  summary: LineSummary;
  apply: ApplyResult;
}

export interface AppApi {
  readonly save: SaveData;
  readonly lastResult: LastResult | null;
  show(screen: ScreenName): void;
  startLine(id: LineId): void;
  setSetting(key: keyof Settings, v: boolean): void;
  resetRecords(): Promise<void>;
  selectSkin(id: string): void;
  buySkin(id: string): Promise<void>;
  restorePurchases(): Promise<void>;
  shareResult(): Promise<void>;
  /** 결과 화면에서 다른 곳으로 갈 때 (전면 광고 차례면 광고 먼저) */
  leaveResult(then: () => void): void;
  click(): void;
}

const btn = (label: string, cls: string, onclick: () => void, extra: Record<string, unknown> = {}) =>
  h('button', { class: `btn ${cls}`, onclick, ...extra }, label);

function topBar(app: AppApi, title: string, back: ScreenName = 'title'): HTMLElement {
  return h(
    'div',
    { class: 'topbar' },
    h('button', { class: 'icon-btn', 'aria-label': '뒤로', onclick: () => (app.click(), app.show(back)) }, '‹'),
    h('h2', null, title),
    h('div', { class: 'topbar-stars' }, `★ ${totalStars(app.save)}`),
  );
}

// ---------------------------------------------------------------------
//  타이틀
// ---------------------------------------------------------------------
export function titleScreen(app: AppApi): HTMLElement {
  const s = app.save;
  const last = lineById(s.lastLine);
  const startId = isLineUnlocked(s, last.id) ? last.id : 'loop';
  return h(
    'div',
    { class: 'screen title-screen' },
    h(
      'div',
      { class: 'logo' },
      h('div', { class: 'logo-sub' }, '원버튼 정차 아케이드'),
      h('h1', null, h('span', { class: 'kal' }, '칼정차'), h('br'), '기관사'),
      h('div', { class: 'logo-line' }, h('i', null), h('b', null, '0cm'), h('i', null)),
    ),
    h(
      'div',
      { class: 'menu' },
      btn(`▶ 시작  ·  ${lineById(startId).name}`, 'primary big', () => (app.click(), app.startLine(startId))),
      btn('🗺  노선 선택', 'secondary', () => (app.click(), app.show('lines'))),
      h(
        'div',
        { class: 'row' },
        btn('🏆 기록', 'ghost', () => (app.click(), app.show('records'))),
        btn('🎨 도색', 'ghost', () => (app.click(), app.show('shop'))),
        btn('⚙️ 설정', 'ghost', () => (app.click(), app.show('settings'))),
      ),
      h('p', { class: 'foot' }, `칼정차 누적 ${s.totalKal}회 · 별 ${totalStars(s)}/9`),
    ),
  );
}

// ---------------------------------------------------------------------
//  노선 선택
// ---------------------------------------------------------------------
export function linesScreen(app: AppApi): HTMLElement {
  const s = app.save;
  const list = h('div', { class: 'list' });
  for (const line of LINES) {
    const unlocked = isLineUnlocked(s, line.id);
    const lb = s.lines[line.id];
    const need = CONFIG.lines[line.id].unlockStars;
    const card = h(
      'button',
      {
        class: `line-card ${unlocked ? '' : 'locked'}`,
        style: `--lc:${line.color}`,
        onclick: () => {
          app.click();
          if (unlocked) app.startLine(line.id);
        },
        disabled: !unlocked,
      },
      h('div', { class: 'badge' }, line.badge),
      h(
        'div',
        { class: 'line-info' },
        h('div', { class: 'line-name' }, line.name, h('span', { class: 'stars' }, stars(lb.stars))),
        h('div', { class: 'line-tag' }, line.tagline),
        h(
          'div',
          { class: 'line-meta' },
          `역 ${line.stations.length}개 · ${stationSpeed(line, 0)}→${stationSpeed(line, line.stations.length - 1)}km/h`,
          unlocked && lb.bestAvgCm !== null ? ` · 최고 평균 ${lb.bestAvgCm}cm` : '',
        ),
        !unlocked ? h('div', { class: 'lock' }, `🔒 별 ${need}개 필요 (지금 ${totalStars(s)}개)`) : null,
      ),
    );
    list.append(card);
  }
  return h(
    'div',
    { class: 'screen' },
    topBar(app, '노선 선택'),
    list,
    h('p', { class: 'hint' }, '노선을 완주하면 평균 오차에 따라 별 1~3개. 별을 모으면 다음 노선이 열려요.'),
  );
}

// ---------------------------------------------------------------------
//  기록
// ---------------------------------------------------------------------
export function recordsScreen(app: AppApi): HTMLElement {
  const s = app.save;
  const rows = LINES.map((line) => {
    const lb = s.lines[line.id];
    return h(
      'div',
      { class: 'rec-card', style: `--lc:${line.color}` },
      h('div', { class: 'rec-head' }, h('span', { class: 'dot' }), line.name, h('span', { class: 'stars' }, stars(lb.stars))),
      h(
        'div',
        { class: 'rec-grid' },
        stat('최고 평균 오차', lb.bestAvgCm === null ? '—' : `${lb.bestAvgCm}cm`),
        stat('최고 점수', lb.bestScore ? lb.bestScore.toLocaleString('ko-KR') : '—'),
        stat('한 판 칼정차', `${lb.bestKal}회`),
        stat('완주 / 운행', `${lb.clears} / ${lb.plays}`),
      ),
      lb.bestRow ? h('div', { class: 'rec-row' }, lb.bestRow) : null,
    );
  });
  return h(
    'div',
    { class: 'screen' },
    topBar(app, '기록'),
    h(
      'div',
      { class: 'rec-total' },
      stat('칼정차 누적', `${s.totalKal}회`),
      stat('총 정차', `${s.totalStops}회`),
      stat('최고 콤보', `${s.bestCombo}연속`),
      stat('별', `${totalStars(s)} / 9`),
    ),
    h('div', { class: 'list' }, ...rows),
  );
}

function stat(label: string, value: string): HTMLElement {
  return h('div', { class: 'stat' }, h('b', null, value), h('span', null, label));
}

// ---------------------------------------------------------------------
//  설정
// ---------------------------------------------------------------------
export function settingsScreen(app: AppApi): HTMLElement {
  const s = app.save;
  const toggle = (key: keyof Settings, label: string, desc: string) =>
    h(
      'label',
      { class: 'setting' },
      h('div', null, h('b', null, label), h('small', null, desc)),
      h('input', {
        type: 'checkbox',
        class: 'switch',
        checked: s.settings[key],
        onchange: (e: Event) => app.setSetting(key, (e.target as HTMLInputElement).checked),
      }),
    );
  return h(
    'div',
    { class: 'screen' },
    topBar(app, '설정'),
    h(
      'div',
      { class: 'list' },
      toggle('sound', '🔊 사운드', '주행 소음 · 브레이크 · 안내 차임'),
      toggle('haptics', '📳 진동', '칼정차 할 때 강한 진동 (아이폰 앱에서)'),
      h(
        'div',
        { class: 'setting' },
        h('div', null, h('b', null, '🗑 기록 초기화'), h('small', null, '별·최고 기록·칼정차 횟수를 지웁니다 (구매한 도색은 유지)')),
        btn('초기화', 'danger small', async () => {
          app.click();
          const ok = await confirmDialog('기록을 초기화할까요?', '별과 최고 기록이 모두 사라지고 되돌릴 수 없어요.', '초기화');
          if (ok) await app.resetRecords();
        }),
      ),
      h(
        'div',
        { class: 'setting' },
        h('div', null, h('b', null, '♻️ 구매 복원'), h('small', null, '다른 기기에서 산 도색 다시 받기')),
        btn('복원', 'ghost small', () => (app.click(), void app.restorePurchases())),
      ),
    ),
    h('p', { class: 'hint' }, '칼정차 기관사 v0.1 · 등장하는 노선·역 이름은 모두 가상입니다.'),
  );
}

// ---------------------------------------------------------------------
//  상점 (열차 도색) — 결제 연결 지점: platform/iap.ts
// ---------------------------------------------------------------------
export function shopScreen(app: AppApi): HTMLElement {
  const s = app.save;
  const owned = new Set(ownedSkins(s));
  const grid = h('div', { class: 'shop-grid' });
  const lineColor = lineById(s.lastLine).color;
  for (const skin of SKINS) {
    const u = SKIN_UNLOCKS[skin.id];
    const has = owned.has(skin.id);
    const selected = s.skin === skin.id;
    const cv = h('canvas', { class: 'preview' });
    let action: HTMLElement;
    if (selected) action = h('div', { class: 'tag on' }, '✓ 사용 중');
    else if (has) action = btn('사용하기', 'secondary small', () => (app.click(), app.selectSkin(skin.id)));
    else if (u.type === 'iap') action = btn(`💳 ${u.price}`, 'primary small', () => (app.click(), void app.buySkin(skin.id)));
    else action = h('div', { class: 'tag' }, `🔒 ${unlockText(u)}`);
    grid.append(h('div', { class: `skin-card ${selected ? 'selected' : ''}` }, cv, h('div', { class: 'skin-name' }, skin.name), action));
    requestAnimationFrame(() => drawTrainPreview(cv, skin, lineColor, !has));
  }
  return h(
    'div',
    { class: 'screen' },
    topBar(app, '열차 도색'),
    grid,
    h('p', { class: 'hint' }, '💳 표시는 인앱 결제 자리입니다 (지금은 테스트로 바로 지급).'),
  );
}

// ---------------------------------------------------------------------
//  노선 결과
// ---------------------------------------------------------------------
export function resultScreen(app: AppApi): HTMLElement {
  const r = app.lastResult;
  if (!r) return titleScreen(app);
  const { summary: sum, apply } = r;
  const line = lineById(sum.lineId);
  const lb = app.save.lines[line.id];
  const nextLine = LINES[LINES.findIndex((l) => l.id === line.id) + 1];
  const canNext = nextLine && isLineUnlocked(app.save, nextLine.id);
  const row = sum.stations.map((x) => GRADE_EMOJI[x.grade]).join('');

  const starsEl = h('div', { class: 'big-stars' });
  for (let i = 0; i < 3; i++) starsEl.append(h('span', { class: i < sum.stars ? 'on' : '', style: `animation-delay:${0.25 + i * 0.22}s` }, '★'));

  const stationList = h(
    'div',
    { class: 'st-list' },
    ...sum.stations.map((x, i) =>
      h(
        'div',
        { class: 'st-row' },
        h('span', { class: 'st-no' }, String(i + 1)),
        h('span', { class: 'st-name' }, x.name),
        h('span', { class: 'st-grade', style: `color:${GRADE_COLOR[x.grade]}` }, GRADE_LABEL[x.grade]),
        h('span', { class: 'st-cm' }, formatCm(x.absCm)),
      ),
    ),
  );

  const badges = h('div', { class: 'badges' });
  if (apply.newBestAvg) badges.append(h('span', { class: 'new' }, '🎉 평균 오차 신기록'));
  if (apply.newBestScore) badges.append(h('span', { class: 'new' }, '🏅 최고 점수'));
  for (const l of apply.unlockedLines) badges.append(h('span', { class: 'unlock' }, `🔓 ${lineById(l).name} 개통!`));
  for (const k of apply.unlockedSkins) badges.append(h('span', { class: 'unlock' }, `🎨 새 도색: ${skinById(k).name}`));

  return h(
    'div',
    { class: 'screen result-screen', style: `--lc:${line.color}` },
    h(
      'div',
      { class: 'res-head' },
      h('div', { class: 'badge' }, line.badge),
      h('h2', null, `${line.name} ${sum.completed ? '완주!' : '운행 중지'}`),
    ),
    starsEl,
    h(
      'div',
      { class: 'res-main' },
      h('span', null, '평균 오차'),
      h('b', null, `${sum.avgCm}`, h('small', null, 'cm')),
      lb.bestAvgCm !== null ? h('em', null, `최고 기록 ${lb.bestAvgCm}cm`) : null,
    ),
    h('div', { class: 'res-row' }, row),
    h(
      'div',
      { class: 'rec-total' },
      stat('칼정차', `${sum.kalCount}회`),
      stat('최고 콤보', `${sum.bestCombo}`),
      stat('점수', sum.score.toLocaleString('ko-KR')),
    ),
    badges,
    h('div', { class: 'share-slot' }),
    h(
      'div',
      { class: 'menu' },
      btn('📤 결과 공유하기', 'primary big share-btn', () => (app.click(), void app.shareResult())),
      h(
        'div',
        { class: 'row' },
        btn('↻ 다시 하기', 'secondary', () => (app.click(), app.leaveResult(() => app.startLine(line.id)))),
        canNext
          ? btn(`${nextLine.name} ▶`, 'secondary', () => (app.click(), app.leaveResult(() => app.startLine(nextLine.id))))
          : null,
      ),
      btn('노선 선택', 'ghost', () => (app.click(), app.leaveResult(() => app.show('lines')))),
    ),
    stationList,
  );
}

// ---------------------------------------------------------------------
//  게임 중 오버레이: 일시정지 버튼 / 일시정지 / 실패 선택
// ---------------------------------------------------------------------
export function gameOverlay(onPause: () => void): HTMLElement {
  return h(
    'div',
    { class: 'game-overlay' },
    h('button', { class: 'pause-btn', 'aria-label': '일시정지', onclick: onPause, onpointerdown: (e: Event) => e.stopPropagation() }, '❚❚'),
  );
}

export function pauseMenu(onResume: () => void, onRestart: () => void, onQuit: () => void): HTMLElement {
  return h(
    'div',
    { class: 'modal' },
    h(
      'div',
      { class: 'modal-box' },
      h('h3', null, '일시정지'),
      h(
        'div',
        { class: 'menu' },
        btn('▶ 계속 운행', 'primary big', onResume),
        btn('↻ 처음부터', 'secondary', onRestart),
        btn('운행 종료', 'ghost', onQuit),
      ),
    ),
  );
}

export function failMenu(opts: {
  canRetry: boolean;
  aborted: boolean;
  fails: number;
  onRetry: () => void;
  onContinue: () => void;
}): HTMLElement {
  return h(
    'div',
    { class: 'fail-menu' },
    h('div', { class: 'fail-info' }, opts.aborted ? `실패 ${opts.fails}회 — 운행 중지 위기!` : `실패 ${opts.fails}/${CONFIG.run.maxFails}`),
    opts.canRetry ? btn('📺 광고 보고 이 역 다시 하기', 'primary big', opts.onRetry) : null,
    btn(opts.aborted ? '운행 종료' : '다음 역으로 ▶', 'secondary', opts.onContinue),
  );
}
