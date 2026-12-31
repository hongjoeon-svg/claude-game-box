// 키-값 저장소 래퍼. 게임 코드는 이 인터페이스만 쓴다.
// 웹: localStorage / iOS 앱: Capacitor Preferences (UserDefaults — WebView 저장소가 지워져도 안전)
// Preferences 는 비동기라 인터페이스 자체를 Promise 로 맞춰 둔다.

import { nativePlugin } from './capacitor';

export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

class LocalStorageStore implements KeyValueStore {
  private mem = new Map<string, string>(); // 사파리 프라이빗 모드 등 localStorage 실패 대비

  async get(key: string): Promise<string | null> {
    try {
      return globalThis.localStorage?.getItem(key) ?? this.mem.get(key) ?? null;
    } catch {
      return this.mem.get(key) ?? null;
    }
  }
  async set(key: string, value: string): Promise<void> {
    this.mem.set(key, value);
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* 용량 초과·프라이빗 모드 — 메모리에만 보관 */
    }
  }
  async remove(key: string): Promise<void> {
    this.mem.delete(key);
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      /* noop */
    }
  }
}

interface PreferencesPlugin {
  get(o: { key: string }): Promise<{ value: string | null }>;
  set(o: { key: string; value: string }): Promise<void>;
  remove(o: { key: string }): Promise<void>;
}

class CapacitorPreferencesStore implements KeyValueStore {
  constructor(private p: PreferencesPlugin) {}
  async get(key: string) {
    return (await this.p.get({ key })).value;
  }
  async set(key: string, value: string) {
    await this.p.set({ key, value });
  }
  async remove(key: string) {
    await this.p.remove({ key });
  }
}

/** 실행 환경에 맞는 저장소 하나를 고른다 */
export function createStore(): KeyValueStore {
  const prefs = nativePlugin<PreferencesPlugin>('Preferences');
  return prefs ? new CapacitorPreferencesStore(prefs) : new LocalStorageStore();
}

/** 테스트용 메모리 저장소 */
export class MemoryStore implements KeyValueStore {
  private m = new Map<string, string>();
  async get(k: string) {
    return this.m.get(k) ?? null;
  }
  async set(k: string, v: string) {
    this.m.set(k, v);
  }
  async remove(k: string) {
    this.m.delete(k);
  }
}
