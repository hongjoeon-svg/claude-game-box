// =====================================================================
//  노선 데이터 — 모두 가상의 노선 / 역 이름 (실제 노선명·로고 사용 안 함)
//  mods: 'rain' 비, 'crowd' 출근길 만원, 'short' 짧은 승강장, 'stumble' 급정거 승객
// =====================================================================
import { CONFIG } from '../config';
import type { SceneryKind } from '../render/themes';

export type Mod = 'rain' | 'crowd' | 'short' | 'stumble';

export interface StationDef {
  name: string;
  mods: Mod[];
}

export type LineId = 'loop' | 'river' | 'airport';

export interface LineDef {
  id: LineId;
  name: string;
  /** 노선 색 (가상) */
  color: string;
  /** 노선 기호 글자 */
  badge: string;
  scenery: SceneryKind;
  tagline: string;
  stations: StationDef[];
}

const st = (name: string, ...mods: Mod[]): StationDef => ({ name, mods });

export const LINES: LineDef[] = [
  {
    id: 'loop',
    name: '순환선',
    color: '#2bb673',
    badge: '순',
    scenery: 'city',
    tagline: '도심을 한 바퀴. 기본기를 익히는 노선',
    stations: [
      st('솔빛'),
      st('다온시장'),
      st('은하교'),
      st('별무리공원', 'crowd'),
      st('청람'),
      st('구름다리', 'short'),
      st('해오름', 'crowd', 'stumble'),
      st('미리내광장', 'crowd', 'short'),
    ],
  },
  {
    id: 'river',
    name: '강변선',
    color: '#2f8fe0',
    badge: '강',
    scenery: 'river',
    tagline: '노을 지는 강변. 비 오면 미끄러워요',
    stations: [
      st('물안개'),
      st('갈대숲', 'rain'),
      st('윤슬나루', 'rain'),
      st('버들섬'),
      st('은모래', 'crowd'),
      st('노을대교', 'rain', 'stumble'),
      st('강바람', 'short'),
      st('물결공원', 'rain', 'crowd'),
      st('하늘나루', 'rain', 'short'),
    ],
  },
  {
    id: 'airport',
    name: '공항급행',
    color: '#8a5cf6',
    badge: '공',
    scenery: 'airport',
    tagline: '시속 100km 야간 급행. 진짜 기관사만',
    stations: [
      st('중앙터미널'),
      st('새벽시장', 'crowd'),
      st('물류단지', 'rain'),
      st('바람언덕', 'short', 'crowd'),
      st('은빛만', 'stumble'),
      st('갯벌습지', 'rain', 'short'),
      st('구름정원', 'crowd', 'stumble'),
      st('국제업무지구', 'rain', 'crowd'),
      st('활주로공원', 'rain', 'short', 'stumble'),
      st('하늘항구공항', 'rain', 'crowd', 'short'),
    ],
  },
];

export function lineById(id: string): LineDef {
  return LINES.find((l) => l.id === id) ?? LINES[0];
}

/** i 번째 역의 진입 속도 (km/h): 첫 역 → 마지막 역으로 점점 빨라짐, 5 단위 */
export function stationSpeed(line: LineDef, i: number): number {
  const c = CONFIG.lines[line.id];
  const n = line.stations.length;
  const t = n > 1 ? i / (n - 1) : 0;
  return Math.round((c.speedStartKmh + (c.speedEndKmh - c.speedStartKmh) * t) / 5) * 5;
}

export const MOD_TAG: Record<Mod, string> = {
  rain: '🌧 비 · 제동력↓',
  crowd: '🧍 출근길 만원 · 제동거리↑',
  short: '📏 짧은 승강장 · 허용오차↓',
  stumble: '',
};
