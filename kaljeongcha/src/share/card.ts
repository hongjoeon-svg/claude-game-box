// =====================================================================
//  공유 카드: 노선 결과 → 1080×1350 PNG (인스타 4:5)
//  이모지는 기기마다 모양이 달라서 그림에는 색 네모로 직접 그리고, 문구에만 🟩🟨🟧🟥 사용
// =====================================================================
import { CONFIG } from '../config';
import { GRADE_EMOJI, type Grade } from '../core/judge';
import type { LineSummary } from '../core/run';
import type { LineBest } from '../core/save';
import type { LineDef } from '../data/lines';
import type { Skin } from '../render/themes';

/** 공유 문구 이모지(🟩🟨🟧🟥)와 같은 색 */
const SQUARE: Record<Grade, string> = { kal: '#2bd47d', good: '#ffd400', meh: '#ff9b3d', fail: '#ff4d5e' };

export const CARD_W = 1080;
export const CARD_H = 1350;
const FONT = "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', system-ui, sans-serif";

/** 공유 문구 — 예: "오늘 순환선 평균 오차 12cm 🚇 칼정차 7회" */
export function shareText(sum: LineSummary, line: LineDef): string {
  const row = sum.stations.map((r) => GRADE_EMOJI[r.grade]).join('');
  const stars = '⭐'.repeat(sum.stars);
  const head = sum.completed
    ? `오늘 ${line.name} 평균 오차 ${sum.avgCm}cm 🚇 칼정차 ${sum.kalCount}회`
    : `${line.name} ${sum.stations.length}역에서 운행 중지… 🚇 칼정차 ${sum.kalCount}회`;
  const lines = [head, row + (stars ? ` ${stars}` : ''), CONFIG.share.hashtag];
  if (CONFIG.share.url) lines.push(CONFIG.share.url);
  return lines.join('\n');
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, on: boolean): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fillStyle = on ? '#ffd400' : 'rgba(255,255,255,0.14)';
  ctx.fill();
}

export function renderShareCard(sum: LineSummary, line: LineDef, best: LineBest, skin: Skin, date = new Date()): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = CARD_W;
  cv.height = CARD_H;
  const ctx = cv.getContext('2d')!;
  const W = CARD_W;
  const cx = W / 2;

  // 배경
  const g = ctx.createLinearGradient(0, 0, 0, CARD_H);
  g.addColorStop(0, '#1a2030');
  g.addColorStop(1, '#0d1017');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, CARD_H);
  // 노선 색 띠
  ctx.fillStyle = line.color;
  ctx.fillRect(0, 0, W, 18);
  ctx.globalAlpha = 0.08;
  ctx.beginPath();
  ctx.arc(W * 0.85, 160, 380, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 머리
  ctx.fillStyle = '#ffd400';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText('칼정차 기관사', cx, 96);
  ctx.fillStyle = '#8b96a8';
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(`${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')} 운행 기록`, cx, 152);

  // 노선 배지 + 이름
  const title = `${line.name} ${sum.completed ? '완주' : '운행 중지'}`;
  ctx.font = `900 72px ${FONT}`;
  const tw = ctx.measureText(title).width;
  const bx = cx - tw / 2 - 60;
  ctx.fillStyle = line.color;
  ctx.beginPath();
  ctx.arc(bx, 258, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = `900 44px ${FONT}`;
  ctx.fillText(line.badge, bx, 260);
  ctx.font = `900 72px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(title, bx + 64, 262);
  ctx.textAlign = 'center';

  // 별
  for (let i = 0; i < 3; i++) star(ctx, cx + (i - 1) * 120, 378, 50, i < sum.stars);

  // 평균 오차 (가장 크게)
  ctx.fillStyle = '#8b96a8';
  ctx.font = `800 36px ${FONT}`;
  ctx.fillText('평균 오차', cx, 482);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 210px ${FONT}`;
  const num = String(sum.avgCm);
  const nw = ctx.measureText(num).width;
  ctx.fillText(num, cx - 40, 610);
  ctx.font = `900 80px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('cm', cx - 40 + nw / 2 + 12, 650);
  ctx.textAlign = 'center';

  // 역별 결과 네모 줄
  const n = sum.stations.length;
  const size = Math.min(84, (W - 160 - (n - 1) * 14) / Math.max(1, n));
  const gap = 14;
  const rowW = n * size + (n - 1) * gap;
  let x = cx - rowW / 2;
  const y = 760;
  for (const r of sum.stations) {
    ctx.fillStyle = SQUARE[r.grade as Grade];
    rr(ctx, x, y, size, size, 14);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.font = `800 ${Math.round(size * 0.3)}px ${FONT}`;
    ctx.fillText(r.absCm >= 1000 ? '✕' : String(r.absCm), x + size / 2, y + size / 2 + 2);
    x += size + gap;
  }
  ctx.fillStyle = '#6c778a';
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText('역별 오차 (cm)   ■ 칼정차  ■ 좋음  ■ 아쉬움  ■ 실패', cx, y + size + 46);
  // 범례 색
  {
    const legend = '역별 오차 (cm)   ■ 칼정차  ■ 좋음  ■ 아쉬움  ■ 실패';
    const full = ctx.measureText(legend).width;
    const parts: [string, Grade][] = [
      ['■ 칼정차', 'kal'],
      ['■ 좋음', 'good'],
      ['■ 아쉬움', 'meh'],
      ['■ 실패', 'fail'],
    ];
    let px = cx - full / 2 + ctx.measureText('역별 오차 (cm)   ').width;
    ctx.textAlign = 'left';
    for (const [t, gr] of parts) {
      ctx.fillStyle = SQUARE[gr];
      ctx.fillText('■', px, y + size + 46);
      px += ctx.measureText(t + '  ').width;
    }
    ctx.textAlign = 'center';
  }

  // 통계 3칸
  const stats: [string, string][] = [
    ['칼정차', `${sum.kalCount}회`],
    ['최고 콤보', `${sum.bestCombo}연속`],
    ['최고 기록', best.bestAvgCm === null ? '—' : `${best.bestAvgCm}cm`],
  ];
  const boxW = 290;
  const boxY = 958;
  stats.forEach(([label, value], i) => {
    const bx2 = cx + (i - 1) * (boxW + 24) - boxW / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    rr(ctx, bx2, boxY, boxW, 150, 28);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 58px ${FONT}`;
    ctx.fillText(value, bx2 + boxW / 2, boxY + 62);
    ctx.fillStyle = '#8b96a8';
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText(label, bx2 + boxW / 2, boxY + 116);
  });

  // 바닥: 정지선에 선 열차 그림
  drawStopIllustration(ctx, line.color, skin, CARD_H - 232);

  ctx.fillStyle = '#6c778a';
  ctx.font = `700 28px ${FONT}`;
  ctx.fillText(`${CONFIG.share.hashtag}${CONFIG.share.url ? '  ·  ' + CONFIG.share.url : ''}`, cx, CARD_H - 40);
  return cv;
}

/** 카드 아래 장식: 승강장 + 정지선 + 열차 앞머리 */
function drawStopIllustration(ctx: CanvasRenderingContext2D, lineColor: string, skin: Skin, top: number): void {
  const W = CARD_W;
  const base = top + 120;
  const lineX = W * 0.62;
  // 승강장 바닥
  ctx.fillStyle = '#2a3140';
  ctx.fillRect(0, base, W, 22);
  ctx.fillStyle = '#f2c230';
  ctx.fillRect(0, base + 4, W, 6);
  // 정지선
  ctx.fillStyle = '#ffd400';
  ctx.fillRect(lineX - 5, base - 112, 10, 134);
  ctx.fillRect(lineX - 30, base - 150, 60, 44);
  ctx.fillStyle = '#111';
  ctx.font = `900 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('6', lineX, base - 126);
  // 열차 앞머리 (정지선에 딱)
  const stripe = skin.useLineColor ? lineColor : skin.stripe;
  const nose = lineX;
  const h = 104;
  ctx.fillStyle = skin.body;
  ctx.beginPath();
  ctx.moveTo(0, base - h);
  ctx.lineTo(nose - 40, base - h);
  ctx.quadraticCurveTo(nose - 8, base - h + 6, nose - 3, base - h + 40);
  ctx.lineTo(nose, base - 16);
  ctx.quadraticCurveTo(nose, base - 4, nose - 12, base - 4);
  ctx.lineTo(0, base - 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = stripe;
  ctx.fillRect(0, base - 44, nose - 2, 10);
  ctx.fillStyle = skin.window;
  ctx.beginPath();
  ctx.moveTo(nose - 70, base - h + 12);
  ctx.lineTo(nose - 38, base - h + 12);
  ctx.quadraticCurveTo(nose - 14, base - h + 20, nose - 8, base - h + 44);
  ctx.lineTo(nose - 70, base - h + 44);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(nose - 190 - i * 150, base - h + 14, 96, 34);
  }
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath();
  ctx.arc(nose - 8, base - 30, 6, 0, Math.PI * 2);
  ctx.fill();
  // 0cm 말풍선
  ctx.fillStyle = '#ffd400';
  rr(ctx, lineX + 30, base - 104, 120, 50, 25);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = `900 30px ${FONT}`;
  ctx.fillText('딱!', lineX + 90, base - 78);
}

export function canvasToBlob(cv: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob 실패'))), 'image/png'));
}
