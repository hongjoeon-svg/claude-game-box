// 스테이지 시작 카드의 규칙 설명 + 연습용 짧은 채보. 문구만 고치면 바로 반영.
// 연습 채보: BPM·음악·오프셋은 원래 채보 그대로, 노트만 바꾼다. 노트는 8박부터, lengthBeats-8 박 전에 끝나게.

import type { Chart, ChartEvent, ChartNote } from '../rhythm/chart';

export interface PracticeSpec {
  notes: ChartNote[];
  events?: ChartEvent[];
  lengthBeats: number;
}

export interface Tutorial {
  howto: string[];
  practice?: PracticeSpec;
}

export const TUTORIALS: Record<string, Tutorial> = {
  stamp: {
    howto: [
    "서류가 \"슉\" 날아오면 2박 뒤, 노란 칸에서 탭!",
    "두꺼운 보고서는 끝날 때까지 꾹~",
    ],
    practice: {
      notes: [{ beat: 8, type: 'tap' }, { beat: 10, type: 'tap' }, { beat: 12, type: 'tap' }, { beat: 14, type: 'tap' }, { beat: 16, type: 'tap' }, { beat: 17, type: 'tap' }, { beat: 18, type: 'tap' }, { beat: 20, type: 'hold', len: 2 }],
      lengthBeats: 32,
    },
  },
  elevator: {
    howto: [
    "\"잠깐만요!\" 발소리 끝에 사람이 문 앞에 오면 [닫힘] 탭",
    "두 명이 연달아 오면 탭탭 · 사장님이면 [열림] 꾹 → 타면 떼기",
    ],
    practice: {
      notes: [{ beat: 8, type: 'tap' }, { beat: 12, type: 'tap' }, { beat: 16, type: 'tap' }, { beat: 20, type: 'double' }, { beat: 24, type: 'hold', len: 3 }],
      lengthBeats: 36,
    },
  },
  toast: {
    howto: [
    "부장님 \"우리 팀의~ / 발전을!\" 다음 박에 \"위하여!\" 탭",
    "\"위하여 위하여!\"는 탭탭 · \"원~샷!\"은 다 마실 때까지 꾹",
    ],
    practice: {
      notes: [{ beat: 8, type: 'tap' }, { beat: 12, type: 'tap' }, { beat: 16, type: 'tap' }, { beat: 20, type: 'double' }, { beat: 24, type: 'hold', len: 2 }],
      lengthBeats: 36,
    },
  },
  tabclose: {
    howto: [
    "구두 소리 \"뚜벅 뚜벅 뚜벅\" 다음 박에 탭 → 엑셀 화면으로!",
    "가벼운 발소리 + 흥얼흥얼 = 동료. 누르면 헛손질!",
    ],
    practice: {
      notes: [{ beat: 8, type: 'tap' }, { beat: 20, type: 'tap' }, { beat: 26, type: 'double' }],
      events: [{ beat: 14, type: 'fake' }],
      lengthBeats: 38,
    },
  },
  typing: {
    howto: [
    "부장님이 4박 동안 \"타닥타닥\" 친 리듬을",
    "다음 4박에 그대로 따라 치기 · ㅋㅋㅋ는 꾹~",
    ],
    practice: {
      notes: [{ beat: 12, type: 'tap' }, { beat: 13, type: 'tap' }, { beat: 14, type: 'tap' }, { beat: 20, type: 'tap' }, { beat: 21, type: 'tap' }, { beat: 22, type: 'tap' }, { beat: 23, type: 'tap' }],
      lengthBeats: 32,
    },
  },
  punchout: {
    howto: [
    "앞 사람 카드 \"삑\" 2박 뒤에 내 카드 \"삑\"",
    "마지막 한 장은 3·2·1 카운트 뒤 18:00:00 정각에!",
    ],
    practice: {
      notes: [{ beat: 10, type: 'tap' }, { beat: 14, type: 'tap' }, { beat: 18, type: 'tap' }, { beat: 22, type: 'double' }, { beat: 30, type: 'tap' }],
      events: [{ beat: 27, type: 'countdown' }, { beat: 28, type: 'countdown' }, { beat: 29, type: 'countdown' }],
      lengthBeats: 40,
    },
  },
  remix: {
    howto: ['한 곡 안에서 업무가 6번 바뀝니다!', '바뀔 때 뜨는 배너와 아래 안내를 보세요. 박자는 그대로'],
  },
};

export function tutorialFor(view: string): Tutorial {
  return TUTORIALS[view] ?? { howto: ['신호를 듣고 박자에 맞춰 탭!'] };
}

/** 원래 채보로 연습 채보 만들기 */
export function practiceChart(chart: Chart, p: PracticeSpec): Chart {
  return {
    ...chart,
    id: `${chart.id}:practice`,
    title: `연습: ${chart.title}`,
    notes: p.notes.map((n) => ({ ...n })),
    events: (p.events ?? []).map((e) => ({ ...e })),
    lengthBeats: p.lengthBeats,
  };
}
