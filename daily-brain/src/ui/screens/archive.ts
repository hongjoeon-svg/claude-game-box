import { FREE_ARCHIVE_DAYS, type App } from '../../app';
import { ICONS } from '../art';
import { $, esc, frag, openSheet, toast } from '../dom';
import { bindNav, topbar } from '../common';
import { formatKoreanDate, puzzleNumber } from '../../core/date';
import { correctCount } from '../../core/scoring';
import { resultEmojis } from '../../core/share';
import { showRewardedAd } from '../../monetization/ads';
import { purchaseSubscription, restorePurchases } from '../../monetization/purchases';

export function renderArchive(app: App): void {
  const dates = app.archiveDates();
  const rows = dates
    .map((d) => {
      const unlocked = app.isArchiveUnlocked(d);
      const daily = app.data.daily[d];
      const replay = app.data.archive[d];
      const status = daily
        ? `<span class="arc-status played">${resultEmojis(daily)} ${correctCount(daily)}/5</span>`
        : `<span class="arc-status missed">놓친 날</span>`;
      const re = replay ? `<span class="arc-replay">복습 ${correctCount(replay)}/5</span>` : '';
      return `<li><button class="arc-row ${unlocked ? '' : 'locked'}" data-date="${d}">
        <span class="arc-no">#${puzzleNumber(d)}</span>
        <span class="arc-main"><span class="arc-date">${esc(formatKoreanDate(d))}</span>${status}${re}</span>
        <span class="arc-icon">${unlocked ? ICONS.play : ICONS.lock}</span>
      </button></li>`;
    })
    .join('');

  const el = frag(`<section class="screen archive">
    ${topbar(app, '지난 문제', { back: true })}
    <div class="arc-intro postit small">
      <p><b>최근 ${FREE_ARCHIVE_DAYS}일</b>은 무료로 다시 풀 수 있어요.<br>그 이전 문제는 <b>구독</b> 또는 <b>광고 1회</b>로 열 수 있어요.</p>
      <p class="arc-note">복습 기록은 연속 출석·통계에 들어가지 않아요.</p>
    </div>
    ${app.data.subscribed ? '<div class="sub-badge">구독 중 · 모든 지난 문제 열림</div>' : ''}
    ${dates.length ? `<ul class="arc-list">${rows}</ul>` : '<p class="empty-note">아직 지난 문제가 없어요. 내일부터 여기 쌓여요!</p>'}
  </section>`);
  app.root.appendChild(el);
  bindNav(app, el);

  el.querySelectorAll<HTMLButtonElement>('.arc-row').forEach((b) =>
    b.addEventListener('click', () => {
      const d = b.dataset.date!;
      if (app.isArchiveUnlocked(d)) app.startArchive(d);
      else void unlockSheet(app, d);
    }),
  );
}

async function unlockSheet(app: App, date: string): Promise<void> {
  await openSheet(
    `<div class="sheet-lock">${ICONS.lock}</div>
     <h3 class="sheet-title">#${puzzleNumber(date)} ${esc(formatKoreanDate(date))}</h3>
     <p class="sheet-body">지난 문제는 구독하면 전부 열려요.<br>이 날짜만 열려면 광고를 한 번 봐 주세요.</p>
     <div class="sheet-stack">
       <button class="btn primary big" data-sub>뇌풀기 플러스 구독 · 모든 지난 문제</button>
       <button class="btn ghost" data-ad>광고 보고 이 날짜만 열기</button>
       <button class="btn link" data-restore>구독 복원</button>
     </div>`,
    (root, close) => {
      $(root, '[data-sub]').addEventListener('click', async () => {
        // ▼ 구독 결제 연결 지점
        const ok = await purchaseSubscription();
        if (ok) {
          app.data.subscribed = true;
          app.persist();
          toast('구독 완료! 모든 지난 문제가 열렸어요');
          close();
          app.go('archive');
        } else toast('결제 연동 준비 중이에요 (개발자 모드에서는 바로 열려요)');
      });
      $(root, '[data-ad]').addEventListener('click', async () => {
        const ok = await showRewardedAd();
        if (!ok) return toast('광고를 끝까지 봐야 열려요');
        if (!app.data.unlocked.includes(date)) app.data.unlocked.push(date);
        app.persist();
        close();
        app.startArchive(date);
      });
      $(root, '[data-restore]').addEventListener('click', async () => {
        const ok = await restorePurchases();
        if (ok) {
          app.data.subscribed = true;
          app.persist();
          close();
          app.go('archive');
        } else toast('복원할 구독이 없어요');
      });
    },
  );
}
