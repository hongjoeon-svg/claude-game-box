import raw from '../data/cards.json';
import type { CardDef, CardInstance, CardKind, CardTag, Month, MonthDef, SpecialId } from './types';

const KINDS: readonly CardKind[] = ['gwang', 'yeol', 'tti', 'pi'];
const TAGS: readonly CardTag[] = ['bigwang', 'godori', 'hongdan', 'cheongdan', 'chodan', 'gukjin'];

/** JSON 이 규칙에 맞는지 검사. 틀리면 무엇이 틀렸는지 담아 예외를 던짐 */
export function validateCardData(data: { months: unknown[]; cards: unknown[] }): {
  months: MonthDef[];
  cards: CardDef[];
} {
  const errors: string[] = [];
  const months = data.months as MonthDef[];
  const cards = data.cards as CardDef[];

  if (months.length !== 12) errors.push(`월 정의가 12개가 아님: ${months.length}`);
  if (cards.length !== 48) errors.push(`카드가 48장이 아님: ${cards.length}`);

  const ids = new Set<string>();
  const perMonth = new Map<number, number>();
  for (const c of cards) {
    if (ids.has(c.id)) errors.push(`중복 id: ${c.id}`);
    ids.add(c.id);
    if (!Number.isInteger(c.month) || c.month < 1 || c.month > 12) errors.push(`${c.id}: 잘못된 월 ${c.month}`);
    if (!KINDS.includes(c.kind)) errors.push(`${c.id}: 잘못된 종류 ${c.kind}`);
    for (const t of c.tags) if (!TAGS.includes(t)) errors.push(`${c.id}: 잘못된 태그 ${t}`);
    if (c.kind === 'pi' && !(c.pi === 1 || c.pi === 2)) errors.push(`${c.id}: 피는 pi 가 1 또는 2여야 함`);
    if (c.kind !== 'pi' && c.pi !== 0) errors.push(`${c.id}: 피가 아닌데 pi=${c.pi}`);
    perMonth.set(c.month, (perMonth.get(c.month) ?? 0) + 1);
  }
  for (let m = 1; m <= 12; m++) {
    if (perMonth.get(m) !== 4) errors.push(`${m}월 카드가 4장이 아님: ${perMonth.get(m) ?? 0}`);
  }
  if (errors.length) throw new Error(`cards.json 오류:\n- ${errors.join('\n- ')}`);
  return { months, cards };
}

const validated = validateCardData(raw);

export const CARD_DEFS: readonly CardDef[] = validated.cards;
export const MONTH_DEFS: readonly MonthDef[] = validated.months;

const defById = new Map(CARD_DEFS.map((c) => [c.id, c]));

export function getCardDef(id: string): CardDef {
  const def = defById.get(id);
  if (!def) throw new Error(`알 수 없는 카드 id: ${id}`);
  return def;
}

export function getMonthDef(month: Month): MonthDef {
  return MONTH_DEFS[month - 1];
}

let uidCounter = 0;

/** 원본 카드로 덱용 인스턴스를 만듦. uid 를 직접 주면 그대로 씀 (저장 복원·테스트용) */
export function makeCard(defId: string, special?: SpecialId, uid?: string): CardInstance {
  getCardDef(defId); // 존재 확인
  return { uid: uid ?? `${defId}#${++uidCounter}`, defId, ...(special ? { special } : {}) };
}

/** 기본 48장 덱 */
export function makeStandardDeck(): CardInstance[] {
  return CARD_DEFS.map((d) => makeCard(d.id, undefined, d.id));
}
