import type { App } from '../../app';
import { ICONS, coffeeSVG, mascotSVG } from '../art';
import { $, esc, frag, toast } from '../dom';
import { bindNav, topbar } from '../common';
import { categoryInfo } from '../../core/types';
import { correctCount, MAX_SCORE, rankTitle, totalSeconds } from '../../core/scoring';
import { buildShareText } from '../../core/share';
import { formatCountdown, formatKoreanDate, msUntilNextKstMidnight } from '../../core/date';
import { copyText, shareImage, shareText } from '../../platform/share';
import { sfx } from '../../platform/sound';
import { hapticSuccess } from '../../platform/haptics';
import { renderResultCard } from '../card-image';
import { showBanner, hideBanner } from '../../monetization/ads';
import { isNative } from '../../platform/capacitor';

export function renderResult(app: App): () => void {
  const lr = app.lastResult ?? (app.todayResult() ? { result: app.todayResult()!, archive: false } : null);
  if (!lr) {
    app.go('home');
    return () => {};
  }
  const { result: r, archive } = lr;
  const cc = correctCount(r);
  const rank = rankTitle(cc);
  const streak = app.streak();
  const text = buildShareText(r, { streak, archive });
  const isToday = !archive && r.date === app.today();

  const el = frag(`<section class="screen result">
    ${topbar(app, archive ? `${formatKoreanDate(r.date)} 복습 결과` : '오늘의 결재 결과', { back: true })}
    <div class="result-hero">
      ${mascotSVG(cc >= 4 ? 'wow' : cc >= 2 ? 'happy' : 'sad', 'mascot small')}
      <div class="result-score">
        <div class="score-num"><b data-score>0</b><span>/ ${MAX_SCORE}</span></div>
        <div class="score-sub">${cc}/5 정답 · ⏱ ${totalSeconds(r)}초</div>
        <div class="score-title">${esc(rank.title)}</div>
      </div>
      <div class="stamp big" data-stamp>${esc(rank.stamp)}</div>
    </div>

    <ul class="answer-list">
      ${r.answers
        .map((a, i) => {
          const c = categoryInfo(a.cat);
          return `<li class="answer-row ${a.correct ? 'ok' : 'no'}">
            <span class="ar-emoji">${a.correct ? '🟩' : '🟥'}</span>
            <span class="ar-cat">${i + 1}. ${c.emoji} ${esc(c.name)}${a.hint ? ' <small>💡</small>' : ''}</span>
            <span class="ar-time">${a.picked === null ? '시간 초과' : `${(a.timeMs / 1000).toFixed(1)}초`}</span>
            <span class="ar-pts">${a.correct ? `+${a.points}` : '0'}</span>
          </li>`;
        })
        .join('')}
    </ul>

    ${!archive ? `<div class="streak-row center"><div class="streak-chip ${streak > 0 ? 'on' : ''}">${ICONS.flame}<b>${streak}</b>일 연속</div><div class="streak-best">최고 <b>${app.bestStreak()}</b>일</div></div>` : ''}

    <div class="share-box">
      <pre class="share-preview" aria-label="공유될 텍스트">${esc(text)}</pre>
      <div class="share-actions">
        <button class="btn primary big" data-share>${ICONS.share}<span>결과 공유하기</span></button>
        <div class="row2">
          <button class="btn ghost" data-copy>${ICONS.copy}<span>텍스트 복사</span></button>
          <button class="btn ghost" data-image>${ICONS.image}<span>이미지 카드</span></button>
        </div>
      </div>
      <p class="share-note">정답은 공유되지 않아요. 단톡방 스포 걱정 없이!</p>
    </div>

    ${
      isToday
        ? `<div class="countdown-card">${coffeeSVG()}<div><div class="countdown-label">내일 오전 0시에 새 문제</div><div class="countdown" data-countdown>${formatCountdown(msUntilNextKstMidnight())}</div></div></div>`
        : ''
    }

    <div class="result-nav">
      <button class="btn ghost" data-nav="stats">${ICONS.chart}<span>통계</span></button>
      <button class="btn ghost" data-nav="${archive ? 'archive' : 'home'}">${archive ? ICONS.archive : ICONS.home}<span>${archive ? '지난 문제' : '홈'}</span></button>
    </div>
    ${app.devMode && !isNative() ? '<div class="banner-slot">배너 광고 자리 (앱에서는 AdMob 배너)</div>' : ''}
  </section>`);
  app.root.appendChild(el);
  bindNav(app, el);
  void showBanner('result');

  // 점수 카운트업 + 도장 쾅
  const scoreEl = $(el, '[data-score]');
  const t0 = performance.now();
  let raf = 0;
  const tick = (t: number) => {
    const p = Math.min(1, (t - t0) / 700);
    scoreEl.textContent = String(Math.round(r.score * (1 - Math.pow(1 - p, 3))));
    if (p < 1) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  const stampT = window.setTimeout(() => {
    $(el, '[data-stamp]').classList.add('stamped');
    sfx.stamp();
    hapticSuccess();
    if (cc === 5) sfx.fanfare();
  }, 750);

  $(el, '[data-share]').addEventListener('click', async () => {
    const out = await shareText(text);
    if (out === 'copied') toast('결과를 복사했어요. 단톡방에 붙여넣기 하세요!');
    else if (out === 'failed') toast('공유에 실패했어요');
  });
  $(el, '[data-copy]').addEventListener('click', async () => {
    toast((await copyText(text)) ? '복사 완료! 단톡방에 붙여넣기 하세요' : '복사에 실패했어요');
  });
  $(el, '[data-image]').addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    try {
      const blob = await renderResultCard(r, { streak, archive });
      if (!blob) return toast('이미지를 만들지 못했어요');
      const out = await shareImage(blob, `noepulgi-${r.puzzle}.png`, text);
      if (out === 'downloaded') toast('이미지 카드를 저장했어요');
      else if (out === 'failed') toast('이미지 공유에 실패했어요');
    } finally {
      btn.disabled = false;
    }
  });

  const cd = el.querySelector<HTMLElement>('[data-countdown]');
  const iv = cd ? window.setInterval(() => (cd.textContent = formatCountdown(msUntilNextKstMidnight())), 1000) : undefined;

  return () => {
    cancelAnimationFrame(raf);
    window.clearTimeout(stampT);
    window.clearInterval(iv);
    void hideBanner();
  };
}
