import { describe, expect, it } from 'vitest';
import { scoreCaptured } from '../src/core/scoring';
import type { YakuId } from '../src/core/types';
import { cards, pi } from './helpers';

/** 먹은 패 → { 족보id: 점수 } */
function yakuOf(...ids: string[]) {
  const r = scoreCaptured({ captured: cards(...ids) });
  return Object.fromEntries(r.yaku.map((y) => [y.id, y.points])) as Partial<Record<YakuId, number>>;
}
const labels = (...ids: string[]) => scoreCaptured({ captured: cards(...ids) }).yaku.map((y) => y.label);

describe('광', () => {
  it('2광은 족보 아님', () => expect(yakuOf('m01_gwang', 'm03_gwang').gwang).toBeUndefined());
  it('삼광 3점', () => {
    expect(yakuOf('m01_gwang', 'm03_gwang', 'm08_gwang').gwang).toBe(3);
    expect(labels('m01_gwang', 'm03_gwang', 'm08_gwang')).toContain('삼광');
  });
  it('비광 낀 삼광은 2점', () => {
    expect(yakuOf('m01_gwang', 'm03_gwang', 'm12_gwang').gwang).toBe(2);
    expect(labels('m01_gwang', 'm03_gwang', 'm12_gwang')).toContain('비삼광');
  });
  it('사광 4점 (비광 포함이어도 4점)', () => {
    expect(yakuOf('m01_gwang', 'm03_gwang', 'm08_gwang', 'm11_gwang').gwang).toBe(4);
    expect(yakuOf('m01_gwang', 'm03_gwang', 'm08_gwang', 'm12_gwang').gwang).toBe(4);
  });
  it('오광 15점', () => {
    expect(yakuOf('m01_gwang', 'm03_gwang', 'm08_gwang', 'm11_gwang', 'm12_gwang').gwang).toBe(15);
  });
});

describe('고도리', () => {
  it('2·4·8월 새 3장 → 5점', () => expect(yakuOf('m02_yeol', 'm04_yeol', 'm08_yeol').godori).toBe(5));
  it('2장만 있으면 불성립', () => expect(yakuOf('m02_yeol', 'm04_yeol', 'm05_yeol').godori).toBeUndefined());
});

describe('단', () => {
  it('홍단 3점', () => expect(yakuOf('m01_tti', 'm02_tti', 'm03_tti').hongdan).toBe(3));
  it('청단 3점', () => expect(yakuOf('m06_tti', 'm09_tti', 'm10_tti').cheongdan).toBe(3));
  it('초단 3점', () => expect(yakuOf('m04_tti', 'm05_tti', 'm07_tti').chodan).toBe(3));
  it('12월 띠는 초단에 안 들어감', () => {
    expect(yakuOf('m04_tti', 'm05_tti', 'm12_tti').chodan).toBeUndefined();
  });
  it('홍단+청단 동시 성립, 띠 6장 → 띠 2점도 같이', () => {
    const y = yakuOf('m01_tti', 'm02_tti', 'm03_tti', 'm06_tti', 'm09_tti', 'm10_tti');
    expect(y).toMatchObject({ hongdan: 3, cheongdan: 3, tti: 2 });
  });
});

describe('열끗·띠 장수 점수', () => {
  it('열끗 4장은 0점, 5장 1점, 7장 3점', () => {
    expect(yakuOf('m05_yeol', 'm06_yeol', 'm07_yeol', 'm10_yeol').yeol).toBeUndefined();
    expect(yakuOf('m05_yeol', 'm06_yeol', 'm07_yeol', 'm10_yeol', 'm12_yeol').yeol).toBe(1);
    expect(
      yakuOf('m02_yeol', 'm04_yeol', 'm05_yeol', 'm06_yeol', 'm07_yeol', 'm10_yeol', 'm12_yeol').yeol,
    ).toBe(3);
  });
  it('띠 5장 1점 (12월 띠 포함)', () => {
    expect(yakuOf('m01_tti', 'm04_tti', 'm06_tti', 'm10_tti', 'm12_tti').tti).toBe(1);
  });
});

describe('피', () => {
  const nine = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => pi(m));
  it('9장은 0점, 정확히 10장 1점', () => {
    expect(yakuOf(...nine).pi).toBeUndefined();
    expect(yakuOf(...nine, pi(10)).pi).toBe(1);
  });
  it('쌍피는 2장으로 계산: 피 8장 + 쌍피 = 10장', () => {
    const r = scoreCaptured({ captured: cards(...nine.slice(0, 8), 'm11_ssang') });
    expect(r.piCount).toBe(10);
    expect(r.yaku.find((y) => y.id === 'pi')?.points).toBe(1);
  });
  it('피 13장 → 4점', () => {
    expect(yakuOf(...nine, pi(10), 'm11_ssang', 'm11_pi1').pi).toBe(4);
  });
});

describe('국진 자동 선택', () => {
  it('열끗 5장을 채울 수 있으면 열끗으로', () => {
    const r = scoreCaptured({ captured: cards('m05_yeol', 'm06_yeol', 'm07_yeol', 'm10_yeol', 'm09_yeol') });
    expect(r.roles['m09_yeol'].kind).toBe('yeol');
    expect(r.yaku.find((y) => y.id === 'yeol')?.points).toBe(1);
  });
  it('피 8장이면 쌍피로 써서 피 10장', () => {
    const r = scoreCaptured({ captured: cards(...[1, 2, 3, 4, 5, 6, 7, 8].map((m) => pi(m)), 'm09_yeol') });
    expect(r.roles['m09_yeol']).toMatchObject({ kind: 'pi', piValue: 2 });
    expect(r.piCount).toBe(10);
  });
});
