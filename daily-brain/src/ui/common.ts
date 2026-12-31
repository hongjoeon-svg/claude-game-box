// 여러 화면이 같이 쓰는 조각

import { ICONS } from './art';
import { esc } from './dom';
import { CATEGORIES } from '../core/types';
import type { DayResult } from '../core/types';
import type { App } from '../app';

export function topbar(app: App, title: string, opts: { back?: boolean; right?: string } = {}): string {
  return `<header class="topbar">
    ${opts.back ? `<button class="icon-btn" data-nav="home" aria-label="뒤로">${ICONS.back}</button>` : '<span class="icon-spacer"></span>'}
    <h2 class="topbar-title">${esc(title)}</h2>
    ${opts.right ?? '<span class="icon-spacer"></span>'}
  </header>${app.devMode ? devBadge(app) : ''}`;
}

export function devBadge(app: App): string {
  return `<div class="dev-badge">개발자 모드 · 오늘 = ${esc(app.today())}</div>`;
}

/** data-nav="화면" 버튼 연결 */
export function bindNav(app: App, root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[data-nav]').forEach((b) =>
    b.addEventListener('click', () => app.go(b.dataset.nav as Parameters<App['go']>[0])),
  );
}

/** 결재란: 카테고리 5칸 + 결과 도장 */
export function approvalLine(result?: DayResult, size: 'md' | 'sm' = 'md'): string {
  return `<div class="approval ${size}" role="list">
    ${CATEGORIES.map((c, i) => {
      const a = result?.answers[i];
      const stamp = a ? `<span class="mini-stamp ${a.correct ? 'ok' : 'no'}">${a.correct ? '승인' : '반려'}</span>` : '';
      const label = a ? `${c.name} ${a.correct ? '정답' : '오답'}` : c.name;
      return `<div class="approval-cell" role="listitem" aria-label="${esc(label)}">
        <div class="approval-head">${esc(c.short)}</div>
        <div class="approval-body">${stamp || `<span class="approval-emoji">${c.emoji}</span>`}</div>
      </div>`;
    }).join('')}
  </div>`;
}
