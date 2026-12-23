// 승진 컷씬 대본. 한 줄씩 탭으로 넘긴다. 대사만 고치면 바로 반영.
//   who: boss(부장님) / me(나) / narr(내레이션)
//   fx:  promote = 명함 직급이 바뀌는 도장 연출 (from → to), confetti = 색종이, shake = 화면 흔들림

export type Speaker = 'boss' | 'me' | 'narr';

export interface CutLine {
  who: Speaker;
  text: string;
  fx?: 'promote' | 'confetti' | 'shake';
  from?: string;
  to?: string;
}

export interface Cutscene {
  title: string;
  /** 배경: office(사무실) / night(야경) */
  bg: 'office' | 'night';
  lines: CutLine[];
}

export const CUTSCENES: Record<string, Cutscene> = {
  intro: {
    title: '입사 첫날',
    bg: 'office',
    lines: [
      { who: 'narr', text: '오늘은 입사 첫날.\n영업2팀에 배정됐다.' },
      { who: 'boss', text: '자네가 이번 신입인가?' },
      { who: 'me', text: '네! 열심히 하겠습니다!' },
      { who: 'boss', text: '우리 팀은 딱 하나만 보네.\n…박자.' },
      { who: 'me', text: '박자…요?' },
      { who: 'boss', text: '일단 이 서류부터 결재해 와.\n쾅! 쾅! 박자 맞춰서.', fx: 'shake' },
    ],
  },
  promote1: {
    title: '대리 승진',
    bg: 'office',
    lines: [
      { who: 'boss', text: '자네, 요즘 도장 소리가 아주 경쾌하더군.' },
      { who: 'boss', text: '엘리베이터 닫힘 버튼도\n칼같이 누르고 말이야.' },
      { who: 'narr', text: '(그건 칭찬인가…?)' },
      { who: 'boss', text: '오늘부로 김대리야!', fx: 'promote', from: '신입', to: '대리' },
      { who: 'boss', text: '축하하는 의미로 오늘 회식이네.\n당연히 다 오는 거지?', fx: 'confetti' },
      { who: 'me', text: '(회식…)' },
    ],
  },
  promote2: {
    title: '과장 승진',
    bg: 'office',
    lines: [
      { who: 'boss', text: '김대리 건배사가 아주 우렁차더군.' },
      { who: 'boss', text: '그리고 내가 지나갈 때마다\n늘 엑셀을 보고 있던데.' },
      { who: 'me', text: '(식은땀)' },
      { who: 'boss', text: '이런 성실함은 보상받아야지.\n오늘부로 김과장!', fx: 'promote', from: '대리', to: '과장' },
      { who: 'boss', text: '이제 메신저 답장도 자네 몫이야.\n퇴근은… 알아서 잘 하고.', fx: 'confetti' },
    ],
  },
  exam: {
    title: '팀장 승진 시험',
    bg: 'night',
    lines: [
      { who: 'boss', text: '김과장, 팀장 승진 시험이 잡혔네.' },
      { who: 'me', text: '시험이요? 뭘 보는데요?' },
      { who: 'boss', text: '하루 업무 전부.\n결재부터 퇴근까지 한 곡에 몰아서.', fx: 'shake' },
      { who: 'me', text: '한 곡에요?!' },
      { who: 'boss', text: '업무가 바뀌어도 박자는 그대로야.\n잘 듣기만 하면 되네.' },
    ],
  },
  ending: {
    title: '팀장 승진',
    bg: 'night',
    lines: [
      { who: 'boss', text: '…합격이야.' },
      { who: 'boss', text: '오늘부터 자네가 영업2팀 팀장이네.', fx: 'promote', from: '과장', to: '팀장' },
      { who: 'me', text: '감사합니다! 그럼 부장님은…?' },
      { who: 'boss', text: '나? 나는 이제 좀 쉬어야지.\n밀린 연차가 마흔 개야.' },
      { who: 'narr', text: '부장님은 다음 날부터\n정말로 연차를 쓰셨다.', fx: 'confetti' },
      { who: 'me', text: '…그럼 저도 6시 정각에\n퇴근하겠습니다!' },
      { who: 'narr', text: '- 영업2팀 편 끝 -\n다음 부서에서 계속됩니다' },
    ],
  },
};
