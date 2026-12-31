import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayIndex,
  diffDays,
  EPOCH_DATE,
  formatCountdown,
  formatKoreanDate,
  isValidDateKey,
  kstDateKey,
  msUntilNextKstMidnight,
  puzzleNumber,
} from '../src/core/date';

describe('KST 날짜', () => {
  it('UTC 14:59 는 KST 23:59 — 아직 같은 날', () => {
    expect(kstDateKey(Date.UTC(2026, 11, 21, 14, 59, 59))).toBe('2026-12-21');
  });
  it('UTC 15:00 는 KST 다음 날 0시', () => {
    expect(kstDateKey(Date.UTC(2026, 11, 21, 15, 0, 0))).toBe('2026-12-22');
  });
  it('기기 시간대(TZ)와 상관없이 같은 결과 — epoch ms 만 사용', () => {
    // 뉴욕 2026-12-21 10:30(EST, UTC-5) = UTC 15:30 → 서울은 이미 22일
    const ny = Date.UTC(2026, 11, 21, 15, 30);
    expect(kstDateKey(ny)).toBe('2026-12-22');
  });
  it('자정까지 남은 시간', () => {
    expect(msUntilNextKstMidnight(Date.UTC(2026, 11, 21, 14, 0, 0))).toBe(60 * 60 * 1000);
    expect(msUntilNextKstMidnight(Date.UTC(2026, 11, 21, 15, 0, 0))).toBe(24 * 60 * 60 * 1000);
  });
  it('날짜 산술·검증', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(diffDays('2026-12-01', '2027-01-01')).toBe(31);
    expect(isValidDateKey('2027-02-29')).toBe(false);
    expect(isValidDateKey('2028-02-29')).toBe(true);
    expect(isValidDateKey('2027-1-1')).toBe(false);
  });
  it('회차 번호', () => {
    expect(dayIndex(EPOCH_DATE)).toBe(0);
    expect(puzzleNumber(EPOCH_DATE)).toBe(1);
    expect(puzzleNumber('2026-12-21')).toBe(21);
  });
  it('표시 형식', () => {
    expect(formatKoreanDate('2026-12-21')).toBe('12월 21일 (월)');
    expect(formatCountdown(3 * 3600_000 + 5 * 60_000 + 9_000)).toBe('03:05:09');
  });
});
