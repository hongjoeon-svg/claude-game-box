// 공유 텍스트 (카톡 붙여넣기용). 정답·문제 내용은 절대 넣지 않는다 (스포 방지).

import type { DayResult } from './types';
import { correctCount, totalSeconds } from './scoring';

export function resultEmojis(r: DayResult): string {
  return r.answers.map((a) => (a.correct ? '🟩' : '🟥')).join('');
}

export interface ShareOptions {
  streak?: number;
  /** 지난 문제 다시 풀기 결과 */
  archive?: boolean;
  /** 마지막 줄에 붙일 앱 링크 (없으면 생략) */
  link?: string;
}

export function buildShareText(r: DayResult, opts: ShareOptions = {}): string {
  const lines = [
    `뇌풀기 #${r.puzzle}${opts.archive ? ' (복습)' : ''} 🧠 ${correctCount(r)}/${r.answers.length}`,
    resultEmojis(r),
  ];
  const meta = [`⏱ ${totalSeconds(r)}초`];
  if (!opts.archive && opts.streak && opts.streak > 0) meta.push(`🔥 ${opts.streak}일 연속`);
  lines.push(meta.join(' | '));
  if (opts.link) lines.push(opts.link);
  return lines.join('\n');
}
