import type { App } from '../../app';
import { ICONS, clipSVG, coffeeSVG, mascotSVG } from '../art';
import { esc, frag } from '../dom';
import { approvalLine, bindNav, devBadge } from '../common';
import { formatCountdown, formatKoreanDate, msUntilNextKstMidnight, puzzleNumber, dayIndex } from '../../core/date';
import { correctCount, MAX_SCORE, rankTitle } from '../../core/scoring';
import { resultEmojis } from '../../core/share';
import { sfx } from '../../platform/sound';
import { hapticTap } from '../../platform/haptics';

export function renderHome(app: App): () => void {
  const today = app.today();
  const result = app.todayResult();
  const inProgress = app.dailyInProgress() && !result;
  const streak = app.streak();
  const best = app.bestStreak();
  const beforeEpoch = dayIndex(today) < 0;
  const answered = inProgress ? (app.data.progress?.answers.length ?? 0) : 0;

  let main: string;
  if (beforeEpoch) {
    main = `<p class="home-note">첫 뇌풀기는 ${esc(formatKoreanDate(app.epoch()))}에 시작해요.</p>`;
  } else if (result) {
    const cc = correctCount(result);
    const rank = rankTitle(cc);
    main = `
      <div class="done-summary">
        <div class="done-score"><b>${result.score}</b><span>/ ${MAX_SCORE}점</span></div>
        <div class="done-rank">${esc(rank.title)} · ${cc}/5</div>
        <div class="done-emojis" aria-hidden="true">${resultEmojis(result)}</div>
      </div>
      <div class="home-actions">
        <button class="btn primary big" data-show-result>${ICONS.share}<span>결과 보고 공유하기</span></button>
      </div>
      <div class="countdown-card">
        ${coffeeSVG()}
        <div>
          <div class="countdown-label">내일 오전 0시에 새 문제</div>
          <div class="countdown" data-countdown>${formatCountdown(msUntilNextKstMidnight())}</div>
        </div>
      </div>`;
  } else {
    main = `
      <div class="home-actions">
        <button class="btn primary big start-btn" data-start>
          ${ICONS.play}<span>${inProgress ? `이어서 풀기 (${answered + 1}/5)` : '오늘의 뇌풀기 시작'}</span>
        </button>
        <p class="home-hint">5문제 · 문제당 20초 · 약 3분${inProgress ? ' · 타이머는 계속 흐르고 있어요' : ''}</p>
      </div>`;
  }

  const el = frag(`<section class="screen home">
    <header class="topbar home-top">
      <button class="icon-btn" data-nav="stats" aria-label="통계">${ICONS.chart}</button>
      <button class="icon-btn" data-nav="archive" aria-label="지난 문제">${ICONS.archive}</button>
      <span class="grow"></span>
      <button class="icon-btn" data-nav="settings" aria-label="설정">${ICONS.settings}</button>
    </header>
    ${app.devMode ? devBadge(app) : ''}
    <div class="hero">
      ${mascotSVG(result ? (correctCount(result) >= 3 ? 'happy' : 'sad') : 'happy', 'mascot bob')}
      <div class="hero-text">
        <p class="hero-kicker">하루 한 판</p>
        <h1 class="hero-title">직장인 뇌풀기</h1>
      </div>
    </div>

    <article class="postit today-card">
      ${clipSVG()}
      <div class="today-head">
        <span class="today-date">${esc(formatKoreanDate(today))}</span>
        ${beforeEpoch ? '' : `<span class="today-no">#${puzzleNumber(today)}</span>`}
      </div>
      <p class="today-sub">${result ? '오늘의 결재가 완료됐어요' : '오늘의 결재 서류 5건이 올라왔어요'}</p>
      ${approvalLine(result)}
    </article>

    <div class="streak-row">
      <div class="streak-chip ${streak > 0 ? 'on' : ''}">${ICONS.flame}<b>${streak}</b>일 연속</div>
      <div class="streak-best">최고 기록 <b>${best}</b>일</div>
    </div>

    ${main}
  </section>`);
  app.root.appendChild(el);
  bindNav(app, el);

  el.querySelector('[data-start]')?.addEventListener('click', () => {
    sfx.unlock();
    sfx.tap();
    hapticTap();
    app.startDaily();
  });

  const cd = el.querySelector<HTMLElement>('[data-countdown]');
  let iv: number | undefined;
  if (cd) {
    const startDay = app.today();
    iv = window.setInterval(() => {
      if (app.today() !== startDay) {
        app.go('home'); // 자정 지남 → 새 문제
        return;
      }
      cd.textContent = formatCountdown(msUntilNextKstMidnight());
    }, 1000);
  }
  el.querySelector('[data-show-result]')?.addEventListener('click', () => {
    app.lastResult = { result: result!, archive: false };
    app.go('result');
  });
  return () => window.clearInterval(iv);
}
