// 승진 스토리 구성 (순수 데이터 + 계산). 저장/화면과 무관.
//
// 부서(Department) = 챕터 묶음. 기본 부서는 게임 구매에 포함, 추가 부서는 나중에 인앱 상품(sku)으로 판다.
// 챕터를 다 클리어하면 컷씬이 하나씩 열린다 (승진).

import type { StageGrade } from '../rhythm/Judge';

export const RANKS = ['신입', '대리', '과장', '팀장'] as const;
export type RankName = (typeof RANKS)[number];

export interface Chapter {
  /** 이 챕터를 진행할 때의 직급 */
  rank: number;
  title: string;
  /** 채보 id (stages/<id>.json) */
  stages: string[];
  /** 챕터를 다 깨면 나오는 컷씬 id (cutscenes.ts) */
  cutscene: string;
}

export interface Department {
  id: string;
  name: string;
  /** 시작할 때 나오는 컷씬 */
  intro: string;
  chapters: Chapter[];
  /** 추가 부서 상품 id. 없으면 기본 포함 */
  sku?: string;
  /** 아직 내용이 없는 예고용 부서 */
  comingSoon?: boolean;
}

export const DEPARTMENTS: Department[] = [
  {
    id: 'sales2',
    name: '영업2팀',
    intro: 'intro',
    chapters: [
      { rank: 0, title: '신입 시절', stages: ['stamp', 'elevator'], cutscene: 'promote1' },
      { rank: 1, title: '대리 시절', stages: ['toast', 'tabclose'], cutscene: 'promote2' },
      { rank: 2, title: '과장 시절', stages: ['typing', 'punchout'], cutscene: 'exam' },
      { rank: 2, title: '팀장 승진 시험', stages: ['remix'], cutscene: 'ending' },
    ],
  },
  { id: 'dev', name: '개발팀', intro: '', chapters: [], sku: 'dept.dev', comingSoon: true },
];

export const MAIN = DEPARTMENTS[0];

/** 클리어 기준: B 이상 */
export const CLEAR_GRADES: StageGrade[] = ['S', 'A', 'B'];
const GRADE_ORDER: StageGrade[] = ['C', 'B', 'A', 'S'];

export function isClear(g: StageGrade | undefined): boolean {
  return !!g && CLEAR_GRADES.includes(g);
}

export function gradeRank(g: StageGrade | undefined): number {
  return g ? GRADE_ORDER.indexOf(g) : -1;
}

export interface StageRecord {
  grade: StageGrade;
  accuracy: number;
  plays: number;
  clears: number;
  /** 최고 기록을 낸 난이도 (settings.ts Difficulty) */
  diff?: string;
}

export interface Progress {
  version: number;
  /** 채보 id → 최고 기록 */
  best: Record<string, StageRecord>;
  /** 이미 본 컷씬 id */
  seen: string[];
}

export const PROGRESS_VERSION = 1;

export function emptyProgress(): Progress {
  return { version: PROGRESS_VERSION, best: {}, seen: [] };
}

/** 스토리 순서대로 늘어놓은 스테이지 */
export function storyStages(d: Department = MAIN): string[] {
  return d.chapters.flatMap((c) => c.stages);
}

export function chapterCleared(p: Progress, c: Chapter): boolean {
  return c.stages.every((id) => isClear(p.best[id]?.grade));
}

/** 다 깬 챕터 수 (앞에서부터 연속) */
export function chaptersCleared(p: Progress, d: Department = MAIN): number {
  let n = 0;
  for (const c of d.chapters) {
    if (!chapterCleared(p, c)) break;
    n++;
  }
  return n;
}

/** 지금 직급 (0 신입 ~ 3 팀장) */
export function currentRank(p: Progress, d: Department = MAIN): number {
  const n = chaptersCleared(p, d);
  if (n >= d.chapters.length) return RANKS.length - 1;
  return d.chapters[n].rank;
}

/** 스테이지가 열렸는지: 스토리 순서상 바로 앞 스테이지를 클리어했으면 열림 (첫 스테이지는 항상) */
export function isUnlocked(p: Progress, id: string, d: Department = MAIN): boolean {
  const list = storyStages(d);
  const i = list.indexOf(id);
  if (i < 0) return true; // 스토리 밖 채보(자유 플레이)는 항상 열림
  return i === 0 || isClear(p.best[list[i - 1]]?.grade);
}

/** 아직 안 본 컷씬 중 지금 보여줄 것 (하나씩 순서대로) */
export function pendingCutscene(p: Progress, d: Department = MAIN): string | null {
  if (d.intro && !p.seen.includes(d.intro)) return d.intro;
  const n = chaptersCleared(p, d);
  for (let i = 0; i < n; i++) {
    const id = d.chapters[i].cutscene;
    if (!p.seen.includes(id)) return id;
  }
  return null;
}

/** 플레이 결과 반영. 바뀐 Progress와 최고 기록 갱신 여부를 돌려준다 (원본은 그대로) */
export function recordPlay(p: Progress, id: string, grade: StageGrade, accuracy: number, diff = 'normal'): { progress: Progress; newBest: boolean; firstClear: boolean } {
  const prev = p.best[id];
  const better = !prev || gradeRank(grade) > gradeRank(prev.grade) || (grade === prev.grade && accuracy > prev.accuracy);
  const firstClear = isClear(grade) && !isClear(prev?.grade);
  const rec: StageRecord = {
    grade: better ? grade : prev.grade,
    accuracy: better ? accuracy : prev.accuracy,
    plays: (prev?.plays ?? 0) + 1,
    clears: (prev?.clears ?? 0) + (isClear(grade) ? 1 : 0),
    diff: better ? diff : prev.diff,
  };
  return { progress: { ...p, best: { ...p.best, [id]: rec } }, newBest: better, firstClear };
}

export function markSeen(p: Progress, cutscene: string): Progress {
  return p.seen.includes(cutscene) ? p : { ...p, seen: [...p.seen, cutscene] };
}

/** 저장된 JSON을 안전하게 읽기 (깨졌거나 옛 형식이면 고칠 수 있는 만큼) */
export function sanitizeProgress(raw: unknown): Progress {
  const p = emptyProgress();
  if (!raw || typeof raw !== 'object') return p;
  const r = raw as Partial<Progress>;
  if (r.best && typeof r.best === 'object') {
    for (const [id, v] of Object.entries(r.best)) {
      if (v && GRADE_ORDER.includes(v.grade) && Number.isFinite(v.accuracy)) {
        p.best[id] = { grade: v.grade, accuracy: v.accuracy, plays: v.plays | 0, clears: v.clears | 0 };
        if (typeof v.diff === 'string') p.best[id].diff = v.diff;
      }
    }
  }
  if (Array.isArray(r.seen)) p.seen = r.seen.filter((s): s is string => typeof s === 'string');
  return p;
}
