// 실제 광고 SDK 붙기 전까지 쓰는 '가짜 보상형 광고' 화면

import { $, frag } from './dom';

export function showAdPlaceholder(seconds: number): Promise<boolean> {
  return new Promise((resolve) => {
    const el = frag(`<div class="ad-placeholder" role="dialog" aria-modal="true">
      <div class="ad-box">
        <div class="ad-tag">AD</div>
        <p class="ad-title">보상형 광고 자리</p>
        <p class="ad-desc">실제 광고 SDK 연결 전 개발용 화면이에요.<br>끝까지 보면 힌트가 열려요.</p>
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
