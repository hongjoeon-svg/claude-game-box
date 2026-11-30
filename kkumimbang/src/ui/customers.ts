// 손님 캐릭터 (오리지널 동물 손님들, 코드로 그림)
import { pick } from '../core/math';

export type Mood = 'normal' | 'happy' | 'love' | 'meh';

export interface CustomerDef {
  id: string;
  name: string;
  body: string;
  line: string;
  accent: string;
}

export const CUSTOMERS: CustomerDef[] = [
  { id: 'bunny', name: '토끼 손님', body: '#fbf7fd', line: '#b3a6bd', accent: '#ffc4d8' },
  { id: 'bear', name: '곰 손님', body: '#d2a274', line: '#93683f', accent: '#f6d9b8' },
  { id: 'cat', name: '냥이 손님', body: '#ffd9a8', line: '#d39a55', accent: '#fff3e1' },
  { id: 'puppy', name: '멍멍 손님', body: '#f5e3c8', line: '#b08a5c', accent: '#a8754a' },
  { id: 'penguin', name: '펭귄 손님', body: '#6278aa', line: '#3f5280', accent: '#fbf8fd' },
  { id: 'duck', name: '오리 손님', body: '#ffe58a', line: '#e3b52c', accent: '#ffab5c' },
];

export const customerDef = (id?: string) => CUSTOMERS.find((c) => c.id === id) ?? CUSTOMERS[0];
export const randomCustomer = () => pick(CUSTOMERS).id;

const INK = '#5b4560';

const REACT: Record<number, string[]> = {
  5: ['우와아! 완전 제 스타일이에요!! ♡', '대박… 이거 진짜 제 거예요?! 평생 쓸래요!', '사장님 천재세요?! 친구들한테 다 자랑할 거예요!'],
  4: ['너무 예뻐요! 마음에 쏙 들어요~', '역시 여기 오길 잘했어요!', '꼼꼼하게 해주셨네요, 감사해요!'],
  3: ['주문한 대로 잘 나왔네요! 고마워요', '좋아요~ 잘 쓸게요!', '깔끔하네요! 또 올게요'],
  2: ['음… 조금 아쉽지만 괜찮아요', '제가 말한 거랑 살짝 다르지만… 귀엽긴 해요', '다음엔 주문대로 부탁해요!'],
  1: ['어라…? 이건 제가 주문한 게 아닌데…', '음… 다시 생각해봐야겠어요', '흐음… 다음에 다시 올게요'],
};
export const reaction = (stars: number) => pick(REACT[Math.max(1, Math.min(5, stars))]);

/**
 * 손님 그리기. (x,y) = 머리 중심, s = 크기 배율(1 ≈ 머리 반지름 40), t = 시간(숨쉬기)
 */
export function drawCustomer(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, s: number, t: number, mood: Mood = 'normal') {
  const d = customerDef(id);
  const bob = Math.sin(t * 2.4) * 2 * s;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const fs = (fill: string, stroke = d.line, lw = 3.5) => {
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke();
  };
  const circ = (cx: number, cy: number, r: number) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); };
  const ell = (cx: number, cy: number, rx: number, ry: number, rot = 0) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); };

  // 몸통 (앞치마 느낌의 둥근 상체)
  ctx.beginPath();
  ctx.moveTo(-34, 90);
  ctx.bezierCurveTo(-36, 40, -24, 28, 0, 28);
  ctx.bezierCurveTo(24, 28, 36, 40, 34, 90);
  ctx.closePath();
  fs(id === 'penguin' ? d.body : d.body);
  if (id === 'penguin') { ell(0, 66, 20, 30); ctx.fillStyle = d.accent; ctx.fill(); }

  // 귀·머리 장식 (머리 뒤)
  switch (id) {
    case 'bunny':
      ell(-15, -50, 11, 26, -0.15); fs(d.body);
      ell(15, -50, 11, 26, 0.15); fs(d.body);
      ell(-15, -48, 5, 17, -0.15); ctx.fillStyle = d.accent; ctx.fill();
      ell(15, -48, 5, 17, 0.15); ctx.fill();
      break;
    case 'bear':
      circ(-28, -30, 14); fs(d.body); circ(28, -30, 14); fs(d.body);
      circ(-28, -30, 7); ctx.fillStyle = d.accent; ctx.fill(); circ(28, -30, 7); ctx.fill();
      break;
    case 'cat':
      ctx.beginPath(); ctx.moveTo(-36, -14); ctx.lineTo(-32, -48); ctx.lineTo(-10, -34); ctx.closePath(); fs(d.body);
      ctx.beginPath(); ctx.moveTo(36, -14); ctx.lineTo(32, -48); ctx.lineTo(10, -34); ctx.closePath(); fs(d.body);
      break;
    case 'puppy':
      ell(-38, 0, 12, 24, 0.3); fs(d.accent, '#7d5434');
      ell(38, 0, 12, 24, -0.3); fs(d.accent, '#7d5434');
      break;
    case 'duck':
      ctx.strokeStyle = d.line; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-4, -38); ctx.quadraticCurveTo(0, -50, 7, -46); ctx.stroke();
      break;
  }
  // 머리
  ell(0, 0, 40, 36);
  fs(d.body);
  if (id === 'penguin') {
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.bezierCurveTo(-14, -30, -34, -18, -28, 4);
    ctx.bezierCurveTo(-24, 28, 24, 28, 28, 4);
    ctx.bezierCurveTo(34, -18, 14, -30, 0, -16);
    ctx.fillStyle = d.accent; ctx.fill();
  }
  if (id === 'cat') {
    ctx.strokeStyle = d.line; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-6, -32); ctx.lineTo(-6, -22); ctx.moveTo(6, -32); ctx.lineTo(6, -22); ctx.stroke();
  }

  // 표정
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  if (mood === 'happy' || mood === 'love') {
    ctx.beginPath(); ctx.arc(-13, 0, 5, Math.PI + 0.3, -0.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(13, 0, 5, Math.PI + 0.3, -0.3); ctx.stroke();
  } else if (mood === 'meh') {
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-8, 1); ctx.moveTo(8, 1); ctx.lineTo(18, 0); ctx.stroke();
  } else {
    circ(-13, 0, 4.2); ctx.fill(); circ(13, 0, 4.2); ctx.fill();
    ctx.fillStyle = '#fff';
    circ(-14.5, -1.5, 1.5); ctx.fill(); circ(11.5, -1.5, 1.5); ctx.fill();
  }
  // 볼
  ctx.fillStyle = id === 'bunny' || id === 'cat' ? '#ffb0c8' : '#ff9eb5';
  ctx.globalAlpha = 0.7;
  ell(-22, 10, 6, 3.6); ctx.fill(); ell(22, 10, 6, 3.6); ctx.fill();
  ctx.globalAlpha = 1;
  // 코/부리/입
  ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
  if (id === 'duck' || id === 'penguin') {
    ell(0, 13, 12, 6); fs('#ffab5c', '#e8833a', 2.5);
  } else {
    if (id === 'bear' || id === 'puppy') { ell(0, 10, 5.5, 4); ctx.fillStyle = INK; ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(-3, 8); ctx.lineTo(3, 8); ctx.lineTo(0, 11); ctx.closePath(); ctx.fillStyle = '#ff8fb0'; ctx.fill(); }
    ctx.beginPath();
    if (mood === 'meh') { ctx.moveTo(-5, 19); ctx.lineTo(5, 18); }
    else if (mood === 'love' || mood === 'happy') { ctx.arc(0, 14, 6, 0.2, Math.PI - 0.2); }
    else { ctx.moveTo(-5, 15); ctx.quadraticCurveTo(-2.5, 18.5, 0, 15.5); ctx.quadraticCurveTo(2.5, 18.5, 5, 15); }
    ctx.stroke();
  }
  // 하트 눈빛
  if (mood === 'love') {
    ctx.fillStyle = '#ff6f9f';
    for (const sx of [-1, 1]) {
      const hx = sx * 44, hy = -30 + Math.sin(t * 5 + sx) * 3;
      ctx.beginPath();
      ctx.moveTo(hx, hy + 5);
      ctx.bezierCurveTo(hx - 9, hy - 2, hx - 5, hy - 9, hx, hy - 4);
      ctx.bezierCurveTo(hx + 5, hy - 9, hx + 9, hy - 2, hx, hy + 5);
      ctx.fill();
    }
  }
  ctx.restore();
}
