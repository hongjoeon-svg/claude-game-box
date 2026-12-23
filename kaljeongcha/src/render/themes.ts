// 노선별 배경 색 / 열차 스킨 색 (모두 코드로 그림 — 외부 에셋 없음)

export type SceneryKind = 'city' | 'river' | 'airport';

export interface Theme {
  kind: SceneryKind;
  skyTop: string;
  skyBottom: string;
  far: string;
  mid: string;
  midWindow: string;
  ground: string;
  ballast: string;
  /** 비 올 때 하늘 */
  rainSkyTop: string;
  rainSkyBottom: string;
  stationWall: string;
  canopy: string;
}

export const THEMES: Record<SceneryKind, Theme> = {
  city: {
    kind: 'city',
    skyTop: '#7ec8f2',
    skyBottom: '#d9f1fb',
    far: '#a9cfe2',
    mid: '#6f8fa6',
    midWindow: '#c8e2f0',
    ground: '#5d6b77',
    ballast: '#77736d',
    rainSkyTop: '#56687a',
    rainSkyBottom: '#9aa9b5',
    stationWall: '#e9edf0',
    canopy: '#3d4a55',
  },
  river: {
    kind: 'river',
    skyTop: '#f39a6b',
    skyBottom: '#ffe0a8',
    far: '#d98a7a',
    mid: '#7a6a8a',
    midWindow: '#ffd28a',
    ground: '#4e5d4a',
    ballast: '#7a7066',
    rainSkyTop: '#5c5a6e',
    rainSkyBottom: '#a39aa6',
    stationWall: '#f3ece4',
    canopy: '#4a3f4f',
  },
  airport: {
    kind: 'airport',
    skyTop: '#1b2350',
    skyBottom: '#5a4b8a',
    far: '#2e3570',
    mid: '#262b55',
    midWindow: '#ffcf6b',
    ground: '#23263f',
    ballast: '#4b4a55',
    rainSkyTop: '#151a33',
    rainSkyBottom: '#3a3f5c',
    stationWall: '#d9dde8',
    canopy: '#1d2140',
  },
};

export interface Skin {
  id: string;
  name: string;
  body: string;
  bodyShade: string;
  stripe: string;
  stripe2: string;
  window: string;
  /** 'line' 이면 노선 색을 띠로 사용 */
  useLineColor: boolean;
}

export const SKINS: Skin[] = [
  { id: 'basic', name: '기본 은색', body: '#e4e9ee', bodyShade: '#c3ccd4', stripe: '#2bb673', stripe2: '#1d8f59', window: '#2a3440', useLineColor: true },
  { id: 'dawn', name: '새벽 블루', body: '#dfe9f7', bodyShade: '#b9c9e2', stripe: '#2f6fe0', stripe2: '#1e4fae', window: '#22314a', useLineColor: false },
  { id: 'cherry', name: '체리 레드', body: '#f4e6e6', bodyShade: '#dcc2c2', stripe: '#e0394a', stripe2: '#a92332', window: '#3a2a30', useLineColor: false },
  { id: 'mint', name: '민트 소다', body: '#e6f6f1', bodyShade: '#c2e3d8', stripe: '#22c3a0', stripe2: '#139478', window: '#21403a', useLineColor: false },
  { id: 'gold', name: '칼정차 골드', body: '#f6efd8', bodyShade: '#e0d3a8', stripe: '#d4a017', stripe2: '#a87b06', window: '#3a3220', useLineColor: false },
  { id: 'cream', name: '레트로 크림', body: '#f3e7c9', bodyShade: '#dccca2', stripe: '#3d7a4a', stripe2: '#b8452b', window: '#2f2a22', useLineColor: false },
  { id: 'black', name: '무광 블랙', body: '#34383d', bodyShade: '#24272b', stripe: '#ff7a1a', stripe2: '#c95806', window: '#101215', useLineColor: false },
  { id: 'neon', name: '네온 나이트', body: '#1f1b3a', bodyShade: '#15122a', stripe: '#ff3df0', stripe2: '#36e7ff', window: '#0b0a18', useLineColor: false },
];

export function skinById(id: string): Skin {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}
