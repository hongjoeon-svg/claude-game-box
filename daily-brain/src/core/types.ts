// 게임 전체에서 쓰는 공통 타입 (DOM 없음 — 테스트·스크립트에서도 사용)

export type CategoryId = 'spelling' | 'general' | 'calc' | 'chosung' | 'bonus';

export interface Question {
  id: string;
  cat: CategoryId;
  /** 문제 본문. 맞춤법은 빈칸을 ___ 로 표시 */
  q: string;
  /** 초성 퍼즐 전용: 화면에 크게 보여 줄 초성 (예: ㅇㅁㅇㅈ) */
  chosung?: string;
  /** 선택지 (정답 포함). 화면에서는 날짜 시드로 순서를 섞는다 */
  choices: string[];
  /** 정답 문자열 (choices 중 하나) */
  answer: string;
  /** 정답·오답 뒤에 보여 줄 한두 줄 해설 */
  explain: string;
  /** 계산 문제 검증식 (scripts/verify-questions.js 가 실행해서 answer 와 비교) */
  check?: string;
}

export interface CategoryInfo {
  id: CategoryId;
  name: string;
  short: string;
  emoji: string;
}

/** 매일 고정 순서 1~5번 */
export const CATEGORIES: readonly CategoryInfo[] = [
  { id: 'spelling', name: '맞춤법', short: '맞춤법', emoji: '✍️' },
  { id: 'general', name: '상식', short: '상식', emoji: '📚' },
  { id: 'calc', name: '눈치 계산', short: '계산', emoji: '🧮' },
  { id: 'chosung', name: '초성 퍼즐', short: '초성', emoji: '🔤' },
  { id: 'bonus', name: '보너스 난문', short: '보너스', emoji: '🌶️' },
] as const;

export const CATEGORY_ORDER: readonly CategoryId[] = CATEGORIES.map((c) => c.id);

export function categoryInfo(id: CategoryId): CategoryInfo {
  return CATEGORIES.find((c) => c.id === id)!;
}

/** 한 문제 풀이 기록 (정답 내용은 저장하지만 공유 텍스트에는 절대 넣지 않음) */
export interface AnswerRecord {
  qid: string;
  cat: CategoryId;
  correct: boolean;
  /** 고른 선택지 (시간 초과면 null) */
  picked: string | null;
  /** 실제 걸린 시간 ms (최대 제한 시간) */
  timeMs: number;
  points: number;
  hint: boolean;
}

export interface DayResult {
  date: string; // YYYY-MM-DD (KST)
  puzzle: number; // 뇌풀기 #번호
  answers: AnswerRecord[];
  score: number;
  totalMs: number;
  finishedAt: number; // epoch ms
}
