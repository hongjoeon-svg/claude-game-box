// 결과 이미지 카드 (Canvas → PNG). 정답 내용은 넣지 않는다.

import type { DayResult } from '../core/types';
import { CATEGORIES } from '../core/types';
import { correctCount, MAX_SCORE, rankTitle, totalSeconds } from '../core/scoring';
import { formatKoreanDate } from '../core/date';
import { mascotSVG } from './art';

const W = 1080;
const H = 1350;
const FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", "Malgun Gothic", sans-serif';

function loadSvg(svg: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  });
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export async function renderResultCard(r: DayResult, opts: { streak: number; archive: boolean }): Promise<Blob | null> {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  if (!c) return null;

  // 배경: 종이 + 모눈
  c.fillStyle = '#FFF7EA';
  c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(176,122,85,0.10)';
  c.lineWidth = 2;
  for (let x = 0; x <= W; x += 54) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, H);
    c.stroke();
  }
  for (let y = 0; y <= H; y += 54) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(W, y);
    c.stroke();
  }

  // 포스트잇
  c.save();
  c.translate(W / 2, 700);
  c.rotate(-0.02);
  c.shadowColor = 'rgba(80,50,20,0.18)';
  c.shadowBlur = 40;
  c.shadowOffsetY = 18;
  c.fillStyle = '#FFE68A';
  roundRect(c, -430, -470, 860, 900, 18);
  c.fill();
  c.restore();

  // 마스코트
  const mascot = await loadSvg(mascotSVG(correctCount(r) >= 3 ? 'happy' : 'sad'));
  if (mascot) c.drawImage(mascot, W / 2 - 110, 70, 220, 213);

  c.textAlign = 'center';
  c.fillStyle = '#2B2A33';
  c.font = `800 46px ${FONT}`;
  c.fillText('하루 한 판 직장인 뇌풀기', W / 2, 340);
  c.font = `600 34px ${FONT}`;
  c.fillStyle = '#6B5B4B';
  c.fillText(`#${r.puzzle} · ${formatKoreanDate(r.date)}${opts.archive ? ' · 복습' : ''}`, W / 2, 396);

  // 점수
  const cc = correctCount(r);
  c.fillStyle = '#2B2A33';
  c.font = `900 190px ${FONT}`;
  c.fillText(`${cc}/5`, W / 2, 600);
  c.font = `700 44px ${FONT}`;
  c.fillText(`${r.score} / ${MAX_SCORE}점`, W / 2, 670);

  // 결과 칸 (이모지 대신 직접 그린 사각형 — 기기마다 이모지 모양이 달라서)
  const box = 128;
  const gap = 22;
  const total = box * 5 + gap * 4;
  let x = W / 2 - total / 2;
  r.answers.forEach((a, i) => {
    c.fillStyle = a.correct ? '#2FB67C' : '#E5484D';
    roundRect(c, x, 730, box, box, 22);
    c.fill();
    c.fillStyle = '#fff';
    c.font = `900 64px ${FONT}`;
    c.fillText(a.correct ? 'O' : 'X', x + box / 2, 730 + 88);
    c.fillStyle = '#6B5B4B';
    c.font = `700 28px ${FONT}`;
    c.fillText(CATEGORIES[i]?.short ?? '', x + box / 2, 730 + box + 42);
    x += box + gap;
  });

  c.fillStyle = '#2B2A33';
  c.font = `700 40px ${FONT}`;
  const meta = [`⏱ ${totalSeconds(r)}초`];
  if (!opts.archive && opts.streak > 0) meta.push(`🔥 ${opts.streak}일 연속`);
  c.fillText(meta.join('   '), W / 2, 1000);

  // 결재 도장
  const rank = rankTitle(cc);
  c.save();
  c.translate(820, 1060);
  c.rotate(-0.22);
  c.strokeStyle = '#E5484D';
  c.fillStyle = '#E5484D';
  c.lineWidth = 9;
  c.beginPath();
  c.arc(0, 0, 105, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, 0, 88, 0, Math.PI * 2);
  c.stroke();
  c.font = `900 ${rank.stamp.length > 3 ? 40 : 52}px ${FONT}`;
  c.fillText(rank.stamp, 0, 16);
  c.restore();

  c.fillStyle = '#6B5B4B';
  c.font = `700 36px ${FONT}`;
  c.fillText(rank.title, W / 2, 1090);

  c.fillStyle = '#9C8B78';
  c.font = `600 30px ${FONT}`;
  c.fillText('매일 같은 5문제 · 출근길 3분 두뇌 체조', W / 2, 1270);

  return new Promise((resolve) => cv.toBlob((b) => resolve(b), 'image/png'));
}
