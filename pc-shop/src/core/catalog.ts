import type { Archetype, Category, GameDef, Part, PartOf, Tier } from './types';
import { CATEGORIES } from './types';
import type { Entitlements } from './entitlements';

/** 평판이 이 값 이상이면 해당 티어 부품이 도매 목록에 등장 */
export const TIER_UNLOCK_REP: Record<Tier, number> = { 1: 0, 2: 15, 3: 40, 4: 80, 5: 140 };

export interface Catalog {
  parts: Part[];
  byId: Map<string, Part>;
  byCategory: { [C in Category]: PartOf<C>[] };
  games: GameDef[];
  gamesById: Map<string, GameDef>;
  archetypes: Archetype[];
  archetypesById: Map<string, Archetype>;
}

const REQUIRED_FIELDS: Record<Category, string[]> = {
  cpu: ['socket', 'tdp', 'single', 'multi', 'igpu', 'stockCooler'],
  mobo: ['socket', 'formFactor', 'ramType', 'ramSlots', 'm2Slots'],
  ram: ['ramType', 'capacityGB', 'sticks'],
  gpu: ['power', 'lengthMm', 'score', 'vramGB'],
  ssd: ['iface', 'capacityGB', 'speed'],
  psu: ['wattage', 'grade'],
  case: ['forms', 'maxGpuMm', 'maxCoolerMm', 'radiatorMm', 'airflow'],
  cooler: ['type', 'capacityW', 'heightMm', 'radiatorMm', 'sockets', 'noise'],
};
const BASE_FIELDS = ['id', 'category', 'brand', 'name', 'tier', 'cost', 'msrp', 'color', 'rgb', 'icon'];

/** 데이터 오류 목록을 돌려줍니다. 빈 배열이면 정상 */
export function validateParts(raw: unknown[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const p of raw as Record<string, unknown>[]) {
    const id = String(p.id ?? '(id 없음)');
    for (const f of BASE_FIELDS) if (p[f] === undefined) errors.push(`${id}: '${f}' 누락`);
    const cat = p.category as Category;
    if (!CATEGORIES.includes(cat)) { errors.push(`${id}: 알 수 없는 카테고리 ${cat}`); continue; }
    for (const f of REQUIRED_FIELDS[cat]) if (p[f] === undefined) errors.push(`${id}: '${f}' 누락`);
    if (seen.has(id)) errors.push(`${id}: id 중복`);
    seen.add(id);
    if (typeof p.cost === 'number' && typeof p.msrp === 'number' && p.cost >= p.msrp)
      errors.push(`${id}: 도매가가 시장가 이상`);
    if (![1, 2, 3, 4, 5].includes(p.tier as number)) errors.push(`${id}: 티어 범위 오류`);
  }
  return errors;
}

export function createCatalog(rawParts: unknown[], games: GameDef[], archetypes: Archetype[]): Catalog {
  const errors = validateParts(rawParts);
  if (errors.length) throw new Error('부품 데이터 오류:\n' + errors.join('\n'));
  const parts = rawParts as Part[];
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, [] as Part[]])) as unknown as Catalog['byCategory'];
  for (const p of parts) (byCategory[p.category] as Part[]).push(p);
  for (const c of CATEGORIES) (byCategory[c] as Part[]).sort((a, b) => a.msrp - b.msrp);
  return {
    parts,
    byId: new Map(parts.map((p) => [p.id, p])),
    byCategory,
    games,
    gamesById: new Map(games.map((g) => [g.id, g])),
    archetypes,
    archetypesById: new Map(archetypes.map((a) => [a.id, a])),
  };
}

export function isPartUnlocked(part: Part, reputation: number, ent?: Entitlements): boolean {
  if (reputation < TIER_UNLOCK_REP[part.tier]) return false;
  if (part.pack && !(ent?.has(part.pack) ?? false)) return false;
  return true;
}

/** 현재 평판·구매 상태로 쓸 수 있는 부품만 남긴 카탈로그 필터 */
export function unlockedFilter(reputation: number, ent?: Entitlements): (p: Part) => boolean {
  return (p) => isPartUnlocked(p, reputation, ent);
}

export function partById<C extends Category>(cat: Catalog, id: string, category?: C): PartOf<C> {
  const p = cat.byId.get(id);
  if (!p) throw new Error(`부품 없음: ${id}`);
  if (category && p.category !== category) throw new Error(`${id} 는 ${category} 가 아님`);
  return p as PartOf<C>;
}
