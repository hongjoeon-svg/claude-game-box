// 웹(게임박스 사이트)용 보상형 광고 대체 화면 — 앱에서는 AdMob 실제 광고가 대신 뜬다

import { $, frag } from './dom';

export function showAdPlaceholder(seconds: number): Promise<boolean> {
  return new Promise((resolve) => {
    const el = frag(`<div class="ad-placeholder" role="dialog" aria-modal="true">
      <div class="ad-box">
        <div class="ad-tag">AD</div>
        <p class="ad-title">잠깐만 기다려 주세요</p>
        <p class="ad-desc">웹 버전에는 광고가 없어요.<br>앱에서는 이 자리에 짧은 광고가 나와요.</p>
        <div class="ad-count"><span>${seconds}</span>초</div>
        <div class="ad-actions">
          <button class="btn ghost" data-skip>그만 보기</button>
        </div>
      </div>
    </div>`);
    document.body.appendChild(el);
    let left = seconds;
    const count = $(el, '.ad-count span');
    const done = (ok: boolean) => {
      window.clearInterval(iv);
      el.remove();
      resolve(ok);
    };
    const iv = window.setInterval(() => {
      left--;
      count.textContent = String(left);
      if (left <= 0) done(true);
    }, 1000);
    $(el, '[data-skip]').addEventListener('click', () => done(false));
  });
}
