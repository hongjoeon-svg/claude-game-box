// ★ 저장 로직은 이 파일 하나에만 있다.
// 기본 저장소는 localStorage(동기). iOS 앱에서는 WKWebView 의 localStorage 가
// 기기 저장 공간이 부족할 때 지워질 수 있으므로 initStorage() 가 @capacitor/preferences
// (UserDefaults) 에도 같은 내용을 이중 저장하고, 시작할 때 localStorage 가 비어 있으면 복원한다.
// 저장소를 완전히 바꾸고 싶으면 setStorageBackend() 로 Backend 를 교체하면 된다.
import { Capacitor } from '@capacitor/core';
import type { Design } from '../game/design';

const KEY = 'kkumimbang.save.v1';
export const SAVE_VERSION = 1;
export const ALBUM_MAX = 60;

export interface SaveData {
  v: number;
  coins: number;
  ownedSheets: string[];
  ownedCases: string[];
  ownedInterior: string[];
  equipped: { wallpaper: string; floor: string; props: string[] };
  lastCase: string;
  deliveries: number;
  totalStars: number;
  album: Design[];
  iapOwned: string[];
  settings: { sound: boolean; haptics: boolean };
  tutorialDone: boolean;
}

export function defaultSave(): SaveData {
  return {
    v: SAVE_VERSION,
    coins: 50,
    ownedSheets: ['basic'],
    ownedCases: ['milk', 'pink'],
    ownedInterior: ['wall_cream', 'floor_wood'],
    equipped: { wallpaper: 'wall_cream', floor: 'floor_wood', props: [] },
    lastCase: 'milk',
    deliveries: 0,
    totalStars: 0,
    album: [],
    iapOwned: [],
    settings: { sound: true, haptics: true },
    tutorialDone: false,
  };
}

// ── 저장소 백엔드 (여기만 교체) ───────────────
interface Backend {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

const memory = new Map<string, string>();
const localBackend: Backend = {
  get(k) {
    try { return localStorage.getItem(k); } catch { return memory.get(k) ?? null; }
  },
  set(k, v) {
    try { localStorage.setItem(k, v); } catch { memory.set(k, v); }
  },
  remove(k) {
    try { localStorage.removeItem(k); } catch { memory.delete(k); }
  },
};
let backend: Backend = localBackend;
export function setStorageBackend(b: Backend) { backend = b; }

/** 앱 시작 시 한 번 (게임 데이터 불러오기 전에). 네이티브면 Preferences 와 동기화 */
export async function initStorage() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { Preferences } = await import('@capacitor/preferences');
    const native = (await Preferences.get({ key: KEY })).value;
    if (native && !localBackend.get(KEY)) localBackend.set(KEY, native);
    setStorageBackend({
      get: localBackend.get,
      set(k, v) {
        localBackend.set(k, v);
        Preferences.set({ key: k, value: v });
      },
      remove(k) {
        localBackend.remove(k);
        Preferences.remove({ key: k });
      },
    });
  } catch (e) {
    console.warn('[save] Preferences 연결 실패, localStorage 만 사용', e);
  }
}

/** 불러오기 (없거나 깨졌으면 기본값). 예전 버전 데이터는 기본값과 합쳐서 보정 */
export function loadGame(): SaveData {
  const raw = backend.get(KEY);
  const def = defaultSave();
  if (!raw) return def;
  try {
    const o = JSON.parse(raw) as Partial<SaveData>;
    return migrate({ ...def, ...o, equipped: { ...def.equipped, ...(o.equipped ?? {}) }, settings: { ...def.settings, ...(o.settings ?? {}) } });
  } catch (e) {
    console.warn('[save] 저장 데이터가 손상되어 새로 시작합니다', e);
    return def;
  }
}

function migrate(s: SaveData): SaveData {
  // 버전이 올라가면 여기서 필드 변환
  s.v = SAVE_VERSION;
  if (!s.ownedSheets.includes('basic')) s.ownedSheets.unshift('basic');
  if (s.album.length > ALBUM_MAX) s.album = s.album.slice(-ALBUM_MAX);
  return s;
}

let timer = 0;
/** 저장 (짧은 시간 안에 여러 번 불려도 한 번만 씀) */
export function saveGame(s: SaveData, immediate = false) {
  const write = () => {
    try {
      backend.set(KEY, JSON.stringify(s));
    } catch (e) {
      // 용량 초과 시 앨범 오래된 것부터 줄여서 재시도
      console.warn('[save] 저장 실패, 앨범을 줄여 재시도', e);
      s.album = s.album.slice(-Math.floor(ALBUM_MAX / 2));
      backend.set(KEY, JSON.stringify(s));
    }
  };
  clearTimeout(timer);
  if (immediate) write();
  else timer = window.setTimeout(write, 150);
}

export function resetGame() {
  backend.remove(KEY);
}
