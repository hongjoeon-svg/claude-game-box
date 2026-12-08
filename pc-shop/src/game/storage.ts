// 브라우저용 저장소. iOS(Capacitor) 빌드 때는 아래 capacitorStore 로 바꾸기만 하면 됩니다.
import type { KeyValueStore } from '../core';

export function localStorageStore(): KeyValueStore {
  return {
    async get(k) {
      try { return localStorage.getItem(k); } catch { return null; }
    },
    async set(k, v) {
      localStorage.setItem(k, v);
    },
    async remove(k) {
      try { localStorage.removeItem(k); } catch { /* 무시 */ }
    },
  };
}

// Capacitor 전환 예 (npm i @capacitor/preferences 후):
//
// import { Preferences } from '@capacitor/preferences';
// export const capacitorStore: KeyValueStore = {
//   get: async (key) => (await Preferences.get({ key })).value,
//   set: (key, value) => Preferences.set({ key, value }),
//   remove: (key) => Preferences.remove({ key }),
// };

/** 연속 변경을 묶어서 한 번만 저장 */
export function debounce(fn: () => void, ms: number): () => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  return () => {
    if (t) clearTimeout(t);
    t = setTimeout(() => { t = undefined; fn(); }, ms);
  };
}
