// ─────────────────────────────────────────────────────────────
// 용산 조립왕 — 코어 타입 정의
// 이 폴더(src/core)는 Phaser/DOM에 의존하지 않는 순수 로직입니다.
// ─────────────────────────────────────────────────────────────

export type Category = 'cpu' | 'mobo' | 'ram' | 'gpu' | 'ssd' | 'psu' | 'case' | 'cooler';

export const CATEGORIES: readonly Category[] = [
  'cpu', 'mobo', 'ram', 'gpu', 'ssd', 'psu', 'case', 'cooler',
] as const;

export const CATEGORY_LABEL: Record<Category, string> = {
  cpu: 'CPU', mobo: '메인보드', ram: 'RAM', gpu: '그래픽카드',
  ssd: 'SSD', psu: '파워', case: '케이스', cooler: '쿨러',
};

export type Tier = 1 | 2 | 3 | 4 | 5;
export type Color = 'black' | 'white' | 'silver';
export type FormFactor = 'ITX' | 'mATX' | 'ATX';
export type RamType = 'DDR4' | 'DDR5';

export interface PartBase {
  id: string;
  category: Category;
  /** 가상 브랜드명. 실제 상표 금지 (tests/catalog.test.ts 에서 검사) */
  brand: string;
  name: string;
  tier: Tier;
  /** 도매가(원) — 가게가 사오는 가격 */
  cost: number;
  /** 시장가(원) — 손님이 '적정가'로 인식하는 기준 */
  msrp: number;
  color: Color;
  rgb: boolean;
  /** 확장 매장 팩 등 인앱 콘텐츠 전용이면 팩 id */
  pack?: string;
  /** 아이콘 에셋 키. 나중에 이미지로 교체 */
  icon: string;
}

export interface CpuPart extends PartBase {
  category: 'cpu';
  socket: string;
  tdp: number;
  /** 싱글코어 성능 0~100 */
  single: number;
  /** 멀티코어 성능 0~100 */
  multi: number;
  /** 내장그래픽 성능 점수. 0이면 내장그래픽 없음 */
  igpu: number;
  stockCooler: boolean;
}

export interface MoboPart extends PartBase {
  category: 'mobo';
  socket: string;
  formFactor: FormFactor;
  ramType: RamType;
  ramSlots: number;
  m2Slots: number;
}

export interface RamPart extends PartBase {
  category: 'ram';
  ramType: RamType;
  capacityGB: number;
  sticks: number;
}

export interface GpuPart extends PartBase {
  category: 'gpu';
  power: number;
  lengthMm: number;
  /** 그래픽 성능 0~100 */
  score: number;
  vramGB: number;
}

export interface SsdPart extends PartBase {
  category: 'ssd';
  iface: 'NVMe' | 'SATA';
  capacityGB: number;
  /** 속도 점수 0~100 */
  speed: number;
}

export interface PsuPart extends PartBase {
  category: 'psu';
  wattage: number;
  grade: 'standard' | 'bronze' | 'gold' | 'platinum';
}

export interface CasePart extends PartBase {
  category: 'case';
  forms: FormFactor[];
  maxGpuMm: number;
  maxCoolerMm: number;
  /** 장착 가능한 최대 라디에이터 길이. 0이면 수랭 불가 */
  radiatorMm: number;
  /** 통풍 등급 1~5 */
  airflow: number;
}

export interface CoolerPart extends PartBase {
  category: 'cooler';
  type: 'air' | 'aio';
  /** 감당 가능한 발열(W) */
  capacityW: number;
  /** 공랭 높이(mm). 수랭은 0 */
  heightMm: number;
  /** 수랭 라디에이터 길이(mm). 공랭은 0 */
  radiatorMm: number;
  sockets: string[];
  /** 소음 1(조용)~5(시끄러움) */
  noise: number;
}

export type Part = CpuPart | MoboPart | RamPart | GpuPart | SsdPart | PsuPart | CasePart | CoolerPart;
export type PartOf<C extends Category> = Extract<Part, { category: C }>;

/** 조립 중인 PC. 카테고리당 1개 */
export type Build = { [C in Category]?: PartOf<C> };

// ── 게임 / 성능 ─────────────────────────────────────────────

/** 0 불가 · 1 하옵 · 2 중옵 · 3 고옵 · 4 풀옵 */
export type Grade = 0 | 1 | 2 | 3 | 4;

export interface GameDef {
  id: string;
  name: string;
  /** 대사에 쓰는 줄임말 */
  short: string;
  genre: string;
  /** GPU 의존도 0~1 (나머지는 CPU 싱글) */
  gpuWeight: number;
  /** 하옵/중옵/고옵/풀옵에 필요한 점수 */
  thresholds: [number, number, number, number];
}

export type Workload = 'gaming' | 'editing' | 'office' | 'ai' | 'streaming';
export type SpecKey = 'ramGB' | 'vramGB' | 'storageGB';

// ── 손님 / 요청 ─────────────────────────────────────────────

export type Target =
  | { kind: 'game'; gameId: string; minGrade: Grade }
  | { kind: 'workload'; workload: Workload; min: number }
  | { kind: 'spec'; spec: SpecKey; min: number };

export interface Prefs {
  white?: boolean;
  rgb?: boolean;
  small?: boolean;
  quiet?: boolean;
}

export interface Weights { perf: number; price: number; pref: number }

export interface ArchetypeTargetTemplate {
  kind: 'game' | 'workload' | 'spec';
  /** game: 후보 게임 id 목록 */
  pool?: string[];
  /** game: 몇 개 고를지 [최소, 최대] */
  count?: [number, number];
  /** game: 요구 등급 범위 [쉬움, 어려움] — 난이도로 보간 */
  grade?: [number, number];
  workload?: Workload;
  spec?: SpecKey;
  /** workload/spec: 요구치 범위 [쉬움, 어려움] */
  min?: [number, number];
}

export interface ArchetypeLines {
  intro: string[];
  /** 예산 문장. {budget} 치환 */
  budget?: string[];
  /** 게임 문장 오버라이드. {game} 치환 */
  game?: string[];
  outro?: string[];
}

export interface Archetype {
  id: string;
  name: string;
  /** 플레이스홀더 아이콘 키 (나중에 캐릭터 이미지로 교체) */
  icon: string;
  minRep: number;
  weights: Weights;
  /** 가격 민감도 0~1 */
  priceSensitivity: number;
  /** 예산 초과 허용 비율 */
  budgetFlex: number;
  /** 예산 여유 배율 [쉬움, 어려움] — 최소 견적가 × slack = 예산 */
  slack: [number, number];
  budgetMode: 'normal' | 'unlimited' | 'perUnit';
  quantity: [number, number];
  targets: ArchetypeTargetTemplate[];
  /** 취향 등장 확률 (0~1). 1이면 항상 */
  prefs: { white?: number; rgb?: number; small?: number; quiet?: number };
  haggle: { rounds: number; discount: [number, number] };
  special?: 'quote' | 'upgrade' | 'repair';
  /** 수리 손님: 고장 개수 [최소, 최대] */
  repair?: { faults: [number, number] };
  lines: ArchetypeLines;
}

// ── 수리 의뢰 ───────────────────────────────────────────────

/** dead = 부품 고장(교체해야 함), dust = 먼지·써멀 굳음(청소로 해결) */
export type FaultKind = 'dead' | 'dust';
export type Symptom = 'no_power' | 'no_display' | 'no_boot' | 'shutdown';

export interface Fault {
  category: Category;
  kind: FaultKind;
  /** 고장 난 손님 부품 id */
  partId: string;
  symptom: Symptom;
}

export interface RepairInfo {
  /** 숨겨진 정답 (화면에 보여주면 안 됨) */
  faults: Fault[];
  /** 손님이 말하는 증상 (첫 번째 고장 기준) */
  symptoms: Symptom[];
  /** 육안 점검 시 보이는 것들 (단서 + 엉뚱한 것) */
  observations: string[];
}

export interface QuoteInfo {
  /** 손님이 가져온 견적 (부품 id) */
  partIds: string[];
  /** 일부러 섞인 오류 부품의 카테고리 */
  flawedCategory: Category;
  flawedPartId: string;
}

export interface CustomerRequest {
  archetypeId: string;
  seed: number;
  quantity: number;
  /** 대당 예산(원) */
  budget: number;
  budgetFlex: number;
  targets: Target[];
  prefs: Prefs;
  /** 수리/업그레이드: 이미 가진 부품 (교체 불가 카테고리 포함) */
  existing?: Build;
  /** 바꿀 수 없는 카테고리 */
  locked?: Category[];
  quote?: QuoteInfo;
  repair?: RepairInfo;
  lines: string[];
  /** 이 요청을 만족하는 최소 견적가 (시장가 기준, 조립비 포함) — 밸런스/힌트용 */
  referenceCost: number;
}

// ── 결과 ────────────────────────────────────────────────────

export type BootFail = 'no_post' | 'wont_fit' | 'no_power' | 'thermal_shutdown' | 'no_boot_device';

export type IssueCode =
  | 'MISSING_PART' | 'SOCKET_MISMATCH' | 'COOLER_SOCKET' | 'RAM_TYPE' | 'RAM_SLOTS'
  | 'FORM_FACTOR' | 'GPU_TOO_LONG' | 'COOLER_TOO_TALL' | 'RADIATOR'
  | 'PSU_INSUFFICIENT' | 'PSU_TIGHT' | 'THERMAL' | 'THERMAL_CASE' | 'NO_BOOT_DEVICE'
  /** 수리 의뢰: 아직 고치지 못한 고장 */
  | 'FAULT';

export interface CompatIssue {
  code: IssueCode;
  severity: 'fatal' | 'warning';
  categories: Category[];
  message: string;
  bootFail?: BootFail;
}
