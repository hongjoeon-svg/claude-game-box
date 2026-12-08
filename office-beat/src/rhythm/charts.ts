// stages/*.json 을 모두 빌드에 포함하는 채보 목록. 파일만 추가하면 자동으로 등록된다.

import { parseChart, type Chart } from './chart';

const RAW = import.meta.glob('../../stages/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

export interface ChartEntry {
  file: string;
  chart: Chart | null;
  error: string | null;
}

export const CHART_ENTRIES: ChartEntry[] = Object.entries(RAW)
  .map(([path, raw]) => {
    const file = path.replace('../../', '');
    try {
      return { file, chart: parseChart(raw), error: null };
    } catch (e) {
      console.error(file, e);
      return { file, chart: null, error: (e as Error).message };
    }
  })
  .sort((a, b) => (a.chart?.order ?? 999) - (b.chart?.order ?? 999) || a.file.localeCompare(b.file));

export function getChart(id: string): Chart {
  const e = CHART_ENTRIES.find((x) => x.chart?.id === id);
  if (!e?.chart) throw new Error(`채보 "${id}"를 찾을 수 없습니다`);
  return e.chart;
}
