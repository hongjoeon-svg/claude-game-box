// "오늘"을 정하는 곳. 개발자 모드: ?date=2027-01-01 로 날짜 고정, ?dev 로 개발 도구만 켜기.

import { isValidDateKey, kstDateKey } from '../core/date';

const params = new URLSearchParams(globalThis.location?.search ?? '');
const rawDate = params.get('date');

export const DEV_DATE: string | null = rawDate && isValidDateKey(rawDate) ? rawDate : null;
export const DEV_MODE: boolean = DEV_DATE !== null || params.has('dev');

/** 오늘(KST) 날짜 키. 개발자 모드면 고정 날짜 */
export function todayKey(): string {
  return DEV_DATE ?? kstDateKey();
}
