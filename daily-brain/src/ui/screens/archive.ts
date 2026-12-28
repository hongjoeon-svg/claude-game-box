import { FREE_ARCHIVE_DAYS, type App } from '../../app';
import { ICONS } from '../art';
import { $, esc, frag, openSheet, toast } from '../dom';
import { bindNav, topbar } from '../common';
import { formatKoreanDate, puzzleNumber } from '../../core/date';
import { correctCount } from '../../core/scoring';
import { resultEmojis } from '../../core/share';
import { showRewardedAd } from '../../monetization/ads';
import { purchasesAvailable, purchaseSubscription, restorePurchases, subscriptionPrice } from '../../monetization/purchases';
import { MONETIZATION } from '../../monetization/config';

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
  const canBuy = await purchasesAvailable();
  const links = [
    MONETIZATION.termsUrl ? `<a href="${esc(MONETIZATION.termsUrl)}" target="_blank" rel="noopener">이용약관</a>` : '',
    MONETIZATION.privacyUrl ? `<a href="${esc(MONETIZATION.privacyUrl)}" target="_blank" rel="noopener">개인정보 처리방침</a>` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  await openSheet(
    `<div class="sheet-lock">${ICONS.lock}</div>
     <h3 class="sheet-title">#${puzzleNumber(date)} ${esc(formatKoreanDate(date))}</h3>
     <p class="sheet-body">지난 문제는 구독하면 전부 열려요.<br>이 날짜만 열려면 광고를 한 번 봐 주세요.</p>
     <div class="sheet-stack">
       <button class="btn primary big" data-sub>뇌풀기 플러스 구독<span class="sub-price" data-price></span></button>
       <button class="btn ghost" data-ad>광고 보고 이 날짜만 열기</button>
       <button class="btn link" data-restore>구독 복원</button>
     </div>
     <p class="sub-legal">${
       canBuy
         ? '뇌풀기 플러스: 지난 문제 전체 + 배너 광고 제거. 매월 자동 갱신되며, 갱신 24시간 전까지 App Store 계정 설정에서 언제든 해지할 수 있어요.'
         : '구독 결제는 iOS 앱에서 할 수 있어요. 웹에서는 광고 보기로 하루씩 열 수 있어요.'
     }${links ? `<br>${links}` : ''}</p>`,
    (root, close) => {
      const buttons = root.querySelectorAll<HTMLButtonElement>('button');
      const busy = async <T>(fn: () => Promise<T>): Promise<T> => {
        buttons.forEach((b) => (b.disabled = true));
        try {
          return await fn();
        } finally {
          buttons.forEach((b) => (b.disabled = false));
        }
      };
      if (canBuy) {
        void subscriptionPrice().then((price) => {
          if (price) $(root, '[data-price]').textContent = ` · 월 ${price}`;
        });
      }
      $(root, '[data-sub]').addEventListener('click', async () => {
        const r = await busy(purchaseSubscription);
        if (r === 'success') {
          app.setSubscribed(true);
          toast('구독 완료! 모든 지난 문제가 열렸어요');
          close();
          app.go('archive');
        } else if (r === 'unavailable') toast('구독 결제는 iOS 앱에서 할 수 있어요');
        else if (r === 'failed') toast('결제를 완료하지 못했어요. 잠시 후 다시 시도해 주세요');
      });
      $(root, '[data-ad]').addEventListener('click', async () => {
        const r = await busy(showRewardedAd);
        if (r === 'cancelled') return toast('광고를 끝까지 봐야 열려요');
        if (r === 'failed') return toast('광고를 불러오지 못했어요. 잠시 후 다시 시도해 주세요');
        if (!app.data.unlocked.includes(date)) app.data.unlocked.push(date);
        app.persist();
        close();
        app.startArchive(date);
      });
      $(root, '[data-restore]').addEventListener('click', async () => {
        const r = await busy(restorePurchases);
        if (r === 'restored') {
          app.setSubscribed(true);
          toast('구독을 복원했어요');
          close();
          app.go('archive');
        } else if (r === 'none') toast('복원할 구독이 없어요');
        else if (r === 'unavailable') toast('구독 복원은 iOS 앱에서 할 수 있어요');
        else toast('복원하지 못했어요. 잠시 후 다시 시도해 주세요');
      });
    },
  );
}
