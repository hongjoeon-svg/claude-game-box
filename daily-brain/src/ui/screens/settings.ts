import type { App } from '../../app';
import { ICONS } from '../art';
import { $, confirmSheet, esc, frag, toast } from '../dom';
import { bindNav, topbar } from '../common';
import { addDays } from '../../core/date';
import { notificationsSupported, REMINDER_BODY, REMINDER_TITLE } from '../../platform/notifications';
import type { ThemeSetting } from '../../game/save';
import { sfx } from '../../platform/sound';
import { hapticSuccess } from '../../platform/haptics';

const VERSION = '0.1.0';

export function renderSettings(app: App): void {
  const s = app.data.settings;
  const sw = (key: string, on: boolean) =>
    `<label class="switch"><input type="checkbox" data-key="${key}" ${on ? 'checked' : ''}><span class="knob"></span></label>`;
  const themeBtn = (v: ThemeSetting, label: string) =>
    `<button class="seg-btn ${s.theme === v ? 'on' : ''}" data-theme="${v}">${label}</button>`;

  const devLinks = app.devMode
    ? `<section class="panel dev">
        <h3 class="panel-title">개발자 모드</h3>
        <p class="panel-foot">주소 뒤에 <code>?date=YYYY-MM-DD</code> 를 붙이면 그 날짜(KST)를 오늘로 보고 동작해요. 개발자 모드 기록은 실제 기록과 따로 저장돼요.</p>
        <div class="row2">
          <a class="btn ghost" href="?date=${addDays(app.today(), -1)}">← 하루 전</a>
          <a class="btn ghost" href="?date=${addDays(app.today(), 1)}">하루 뒤 →</a>
        </div>
        <a class="btn link" href="./">개발자 모드 끄기</a>
      </section>`
    : '';

  const el = frag(`<section class="screen settings">
    ${topbar(app, '설정', { back: true })}
    <section class="panel">
      <div class="set-row">
        <span class="set-label">${ICONS.bell}<span>아침 알림<small>${esc(REMINDER_TITLE)}</small></span></span>
        ${sw('notify', s.notify)}
      </div>
      <div class="set-row ${s.notify ? '' : 'muted'}">
        <span class="set-label"><span>알림 시간</span></span>
        <input class="time-input" type="time" value="${esc(s.notifyTime)}" data-time ${s.notify ? '' : 'disabled'}>
      </div>
      ${notificationsSupported() ? '' : '<p class="panel-foot">알림은 iOS 앱에서 동작해요. 웹에서는 시간만 저장돼요.</p>'}
    </section>

    <section class="panel">
      <div class="set-row"><span class="set-label"><span>사운드</span></span>${sw('sound', s.sound)}</div>
      <div class="set-row"><span class="set-label"><span>진동 (햅틱)</span></span>${sw('haptics', s.haptics)}</div>
      <div class="set-row">
        <span class="set-label"><span>화면 테마</span></span>
        <div class="segmented">${themeBtn('system', '시스템')}${themeBtn('light', '라이트')}${themeBtn('dark', '다크')}</div>
      </div>
    </section>

    <section class="panel">
      <button class="btn danger-ghost" data-reset>데이터 초기화</button>
      <p class="panel-foot">모든 기록·연속 출석·통계가 지워져요. 설정은 유지돼요.</p>
    </section>

    ${devLinks}

    <p class="about">하루 한 판 직장인 뇌풀기 v${VERSION}<br>모든 기록은 이 기기에만 저장돼요 (서버 없음)</p>
  </section>`);
  app.root.appendChild(el);
  bindNav(app, el);

  el.querySelectorAll<HTMLInputElement>('input[data-key]').forEach((inp) =>
    inp.addEventListener('change', () => {
      const k = inp.dataset.key as 'notify' | 'sound' | 'haptics';
      s[k] = inp.checked;
      app.persist();
      app.applySettings();
      if (k === 'notify') {
        app.go('settings');
        if (inp.checked) toast(`매일 ${s.notifyTime}에 알려 드릴게요 — "${REMINDER_BODY}"`);
      }
      if (k === 'sound' && inp.checked) {
        sfx.unlock();
        sfx.correct();
      }
      if (k === 'haptics' && inp.checked) hapticSuccess();
    }),
  );
  $(el, '[data-time]').addEventListener('change', (e) => {
    const v = (e.target as HTMLInputElement).value;
    if (!/^\d{2}:\d{2}$/.test(v)) return;
    s.notifyTime = v;
    app.persist();
    app.applySettings();
    toast(`알림 시간: 매일 ${v}`);
  });
  el.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach((b) =>
    b.addEventListener('click', () => {
      s.theme = b.dataset.theme as ThemeSetting;
      app.persist();
      app.applySettings(false);
      app.go('settings');
    }),
  );
  $(el, '[data-reset]').addEventListener('click', async () => {
    const ok = await confirmSheet('정말 초기화할까요?', '연속 출석, 통계, 지난 기록이 모두 사라지고 되돌릴 수 없어요.', '초기화', true);
    if (!ok) return;
    await app.save.reset();
    app.session = null;
    app.lastResult = null;
    toast('데이터를 초기화했어요');
    app.go('home');
  });
}
