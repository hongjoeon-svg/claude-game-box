import type { App } from '../../app';
import { ICONS, coffeeTimerSVG } from '../art';
import { $, esc, frag, toast } from '../dom';
import { categoryInfo, CATEGORIES } from '../../core/types';
import { displayChoices, hintRemovals } from '../../core/schedule';
import { TIME_LIMIT_MS } from '../../core/scoring';
import { formatKoreanDate } from '../../core/date';
import { showRewardedAd } from '../../monetization/ads';
import { hapticError, hapticSuccess, hapticTap } from '../../platform/haptics';
import { sfx } from '../../platform/sound';

export function renderQuiz(app: App): () => void {
  const s = app.session;
  if (!s || s.done) {
    if (s?.done) app.finishSession();
    else app.go('home');
    return () => {};
  }
  const q = s.current;
  const idx = s.index;
  const cat = categoryInfo(q.cat);
  const choices = displayChoices(q, s.date);
  const isTwo = choices.length === 2;

  s.startQuestion(Date.now());
  app.persist();

  const qText = esc(q.q).replace(/___/g, '<span class="blank">　　</span>');
  const chosungTiles = q.chosung
    ? `<div class="chosung-tiles" aria-label="초성 ${esc(q.chosung)}">${[...q.chosung].map((c) => `<span class="cho-tile">${esc(c)}</span>`).join('')}</div>`
    : '';

  const el = frag(`<section class="screen quiz">
    <header class="quiz-top">
      <div class="quiz-meta">
        <span class="cat-tag">${cat.emoji} ${esc(cat.name)}</span>
        <span class="quiz-count"><b>${idx + 1}</b>/5${s.mode === 'archive' ? ` · ${esc(formatKoreanDate(s.date))} 복습` : ''}</span>
      </div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${idx}">
        ${CATEGORIES.map((_, i) => {
          const a = s.state.answers[i];
          return `<span class="pseg ${a ? (a.correct ? 'ok' : 'no') : i === idx ? 'now' : ''}"></span>`;
        }).join('')}
      </div>
    </header>

    <div class="timer" aria-live="off">
      ${coffeeTimerSVG()}
      <div class="timer-num"><b data-sec>20</b><span>초</span></div>
      <div class="timer-bar"><span data-bar></span></div>
    </div>

    <article class="postit q-card ${q.cat}">
      ${chosungTiles}
      <p class="q-text">${qText}</p>
      <div class="verdict" aria-hidden="true"></div>
    </article>

    <div class="choices ${isTwo ? 'two' : 'four'}" role="group" aria-label="선택지">
      ${choices.map((c, i) => `<button class="choice" data-choice="${esc(c)}"><span class="choice-key">${isTwo ? '' : 'ABCD'[i]}</span><span class="choice-text">${esc(c)}</span></button>`).join('')}
    </div>

    <div class="quiz-foot">
      ${
        choices.length >= 4
          ? `<button class="btn ghost hint-btn" data-hint ${s.canUseHint() ? '' : 'disabled'}>${ICONS.bulb}<span>${
              s.state.hintUsed ? '오늘 힌트 사용 완료' : '광고 보고 힌트 (오답 2개 지우기)'
            }</span></button>`
          : '<p class="foot-note">맞춤법 문제는 둘 중 하나! 힌트 없이 승부</p>'
      }
    </div>

    <div class="feedback" hidden></div>
  </section>`);
  app.root.appendChild(el);

  const secEl = $(el, '[data-sec]');
  const barEl = $(el, '[data-bar]');
  const liquid = el.querySelector<SVGRectElement>('.coffee-liquid')!;
  const timerBox = $(el, '.timer');
  let raf = 0;
  let answered = false;
  let adOpen = false;
  let lastSec = -1;

  // 이미 이 문제에서 힌트를 썼다면 (재접속) 다시 지워 둠
  if (s.state.hintOnCurrent) applyHint();

  let frozen: number | null = null;
  function draw(): void {
    const remain = frozen ?? s!.remainingMs(Date.now());
    const ratio = remain / TIME_LIMIT_MS;
    const sec = Math.ceil(remain / 1000);
    if (sec !== lastSec) {
      lastSec = sec;
      secEl.textContent = String(sec);
      if (sec <= 5 && sec > 0) {
        timerBox.classList.add('hurry');
        sfx.tick();
      }
    }
    barEl.style.transform = `scaleX(${ratio})`;
    // 커피 높이: 컵 안쪽 y 20~56.5
    const h = 36 * ratio;
    liquid.setAttribute('y', String(56.5 - h));
    liquid.setAttribute('height', String(h + 2));
  }

  function loop(): void {
    if (answered) return;
    if (!adOpen) {
      draw();
      if (s!.timedOut(Date.now())) {
        submit(null);
        return;
      }
    }
    raf = requestAnimationFrame(loop);
  }

  function applyHint(): void {
    const rm = hintRemovals(q, s!.date);
    el.querySelectorAll<HTMLButtonElement>('.choice').forEach((b) => {
      if (rm.includes(b.dataset.choice!)) {
        b.disabled = true;
        b.classList.add('removed');
      }
    });
    const hb = el.querySelector<HTMLButtonElement>('[data-hint]');
    if (hb) {
      hb.disabled = true;
      hb.querySelector('span')!.textContent = '힌트 사용 — 오답 2개를 지웠어요';
    }
  }

  el.querySelector('[data-hint]')?.addEventListener('click', async () => {
    if (answered || adOpen || !s.canUseHint()) return;
    adOpen = true;
    const t0 = Date.now();
    const r = await showRewardedAd();
    s.addPause(Date.now() - t0); // 광고 보는 동안은 시간 정지
    adOpen = false;
    if (r === 'cancelled') toast('광고를 끝까지 봐야 힌트가 열려요');
    else if (r === 'failed') toast('광고를 불러오지 못했어요. 잠시 후 다시 시도해 주세요');
    if (r === 'rewarded' && !answered) {
      s.markHint();
      app.persist();
      applyHint();
    }
  });

  el.querySelectorAll<HTMLButtonElement>('.choice').forEach((b) =>
    b.addEventListener('click', () => {
      if (answered || adOpen || b.disabled) return;
      hapticTap();
      submit(b.dataset.choice!);
    }),
  );

  function submit(picked: string | null): void {
    if (answered) return;
    answered = true;
    cancelAnimationFrame(raf);
    const now = Date.now();
    frozen = picked === null ? 0 : s!.remainingMs(now);
    const rec = s!.answer(picked, now);
    app.persist();
    draw();

    el.querySelectorAll<HTMLButtonElement>('.choice').forEach((b) => {
      b.disabled = true;
      const c = b.dataset.choice!;
      if (c === q.answer) b.classList.add('correct');
      else if (c === picked) b.classList.add('wrong');
      else b.classList.add('dim');
    });
    el.querySelector<HTMLButtonElement>('[data-hint]')?.setAttribute('disabled', '');
    timerBox.classList.remove('hurry');
    timerBox.classList.add('stopped');

    const verdict = $(el, '.verdict');
    verdict.className = `verdict show ${rec.correct ? 'ok' : 'no'}`;
    verdict.innerHTML = rec.correct ? '<span>O</span>' : '<span>X</span>';

    if (rec.correct) {
      sfx.correct();
      hapticSuccess();
    } else {
      sfx.wrong();
      hapticError();
    }

    const last = s!.done;
    const fb = $(el, '.feedback');
    fb.hidden = false;
    fb.className = `feedback ${rec.correct ? 'ok' : 'no'}`;
    fb.innerHTML = `
      <div class="fb-head">
        <span class="fb-title">${rec.correct ? '정답!' : picked === null ? '시간 초과!' : '아쉬워요!'}</span>
        <span class="fb-points">${rec.correct ? `+${rec.points}점` : '0점'}</span>
      </div>
      ${rec.correct ? '' : `<p class="fb-answer">정답: <b>${esc(q.answer)}</b></p>`}
      <p class="fb-explain">${esc(q.explain)}</p>
      <button class="btn primary big" data-next>${last ? '결과 보기' : '다음 문제'} →</button>`;
    requestAnimationFrame(() => fb.classList.add('in'));
    const next = $(fb, '[data-next]');
    next.focus({ preventScroll: true });
    next.addEventListener('click', () => {
      hapticTap();
      if (s!.done) app.finishSession();
      else app.go('quiz');
    });
  }

  draw();
  raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}
