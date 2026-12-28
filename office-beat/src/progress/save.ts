// 진행 저장: storage 래퍼(→ 나중에 Capacitor Preferences)에 JSON 하나로 저장.
// 게임 중에는 메모리의 current를 읽고, 바뀔 때마다 저장한다.

import { storage } from '../platform/storage';
import { emptyProgress, markSeen, recordPlay, sanitizeProgress, type Progress } from './story';
import type { StageGrade } from '../rhythm/Judge';

const KEY = 'progress';
let current: Progress = emptyProgress();
let loaded = false;

/** ?unlockall : 모든 스테이지 열기 + 컷씬 건너뛰기 (확인·자동 테스트용, 저장은 그대로) */
export const UNLOCK_ALL = new URLSearchParams(location.search).has('unlockall');

export function progress(): Progress {
  return current;
}

export async function loadProgress(): Promise<Progress> {
  if (!loaded) {
    current = sanitizeProgress(await storage.getJSON<unknown>(KEY));
    loaded = true;
  }
  return current;
}

/** 메모리에는 바로 반영, 저장소 쓰기는 뒤에서 (화면은 기다리지 않는다). loadProgress()가 먼저 끝나 있어야 한다 */
function save(p: Progress): Promise<void> {
  current = p;
  return storage.setJSON(KEY, p);
}

export function savePlay(id: string, grade: StageGrade, accuracy: number, diff = 'normal'): { newBest: boolean; firstClear: boolean } {
  const r = recordPlay(current, id, grade, accuracy, diff);
  void save(r.progress);
  return { newBest: r.newBest, firstClear: r.firstClear };
}

export function saveSeen(cutscene: string): void {
  void save(markSeen(current, cutscene));
}

/** 설정 화면 "기록 초기화"용 */
export async function resetProgress(): Promise<void> {
  await save(emptyProgress());
}
