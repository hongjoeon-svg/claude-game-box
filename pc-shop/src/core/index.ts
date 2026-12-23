// 코어 진입점: 기본 데이터로 카탈로그를 만들고 모듈을 다시 내보냅니다.
import partsJson from '../data/parts.json';
import gamesJson from '../data/games.json';
import customersJson from '../data/customers.json';
import { createCatalog, type Catalog } from './catalog';
import type { Archetype, GameDef } from './types';

export function loadDefaultCatalog(): Catalog {
  return createCatalog(partsJson as unknown[], gamesJson as GameDef[], customersJson as unknown as Archetype[]);
}

export * from './types';
export * from './catalog';
export * from './compat';
export * from './perf';
export * from './solver';
export * from './request';
export * from './satisfaction';
export * from './economy';
export * from './entitlements';
export * from './text';
export { createRng, type Rng } from './rng';
export * from './visit';
export * from './session';
export * from './inventory';
export * from './day';
export * from './repair';
export * from './shop';
export * from './storage';
