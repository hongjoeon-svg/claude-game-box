// 전역 설정값. 판정 윈도우 같은 밸런스 값은 여기서만 바꾸면 된다.

/** 디자인 기준 해상도 (아이폰 14/15 세로 논리 해상도) */
export const GAME_W = 390;
export const GAME_H = 844;

/** 판정 윈도우 (초, ±) */
export const JUDGE_WINDOWS = {
  perfect: 0.045,
  good: 0.1,
};

export const FONT = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif';

export const COLORS = {
  bg: 0x1d2433,
  bgCss: '#1d2433',
  panel: 0x2a3348,
  paper: 0xf7f3e8,
  ink: '#1b1f2a',
  accent: 0xe8473c,
  accentCss: '#e8473c',
  gold: '#ffd23f',
  good: '#7cc6ff',
  miss: '#9aa3b5',
  text: '#f3f5fa',
  sub: '#a9b3c9',
};

/** URL 옵션: ?debug (오버레이), ?jank=30 (매 프레임 30ms 일부러 멈춤: 프레임 저하 테스트) */
const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const DEBUG = params.has('debug');
export const JANK_MS = Number(params.get('jank') ?? 0) || 0;
