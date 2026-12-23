// 브라우저용 저장소. iOS 앱에서는 native.ts 의 preferencesStore 를 씁니다.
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


/** 연속 변경을 묶어서 한 번만 저장 */
export function debounce(fn: () => void, ms: number): () => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  return () => {
    if (t) clearTimeout(t);
    t = setTimeout(() => { t = undefined; fn(); }, ms);
  };
}
