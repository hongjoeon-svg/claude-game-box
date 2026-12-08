// 편집 중인 채보 임시저장 (storage 래퍼 사용 → 나중에 Capacitor Preferences로 바뀌어도 그대로).

import { storage } from '../platform/storage';
import { parseChart, type Chart } from '../rhythm/chart';

const INDEX = 'draftIds';
const key = (id: string) => `draft.${id}`;

export async function draftIds(): Promise<string[]> {
  return (await storage.getJSON<string[]>(INDEX)) ?? [];
}

export async function saveDraft(chart: Chart): Promise<void> {
  await storage.setJSON(key(chart.id), chart);
  const ids = await draftIds();
  if (!ids.includes(chart.id)) await storage.setJSON(INDEX, [...ids, chart.id]);
}

export async function loadDraft(id: string): Promise<Chart | null> {
  const raw = await storage.getJSON<unknown>(key(id));
  if (!raw) return null;
  try {
    return parseChart(raw);
  } catch {
    return null;
  }
}

export async function deleteDraft(id: string): Promise<void> {
  await storage.remove(key(id));
  await storage.setJSON(INDEX, (await draftIds()).filter((x) => x !== id));
}
