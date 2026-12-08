// 저장소 래퍼. 지금은 localStorage, iOS 빌드 때는 Capacitor Preferences 구현으로 교체.
// Capacitor Preferences 가 비동기라서 인터페이스도 처음부터 비동기로 맞춰 둠.

export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

const PREFIX = 'hwatu-rogue:';

export class LocalStorageStore implements KeyValueStore {
  async get(key: string) {
    try {
      return localStorage.getItem(PREFIX + key);
    } catch {
      return null; // 사파리 개인정보 보호 모드 등
    }
  }
  async set(key: string, value: string) {
    try {
      localStorage.setItem(PREFIX + key, value);
    } catch {
      /* 저장 실패는 게임 진행을 막지 않음 */
    }
  }
  async remove(key: string) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      /* 무시 */
    }
  }
}

/** 테스트·폴백용 메모리 저장소 */
export class MemoryStore implements KeyValueStore {
  private map = new Map<string, string>();
  async get(key: string) {
    return this.map.get(key) ?? null;
  }
  async set(key: string, value: string) {
    this.map.set(key, value);
  }
  async remove(key: string) {
    this.map.delete(key);
  }
}

/** JSON 저장. 형식이 바뀌면 version 을 올려서 옛 데이터를 버리거나 변환 */
export class JsonStore {
  constructor(private store: KeyValueStore) {}

  async load<T>(key: string, version: number): Promise<T | null> {
    const raw = await this.store.get(key);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as { v: number; data: T };
      return parsed.v === version ? parsed.data : null;
    } catch {
      return null;
    }
  }

  async save<T>(key: string, version: number, data: T): Promise<void> {
    await this.store.set(key, JSON.stringify({ v: version, data }));
  }

  remove(key: string) {
    return this.store.remove(key);
  }
}

/** 앱 전체에서 쓰는 저장소. Capacitor 전환 시 이 한 줄만 바꾸면 됨 */
export const storage = new JsonStore(typeof localStorage !== 'undefined' ? new LocalStorageStore() : new MemoryStore());
