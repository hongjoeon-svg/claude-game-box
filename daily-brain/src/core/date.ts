// 한국 시간(KST, UTC+9) 기준 날짜 계산.
// 기기 시간대와 상관없이 epoch ms 에 9시간을 더한 뒤 UTC 게터로 읽는다 → 뉴욕에서도 서울 날짜.
// 한국은 서머타임이 없어서 고정 +9 시간이면 충분하다.

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** 뇌풀기 #1 이 나온 날 (이 날짜 이전에는 문제가 없음) */
export const EPOCH_DATE = '2026-12-01';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDateKey(s: string): boolean {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d;
}

/** 'YYYY-MM-DD' → 그 날 0시를 UTC 날짜로 본 ms (날짜 산술 전용, 실제 시각 아님) */
function dateKeyToUtcMs(key: string): number {
  const m = DATE_RE.exec(key);
  if (!m) throw new Error(`잘못된 날짜: ${key}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function utcMsToDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** 지금 이 순간의 한국 날짜 */
export function kstDateKey(nowMs: number = Date.now()): string {
  return utcMsToDateKey(nowMs + KST_OFFSET_MS);
}

export function addDays(key: string, n: number): string {
  return utcMsToDateKey(dateKeyToUtcMs(key) + n * DAY_MS);
}

/** b - a (일) */
export function diffDays(a: string, b: string): number {
  return Math.round((dateKeyToUtcMs(b) - dateKeyToUtcMs(a)) / DAY_MS);
}

/** EPOCH 로부터 며칠째인지 (EPOCH 당일 = 0) */
export function dayIndex(key: string): number {
  return diffDays(EPOCH_DATE, key);
}

/** 공유 카드에 쓰는 회차 번호 (EPOCH 당일 = #1) */
export function puzzleNumber(key: string): number {
  return dayIndex(key) + 1;
}

/** 다음 한국 시간 자정까지 남은 ms */
export function msUntilNextKstMidnight(nowMs: number = Date.now()): number {
  const kst = nowMs + KST_OFFSET_MS;
  return DAY_MS - (((kst % DAY_MS) + DAY_MS) % DAY_MS);
}

/** 0~6 (일~토) */
export function weekday(key: string): number {
  return new Date(dateKeyToUtcMs(key)).getUTCDay();
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** '12월 21일 (월)' */
export function formatKoreanDate(key: string): string {
  const [, mo, d] = key.split('-').map(Number);
  return `${mo}월 ${d}일 (${WEEKDAYS[weekday(key)]})`;
}

/** 'HH:MM:SS' */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}
