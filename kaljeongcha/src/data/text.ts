// 승객 말풍선 / 안내 문구 (추가·수정 자유)
import type { Grade } from '../core/judge';

export const REACTIONS: Record<Grade, string[]> = {
  kal: ['👏👏👏', '칼정차 미쳤다', '오… 장인이다', '기관사님 최고👍', '스크린도어 딱!', '이게 되네', '👏 박수!', '와 소름'],
  good: ['오 괜찮네', '굿굿', '👍', '무난무난', '나쁘지 않아'],
  meh: ['음…?', '살짝 어긋났네', '한 발짝만…', '🤏', '좀 걸어야겠다'],
  fail: ['하…', '…한숨', '또 늦겠네', '문이 왜 저기서…', '😮‍💨', '걸어가야 해?', '아 지각각'],
};

export const STUMBLE_LINES = ['으악!', '어어어', '손잡이 잡아!', '헉'];

export const KAL_SHOUTS = ['칼정차!', '칼같이!', '완벽!', 'PERFECT'];
