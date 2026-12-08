import { describe, expect, it } from 'vitest';
import { BOSSES } from '../src/core/bosses';
import type { Modifier } from '../src/core/modifiers';
import { RELICS } from '../src/core/relics';
import { scoreCaptured } from '../src/core/scoring';
import { cards, pi } from './helpers';

const SAMGWANG = ['m01_gwang', 'm03_gwang', 'm08_gwang'];
const NINE_PI = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => pi(m));

describe('칩 × 배율', () => {
  it('빈 패는 0점', () => {
    const r = scoreCaptured({ captured: [] });
    expect(r).toMatchObject({ total: 0, chips: 0, mult: 1, yaku: [] });
  });

  it('족보 없으면 배율 1: 피 2장 + 띠 1장 = 칩 16', () => {
    const r = scoreCaptured({ captured: cards(pi(1), pi(2), 'm12_tti') });
    expect(r).toMatchObject({ chips: 16, mult: 1, total: 16 });
  });

  it('삼광: 칩 60 × 배율 (1+3) = 240', () => {
    const r = scoreCaptured({ captured: cards(...SAMGWANG) });
    expect(r).toMatchObject({ chips: 60, mult: 4, total: 240 });
  });

  it('쌍피 칩은 6', () => {
    expect(scoreCaptured({ captured: cards('m11_ssang') }).chips).toBe(6);
  });

  it('여러 족보 배율이 모두 더해짐: 삼광 + 홍단 + 피 11장', () => {
    const r = scoreCaptured({
      captured: cards(...SAMGWANG, 'm01_tti', 'm02_tti', 'm03_tti', ...NINE_PI, 'm11_ssang'),
    });
    // 배율 = 1 + 3 + 3 + 2 = 9, 칩 = 60 + 30 + 27 + 6 = 123
    expect(r).toMatchObject({ chips: 123, mult: 9, total: 1107 });
  });

  it('연출 로그의 마지막 누적값 = 최종 칩·배율, 카드 한 장마다 칩 단계가 있음', () => {
    const r = scoreCaptured({ captured: cards(...SAMGWANG, 'm01_tti', 'm02_tti', 'm03_tti') });
    const last = r.steps[r.steps.length - 1];
    expect(last.chips).toBe(r.chips);
    expect(last.mult).toBe(r.mult);
    expect(r.steps.filter((s) => s.source === 'card')).toHaveLength(6);
    expect(r.steps.filter((s) => s.source === 'yaku').map((s) => s.label)).toEqual(['삼광', '홍단']);
    // 칩 단계가 모두 끝난 뒤 배율 단계가 나옴
    const firstMult = r.steps.findIndex((s) => s.op === 'mult');
    expect(r.steps.slice(firstMult).every((s) => s.op !== 'chips' || s.source !== 'card')).toBe(true);
  });

  it('족보 강화 레벨: 삼광 Lv.3 → 칩 +60, 배율 +4', () => {
    const r = scoreCaptured({ captured: cards(...SAMGWANG), yakuLevels: { gwang: 3 } });
    expect(r).toMatchObject({ chips: 120, mult: 8, total: 960 });
  });
});

describe('특수 패', () => {
  it('황금 피는 피 2장 취급: 피 8장 + 황금 피 = 10장', () => {
    const r = scoreCaptured({ captured: cards(...NINE_PI.slice(0, 8), 'm10_pi1:golden_pi') });
    expect(r.piCount).toBe(10);
    expect(r.yaku.find((y) => y.id === 'pi')?.points).toBe(1);
    expect(r.steps.find((s) => s.cardUid === 'm10_pi1:golden_pi')?.amount).toBe(6);
  });

  it('황금 쌍피는 3장', () => {
    expect(scoreCaptured({ captured: cards('m11_ssang:golden_pi') }).piCount).toBe(3);
  });

  it('와일드 광: 광 2장 + 와일드 → 삼광 (비광 아님)', () => {
    const r = scoreCaptured({ captured: cards('m01_gwang', 'm12_gwang', 'm05_tti:wild_gwang') });
    expect(r.roles['m05_tti:wild_gwang'].kind).toBe('gwang');
    // 비광이 있으므로 비삼광 2점
    expect(r.yaku[0]).toMatchObject({ id: 'gwang', points: 2 });
  });

  it('와일드 광은 원래 카드로 쓰는 게 더 좋으면 그대로 둠 (부적까지 고려)', () => {
    const captured = cards('m01_gwang', 'm08_gwang', 'm01_tti', 'm02_tti', 'm03_tti:wild_gwang');
    // 부적 없음: 광으로 → 칩 80 × 4 = 320 > 띠로 → 칩 70 × 4 = 280
    expect(scoreCaptured({ captured }).roles['m03_tti:wild_gwang'].kind).toBe('gwang');
    // 홍단 +3 부적: 띠로 → 70 × 7 = 490 > 320
    const r = scoreCaptured({ captured, modifiers: [RELICS.hongdan_mult3] });
    expect(r.roles['m03_tti:wild_gwang'].kind).toBe('tti');
    expect(r.total).toBe(490);
  });

  it('복사 패: 새 2장 + 복사 → 고도리', () => {
    const r = scoreCaptured({ captured: cards('m02_yeol', 'm04_yeol', 'm01_pi1:copy') });
    expect(r.roles['m01_pi1:copy']).toMatchObject({ kind: 'yeol', tags: ['godori'] });
    expect(r.yaku.map((y) => y.id)).toEqual(['godori']);
  });

  it('복사 패가 너무 많아 경우의 수가 폭발해도 멈추지 않고 계산', () => {
    const many = [
      ...SAMGWANG,
      'm02_yeol',
      'm04_yeol',
      'm09_yeol',
      'm01_tti',
      'm06_tti',
      ...[1, 2, 3, 4, 5, 6, 7].map((m) => `${pi(m)}:copy`),
    ];
    const t = performance.now();
    const r = scoreCaptured({ captured: cards(...many) });
    expect(performance.now() - t).toBeLessThan(2000);
    expect(r.total).toBeGreaterThan(scoreCaptured({ captured: cards(...many.slice(0, 8)) }).total);
  });
});

describe('부적', () => {
  it('우산 부적: 비광 낀 삼광도 3점', () => {
    const r = scoreCaptured({ captured: cards('m01_gwang', 'm03_gwang', 'm12_gwang'), modifiers: [RELICS.bigwang_full] });
    expect(r.yaku[0]).toMatchObject({ label: '삼광', points: 3 });
  });

  it('붉은 매듭: 홍단 완성 시 배율 +3, 연출 단계에 부적 이름이 남음', () => {
    const r = scoreCaptured({ captured: cards('m01_tti', 'm02_tti', 'm03_tti'), modifiers: [RELICS.hongdan_mult3] });
    expect(r.mult).toBe(7);
    expect(r.steps.find((s) => s.modifierId === 'hongdan_mult3')).toMatchObject({ op: 'mult', amount: 3 });
  });

  it('붉은 매듭은 홍단이 없으면 아무 일도 안 함', () => {
    const r = scoreCaptured({ captured: cards(...SAMGWANG), modifiers: [RELICS.hongdan_mult3] });
    expect(r.mult).toBe(4);
  });

  it('모래시계: 남은 턴당 칩 +10', () => {
    const r = scoreCaptured({
      captured: cards(...SAMGWANG),
      modifiers: [RELICS.turns_left_chips10],
      state: { turnsLeft: 3 },
    });
    expect(r).toMatchObject({ chips: 90, total: 360 });
  });

  it('부적 순서가 결과를 바꿈: +2 배율 → ×2 와 ×2 → +2', () => {
    const plus2: Modifier = { id: 'p', name: '+2', description: '', source: 'relic', onFinal: (a) => a.addMult(2, '+2') };
    const times2: Modifier = { id: 'x', name: 'x2', description: '', source: 'relic', onFinal: (a) => a.xMult(2, 'x2') };
    const captured = cards(...SAMGWANG); // 칩 60, 배율 4
    expect(scoreCaptured({ captured, modifiers: [plus2, times2] }).total).toBe(60 * 12);
    expect(scoreCaptured({ captured, modifiers: [times2, plus2] }).total).toBe(60 * 10);
  });
});

describe('보스 규칙', () => {
  it('쌍피 무효: 피 8장 + 쌍피 = 9장 → 피 족보 없음', () => {
    const r = scoreCaptured({ captured: cards(...NINE_PI.slice(0, 8), 'm11_ssang'), modifiers: [BOSSES.no_ssangpi] });
    expect(r.piCount).toBe(9);
    expect(r.yaku.find((y) => y.id === 'pi')).toBeUndefined();
  });

  it('쌍피 무효면 국진도 쌍피 이득이 없음', () => {
    const r = scoreCaptured({ captured: cards(...NINE_PI.slice(0, 8), 'm09_yeol'), modifiers: [BOSSES.no_ssangpi] });
    expect(r.piCount).toBeLessThan(10);
  });

  it('광 점수 절반: 삼광 3→1점, 광 칩 20→10', () => {
    const r = scoreCaptured({ captured: cards(...SAMGWANG), modifiers: [BOSSES.half_gwang] });
    expect(r).toMatchObject({ chips: 30, mult: 2, total: 60 });
  });

  it('보스 + 부적 동시: 광 절반 상태에서 우산 부적 → 비삼광도 3점 → 절반 1점', () => {
    const r = scoreCaptured({
      captured: cards('m01_gwang', 'm03_gwang', 'm12_gwang'),
      modifiers: [RELICS.bigwang_full, BOSSES.half_gwang],
    });
    expect(r.yaku[0].points).toBe(1);
  });
});
