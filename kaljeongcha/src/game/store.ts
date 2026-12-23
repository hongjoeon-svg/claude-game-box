// 저장 데이터 메모리 사본 + 디스크(storage) 동기화
import { defaultSave, normalizeSave, type SaveData } from '../core/save';
import { storageGet, storageRemove, storageSet } from '../platform/storage';

const KEY = 'save.v1';
let data: SaveData = defaultSave();

export async function loadSave(): Promise<SaveData> {
  try {
    const raw = await storageGet(KEY);
    data = normalizeSave(raw ? JSON.parse(raw) : null);
  } catch {
    data = defaultSave();
  }
  return data;
}

export function getSave(): SaveData {
  return data;
}

export function setSave(next: SaveData): void {
  data = next;
  void storageSet(KEY, JSON.stringify(data));
}

export function updateSave(fn: (s: SaveData) => void): void {
  const next: SaveData = JSON.parse(JSON.stringify(data));
  fn(next);
  setSave(next);
}

/** 기록 초기화 (설정·구매 내역은 유지) */
export async function resetRecords(): Promise<void> {
  const keep = { settings: data.settings, purchased: data.purchased };
  await storageRemove(KEY);
  data = { ...defaultSave(), ...keep };
  await storageSet(KEY, JSON.stringify(data));
}
