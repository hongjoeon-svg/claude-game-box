// 공용 그리기 도우미와 파스텔 테마 색상

export const FONT = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", -apple-system, sans-serif';

export const C = {
  bg: '#ffe9f1',
  bg2: '#fff6e9',
  ink: '#5b4560',
  inkSoft: '#9b86a0',
  pink: '#ff8fb8',
  pinkDeep: '#f06a9c',
  mint: '#7fdcc4',
  mintDeep: '#45bfa0',
  lemon: '#ffd96b',
  sky: '#8ccaff',
  lilac: '#c6a8ff',
  white: '#ffffff',
  panel: '#fffafc',
  line: '#f1d9e4',
  coin: '#ffc93c',
};

/** 둥근 사각형 경로 */
export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/** 귀여운 카드: 아래로 살짝 두께감 있는 그림자 */
export function card(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, edge = 'rgba(160,110,140,0.18)', depth = 4) {
  ctx.fillStyle = edge;
  rr(ctx, x, y + depth, w, h, r);
  ctx.fill();
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, r);
  ctx.fill();
}

export function text(
  ctx: CanvasRenderingContext2D, s: string, x: number, y: number,
  size = 16, color: string = C.ink, align: CanvasTextAlign = 'center', weight = 800, baseline: CanvasTextBaseline = 'middle',
) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(s, x, y);
}

/** 테두리 있는 글씨 (타이틀·별점 등) */
export function outlineText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, fill: string, stroke: string, lw = 6) {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = stroke;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(s, x, y);
}

/** 자동 줄바꿈 텍스트 (한국어는 글자 단위로 끊어도 자연스러움). 줄 수를 반환 */
export function wrapText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, lineH: number, size = 15, color: string = C.ink, align: CanvasTextAlign = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const lines: string[] = [];
  for (const para of s.split('\n')) {
    const words = para.split(' ');
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = w;
      } else line = test;
    }
    lines.push(line);
  }
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
  return lines.length;
}

/** 코인 아이콘 */
export function coinIcon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = '#e8a91a';
  ctx.beginPath();
  ctx.arc(x, y + r * 0.12, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.coin;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8a91a';
  ctx.lineWidth = Math.max(1, r * 0.16);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.58, 0, Math.PI * 2);
  ctx.stroke();
}

/** 별 경로 */
export function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, inner = 0.48, n = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 ? r * inner : r;
    const a = rot + (i * Math.PI) / n;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
}

/** 둥근 별 (모서리 부드럽게) */
export function softStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke?: string) {
  ctx.save();
  ctx.lineJoin = 'round';
  starPath(ctx, x, y, r, 0.5);
  if (stroke) {
    ctx.lineWidth = r * 0.28;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.lineWidth = r * 0.16;
  ctx.strokeStyle = fill;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

/** 하트 경로 (중심 x,y / 폭 s) */
export function heartPath(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.42);
  ctx.bezierCurveTo(x - s * 0.62, y + s * 0.02, x - s * 0.56, y - s * 0.52, x, y - s * 0.22);
  ctx.bezierCurveTo(x + s * 0.56, y - s * 0.52, x + s * 0.62, y + s * 0.02, x, y + s * 0.42);
  ctx.closePath();
}
