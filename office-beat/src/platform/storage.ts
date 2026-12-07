// 저장소 래퍼. 비동기 인터페이스로 만들어 두어 Capacitor Preferences로 바꾸기 쉽게 했다:
//   import { Preferences } from '@capacitor/preferences';
//   setStorageDriver({ get: async (k) => (await Preferences.get({ key: k })).value,
//                      set: (k, v) => Preferences.set({ key: k, value: v }), remove: (k) => Preferences.remove({ key: k }) });

export interface StorageDriver {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

const PREFIX = 'officebeat.';

class LocalStorageDriver implements StorageDriver {
  async get(key: string): Promise<string | null> {
    try {
      return localStorage.getItem(PREFIX + key);
    } catch {
      return null;
    }
  }
  async set(key: string, value: string): Promise<void> {
    try {
      localStorage.setItem(PREFIX + key, value);
    } catch {
      /* 사생활 보호 모드 등 */
    }
  }
  async remove(key: string): Promise<void> {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      /* 무시 */
    }
  }
}

let driver: StorageDriver = new LocalStorageDriver();

export function setStorageDriver(d: StorageDriver): void {
  driver = d;
}

export const storage = {
  async getJSON<T>(key: string): Promise<T | null> {
    const raw = await driver.get(key);
    if (raw == null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  setJSON(key: string, value: unknown): Promise<void> {
    return driver.set(key, JSON.stringify(value));
  },
  remove(key: string): Promise<void> {
    return driver.remove(key);
  },
};
