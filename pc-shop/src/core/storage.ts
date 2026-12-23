// 저장: 키-값 저장소 래퍼 + 저장 파일 직렬화/검증
// 저장소는 비동기 인터페이스라 Capacitor Preferences(@capacitor/preferences)로 그대로 바꿀 수 있습니다.
import type { Catalog } from './catalog';
import type { Inventory } from './inventory';
import { newSessionState, type SessionState } from './session';
import { decorDef, upgradeDef, MAX_SHOP_LEVEL, type UpgradeId } from './shop';

/** Capacitor Preferences 와 같은 모양의 최소 인터페이스 */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async get(k) { return data.get(k) ?? null; },
    async set(k, v) { data.set(k, v); },
    async remove(k) { data.delete(k); },
  };
}

export const SAVE_VERSION = 1;

export interface SaveFile {
  version: number;
  savedAt: number;
  state: SessionState;
}

export function serializeSave(state: SessionState, now = Date.now()): string {
  const file: SaveFile = { version: SAVE_VERSION, savedAt: now, state };
  return JSON.stringify(file);
}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** 알 수 없는 부품 id·음수 수량을 걸러낸 재고 */
function cleanInventory(cat: Catalog, raw: unknown): Inventory {
  const out: Inventory = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, n] of Object.entries(raw as Record<string, unknown>)) {
    const q = Math.floor(num(n, 0));
    if (cat.byId.has(id) && q > 0) out[id] = q;
  }
  return out;
}

/**
 * 저장 파일 → 세션 상태. 망가졌거나 버전이 미래면 null.
 * 데이터가 바뀌어 없어진 부품·아이템은 조용히 버리고, 빠진 필드는 기본값으로 채움.
 */
export function parseSave(cat: Catalog, json: string | null): { state: SessionState; savedAt: number } | null {
  if (!json) return null;
  let file: Partial<SaveFile>;
  try { file = JSON.parse(json); } catch { return null; }
  if (!file || typeof file !== 'object' || !file.state || typeof file.state !== 'object') return null;
  if (num(file.version, 0) > SAVE_VERSION) return null;
  const raw = file.state as Partial<SessionState>;
  const base = newSessionState(cat);
  const state: SessionState = {
    ...base,
    money: num(raw.money, base.money),
    reputation: Math.max(0, num(raw.reputation, 0)),
    seed: num(raw.seed, 1),
    served: num(raw.served, 0),
    sold: num(raw.sold, 0),
    day: Math.max(0, Math.floor(num(raw.day, 0))),
    minute: num(raw.minute, base.minute),
    phase: raw.phase === 'open' ? 'open' : 'closed',
    inventory: cleanInventory(cat, raw.inventory),
    pending: raw.pending === undefined ? base.pending : cleanInventory(cat, raw.pending),
    orderedTonight: !!raw.orderedTonight,
    shopLevel: Math.max(1, Math.min(MAX_SHOP_LEVEL, Math.floor(num(raw.shopLevel, 1)))),
    upgrades: Array.isArray(raw.upgrades) ? raw.upgrades.filter((u): u is UpgradeId => !!upgradeDef(u)) : [],
    ownedDecor: Array.isArray(raw.ownedDecor) ? raw.ownedDecor.filter((d) => !!decorDef(d)) : [],
    placedDecor: [],
    buzz: Math.max(1, Math.min(5, num(raw.buzz, base.buzz))),
    tutorial: Array.isArray(raw.tutorial) ? raw.tutorial.filter((t): t is string => typeof t === 'string') : [],
    today: raw.today && typeof raw.today === 'object'
      ? { ...base.today, ...raw.today, soldParts: cleanInventory(cat, raw.today.soldParts), sales: Array.isArray(raw.today.sales) ? raw.today.sales : [] }
      : { ...base.today, repStart: num(raw.reputation, 0) },
  };
  state.placedDecor = Array.isArray(raw.placedDecor) ? raw.placedDecor.filter((d) => state.ownedDecor.includes(d)) : [];
  return { state, savedAt: num(file.savedAt, 0) };
}

/** 저장 슬롯 하나를 다루는 관리자 */
export class SaveManager {
  constructor(private store: KeyValueStore, private key = 'yongsan.save.v1') {}

  async load(cat: Catalog) {
    try { return parseSave(cat, await this.store.get(this.key)); } catch { return null; }
  }

  async save(state: SessionState): Promise<boolean> {
    try { await this.store.set(this.key, serializeSave(state)); return true; } catch { return false; }
  }

  async clear(): Promise<void> {
    try { await this.store.remove(this.key); } catch { /* 무시 */ }
  }
}
