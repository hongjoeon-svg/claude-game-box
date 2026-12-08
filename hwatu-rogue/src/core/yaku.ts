// 고스톱 족보 판정. 입력은 "카드 uid + 그 카드가 맡은 역할" 목록.
import type { CardDef, Role, SpecialId, YakuId, YakuResult } from './types';

/** 족보 판정 규칙. 부적·보스가 이 값을 바꿔서 규칙을 비틈 */
export interface YakuRules {
  /** true 면 비광이 낀 3광도 3점 (기본은 2점) */
  biGwangFull: boolean;
  /** 열끗 점수가 시작되는 장수 (기본 5) */
  yeolMin: number;
  /** 띠 점수가 시작되는 장수 (기본 5) */
  ttiMin: number;
  /** 피 점수가 시작되는 장수 (기본 10) */
  piMin: number;
}

export const DEFAULT_RULES: Readonly<YakuRules> = {
  biGwangFull: false,
  yeolMin: 5,
  ttiMin: 5,
  piMin: 10,
};

export interface RoleEntry {
  uid: string;
  role: Role;
}

export const YAKU_NAMES: Record<YakuId, string> = {
  gwang: '광',
  godori: '고도리',
  hongdan: '홍단',
  cheongdan: '청단',
  chodan: '초단',
  yeol: '열끗',
  tti: '띠',
  pi: '피',
};

/** 족보 표시 순서 (점수 연출도 이 순서) */
export const YAKU_ORDER: readonly YakuId[] = [
  'gwang',
  'godori',
  'hongdan',
  'cheongdan',
  'chodan',
  'yeol',
  'tti',
  'pi',
];

/** 카드 원본 + 특수 효과로 기본 역할을 만듦 */
export function baseRole(def: CardDef, special?: SpecialId): Role {
  const role: Role = { kind: def.kind, tags: [...def.tags], piValue: def.pi, label: def.name };
  if (special === 'golden_pi' && def.kind === 'pi') {
    role.piValue += 1;
    role.label = `황금 ${def.name}`;
  }
  return role;
}

/** 일반 광 역할 (와일드 광용) */
export const WILD_GWANG_ROLE: Role = { kind: 'gwang', tags: [], piValue: 0, label: '와일드 광' };

/** 국진(9월 열끗)을 쌍피로 쓸 때의 역할 */
export const GUKJIN_AS_PI_ROLE: Role = { kind: 'pi', tags: [], piValue: 2, label: '국진 → 쌍피' };

export function evaluateYaku(entries: readonly RoleEntry[], rules: YakuRules = DEFAULT_RULES): YakuResult[] {
  const results: YakuResult[] = [];
  const of = (pred: (r: Role) => boolean) => entries.filter((e) => pred(e.role));
  const uids = (list: RoleEntry[]) => list.map((e) => e.uid);

  // 광
  const gwang = of((r) => r.kind === 'gwang');
  if (gwang.length >= 3) {
    const hasBi = gwang.some((e) => e.role.tags.includes('bigwang'));
    let points: number;
    let label: string;
    if (gwang.length >= 5) {
      points = 15;
      label = '오광';
    } else if (gwang.length === 4) {
      points = 4;
      label = '사광';
    } else if (hasBi && !rules.biGwangFull) {
      points = 2;
      label = '비삼광';
    } else {
      points = 3;
      label = '삼광';
    }
    results.push({ id: 'gwang', label, points, cardUids: uids(gwang) });
  }

  // 고도리
  const godori = of((r) => r.tags.includes('godori'));
  if (godori.length >= 3) results.push({ id: 'godori', label: '고도리', points: 5, cardUids: uids(godori) });

  // 홍단·청단·초단
  for (const dan of ['hongdan', 'cheongdan', 'chodan'] as const) {
    const list = of((r) => r.kind === 'tti' && r.tags.includes(dan));
    if (list.length >= 3) results.push({ id: dan, label: YAKU_NAMES[dan], points: 3, cardUids: uids(list) });
  }

  // 열끗
  const yeol = of((r) => r.kind === 'yeol');
  if (yeol.length >= rules.yeolMin) {
    results.push({
      id: 'yeol',
      label: `열끗 ${yeol.length}장`,
      points: yeol.length - rules.yeolMin + 1,
      cardUids: uids(yeol),
    });
  }

  // 띠
  const tti = of((r) => r.kind === 'tti');
  if (tti.length >= rules.ttiMin) {
    results.push({
      id: 'tti',
      label: `띠 ${tti.length}장`,
      points: tti.length - rules.ttiMin + 1,
      cardUids: uids(tti),
    });
  }

  // 피 (쌍피는 2장으로 계산)
  const pi = of((r) => r.kind === 'pi');
  const piCount = pi.reduce((s, e) => s + e.role.piValue, 0);
  if (piCount >= rules.piMin) {
    results.push({
      id: 'pi',
      label: `피 ${piCount}장`,
      points: piCount - rules.piMin + 1,
      cardUids: uids(pi),
    });
  }

  return results;
}

/** 피 장수 합 (화면 표시용) */
export function countPi(entries: readonly RoleEntry[]): number {
  return entries.filter((e) => e.role.kind === 'pi').reduce((s, e) => s + e.role.piValue, 0);
}
