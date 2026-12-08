import { describe, expect, it } from 'vitest';
import raw from '../src/data/cards.json';
import { CARD_DEFS, getCardDef, makeStandardDeck, validateCardData } from '../src/core/cards';

describe('카드 데이터', () => {
  it('48장, 월마다 4장', () => {
    expect(CARD_DEFS).toHaveLength(48);
    for (let m = 1; m <= 12; m++) expect(CARD_DEFS.filter((c) => c.month === m)).toHaveLength(4);
  });

  it('종류별 장수: 광 5, 열끗 9, 띠 10, 피 24장 (쌍피 2장 포함)', () => {
    const count = (k: string) => CARD_DEFS.filter((c) => c.kind === k).length;
    expect(count('gwang')).toBe(5);
    expect(count('yeol')).toBe(9);
    expect(count('tti')).toBe(10);
    expect(count('pi')).toBe(24);
    expect(CARD_DEFS.filter((c) => c.pi === 2).map((c) => c.id).sort()).toEqual(['m11_ssang', 'm12_ssang']);
    // 피 장수 합 = 일반 피 22 + 쌍피 2×2 = 26
    expect(CARD_DEFS.reduce((s, c) => s + c.pi, 0)).toBe(26);
  });

  it('광은 1·3·8·11·12월, 비광은 12월', () => {
    expect(CARD_DEFS.filter((c) => c.kind === 'gwang').map((c) => c.month)).toEqual([1, 3, 8, 11, 12]);
    expect(CARD_DEFS.filter((c) => c.tags.includes('bigwang')).map((c) => c.id)).toEqual(['m12_gwang']);
  });

  it('족보 그룹 구성', () => {
    const monthsWith = (tag: string) =>
      CARD_DEFS.filter((c) => c.tags.includes(tag as never)).map((c) => c.month);
    expect(monthsWith('godori')).toEqual([2, 4, 8]);
    expect(monthsWith('hongdan')).toEqual([1, 2, 3]);
    expect(monthsWith('cheongdan')).toEqual([6, 9, 10]);
    expect(monthsWith('chodan')).toEqual([4, 5, 7]);
    expect(monthsWith('gukjin')).toEqual([9]);
    // 12월 띠는 어느 단에도 속하지 않음
    expect(getCardDef('m12_tti').tags).toEqual([]);
  });

  it('id 가 겹치지 않고 기본 덱은 48장', () => {
    expect(new Set(CARD_DEFS.map((c) => c.id)).size).toBe(48);
    expect(makeStandardDeck()).toHaveLength(48);
  });

  it('잘못된 데이터는 검증에서 걸림', () => {
    const broken = { months: raw.months, cards: raw.cards.slice(0, 47) };
    expect(() => validateCardData(broken)).toThrow(/48장/);
    const badPi = { months: raw.months, cards: raw.cards.map((c, i) => (i === 0 ? { ...c, pi: 1 } : c)) };
    expect(() => validateCardData(badPi)).toThrow(/피가 아닌데/);
  });
});
