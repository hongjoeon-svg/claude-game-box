import { describe, expect, it } from 'vitest';
import partsJson from '../src/data/parts.json';
import { CATEGORIES, createEntitlements, isPartUnlocked, validateParts, TIER_UNLOCK_REP } from '../src/core';
import { cat } from './helpers';

// 실제 상표·제품명 금지어 (부품/브랜드/게임 이름에 등장하면 안 됨)
const BANNED = [
  'intel', 'amd', 'nvidia', 'geforce', 'radeon', 'ryzen', 'rtx', 'gtx', 'asus', 'msi', 'gigabyte', 'asrock',
  'samsung', 'corsair', 'nzxt', 'noctua', 'lian li', 'seasonic', 'kingston', 'crucial', 'western digital', 'seagate',
  'hynix', 'cooler master', 'thermaltake', 'be quiet', 'arctic', 'deepcool', 'micron',
  '인텔', '엔비디아', '지포스', '라데온', '라이젠', '에이수스', '기가바이트', '애즈락', '삼성', '커세어', '녹투아',
  '하이닉스', '쿨러마스터', '써멀테이크', '딥쿨', '시게이트', '킹스톤', '마이크론',
  'league', 'legends', 'pubg', 'valorant', 'minecraft', 'fifa', 'genshin', 'cyberpunk', 'overwatch', 'maplestory',
  '리그 오브', '배틀그라운드', '발로란트', '마인크래프트', '피파', '원신', '사이버펑크', '오버워치', '메이플',
];

describe('카탈로그 데이터', () => {
  it('스키마 검증을 통과한다', () => {
    expect(validateParts(partsJson as unknown[])).toEqual([]);
  });

  it('잘못된 데이터를 잡아낸다', () => {
    const bad = [
      { id: 'x', category: 'cpu', brand: 'a', name: 'a', tier: 1, cost: 10, msrp: 5, color: 'black', rgb: false, icon: 'i' },
      { id: 'x', category: 'gpu', brand: 'a', name: 'a', tier: 9, cost: 1, msrp: 5, color: 'black', rgb: false, icon: 'i', power: 1, lengthMm: 1, score: 1, vramGB: 1 },
    ];
    const errors = validateParts(bad).join('\n');
    expect(errors).toContain("'socket' 누락");
    expect(errors).toContain('도매가가 시장가 이상');
    expect(errors).toContain('id 중복');
    expect(errors).toContain('티어 범위 오류');
  });

  it('실제 상표를 쓰지 않는다', () => {
    const names = [
      ...cat.parts.flatMap((p) => [p.name, p.brand, p.id]),
      ...cat.games.flatMap((g) => [g.name, g.short]),
    ].map((s) => s.toLowerCase());
    for (const word of BANNED) {
      const hit = names.find((n) => n.includes(word));
      expect(hit, `금지어 '${word}' 발견: ${hit}`).toBeUndefined();
    }
  });

  it('모든 카테고리에 1티어 부품이 있다 (시작하자마자 조립 가능)', () => {
    for (const c of CATEGORIES) {
      expect(cat.byCategory[c].some((p) => p.tier === 1), c).toBe(true);
    }
  });

  it('도매 마진은 8~30% 범위다', () => {
    for (const p of cat.parts) {
      const margin = 1 - p.cost / p.msrp;
      expect(margin, p.id).toBeGreaterThanOrEqual(0.08);
      expect(margin, p.id).toBeLessThanOrEqual(0.3);
    }
  });

  it('카테고리 목록은 시장가 오름차순으로 정렬된다', () => {
    for (const c of CATEGORIES) {
      const prices = cat.byCategory[c].map((p) => p.msrp);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
    }
  });

  it('평판에 따라 티어가 해금된다', () => {
    const t3 = cat.parts.find((p) => p.tier === 3 && !p.pack)!;
    expect(isPartUnlocked(t3, TIER_UNLOCK_REP[3] - 1)).toBe(false);
    expect(isPartUnlocked(t3, TIER_UNLOCK_REP[3])).toBe(true);
  });

  it('팩 전용 부품은 구매해야 열린다', () => {
    const packPart = cat.parts.find((p) => p.pack)!;
    expect(packPart).toBeDefined();
    expect(isPartUnlocked(packPart, 999)).toBe(false);
    expect(isPartUnlocked(packPart, 999, createEntitlements('freemium'))).toBe(false);
    expect(isPartUnlocked(packPart, 999, createEntitlements('freemium', [packPart.pack!]))).toBe(true);
    expect(isPartUnlocked(packPart, 999, createEntitlements('paid'))).toBe(true);
  });

  it('손님 유형은 10종 이상이고 게임 id가 모두 존재한다', () => {
    expect(cat.archetypes.length).toBeGreaterThanOrEqual(10);
    for (const a of cat.archetypes) {
      for (const t of a.targets) for (const g of t.pool ?? []) expect(cat.gamesById.has(g), `${a.id}: ${g}`).toBe(true);
      expect(a.lines.intro.length, a.id).toBeGreaterThan(0);
    }
  });
});
