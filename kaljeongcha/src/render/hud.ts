// =====================================================================
//  게임 화면 HUD (캔버스): 속도계, 브레이크 단계, 남은 거리 + 정밀 눈금자, 상단 정보
// =====================================================================
import { GRADE_COLOR, GRADE_LABEL, failText, formatCm, type Judgement, type ScoreResult } from '../core/judge';
import type { View } from './view';

export interface ResultHud {
  j: Judgement;
  s: ScoreResult;
  /** 표시 후 경과 초 */
  t: number;
}

export interface HudState {
  speedKmh: number;
  maxKmh: number;
  brake: number;
  /** 정지선까지 남은 거리 (m). 음수면 지나침 */
  remaining: number;
  /** 출발 지점 → 정지선 진행도 0~1 */
  progress: number;
  showHint: boolean;
  lineName: string;
  lineColor: string;
  stationName: string;
  stationIndex: number;
  stationCount: number;
  score: number;
  combo: number;
  /** 변수 아이콘 */
  tags: string[];
  /** 이 역의 허용 오차 배율 (짧은 승강장 등) */
  tolScale: number;
  time: number;
  /** 0~1: 변수 배너/다음 역 안내 */
  banner: { text: string; sub: string; alpha: number } | null;
  result: ResultHud | null;
  fails: number;
  maxFails: number;
}

export const BOTTOM_PANEL = 150;

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function formatDistance(m: number): string {
  const a = Math.abs(m);
  if (a < 1) return `${Math.round(a * 100)} cm`;
  if (a < 100) return `${a.toFixed(1)} m`;
  return `${Math.round(a)} m`;
}

export function drawHud(ctx: CanvasRenderingContext2D, v: View, h: HudState): void {
  const W = v.W;
  const top = v.insets.top;
  const bottomH = BOTTOM_PANEL + v.insets.bottom;
  const panelY = v.H - bottomH;

  // ---------- 상단 ----------
  const pad = 12;
  const ty = top + 8;
  // 노선 / 역 이름 알약
  ctx.font = '800 15px ' + FONT;
  const label = `${h.stationName}`;
  const lw = Math.max(120, ctx.measureText(label).width + 56);
  ctx.fillStyle = 'rgba(15,18,24,0.78)';
  rr(ctx, pad, ty, lw, 40, 20);
  ctx.fill();
  ctx.fillStyle = h.lineColor;
  ctx.beginPath();
  ctx.arc(pad + 20, ty + 20, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '900 11px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(h.stationIndex + 1), pad + 20, ty + 20.5);
  ctx.textAlign = 'left';
  ctx.font = '600 10px ' + FONT;
  ctx.fillStyle = '#aab4c3';
  ctx.fillText(`${h.lineName} · ${h.stationIndex + 1}/${h.stationCount}`, pad + 38, ty + 13);
  ctx.font = '800 15px ' + FONT;
  ctx.fillStyle = '#fff';
  ctx.fillText(label, pad + 38, ty + 28);

  // 점수 / 콤보 (오른쪽, 일시정지 버튼 자리 왼쪽)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = '900 20px ' + FONT;
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 4;
  ctx.fillText(h.score.toLocaleString('ko-KR'), W - pad - 52, ty + 16);
  if (h.combo >= 2) {
    ctx.font = '800 12px ' + FONT;
    ctx.fillStyle = '#ffd400';
    ctx.fillText(`🔥 칼정차 ${h.combo}연속`, W - pad - 52, ty + 34);
  }
  ctx.shadowBlur = 0;
  // 실패 램프 (●●○ — 다 차면 운행 중지)
  for (let i = 0; i < h.maxFails; i++) {
    const lx = W - pad - 52 - i * 14;
    const ly = ty + (h.combo >= 2 ? 50 : 34);
    ctx.beginPath();
    ctx.arc(lx - 5, ly, 5, 0, Math.PI * 2);
    ctx.fillStyle = i < h.fails ? '#ff4d5e' : 'rgba(255,255,255,0.25)';
    ctx.fill();
  }

  // 변수 태그
  let tx = pad;
  const tagY = ty + 48;
  ctx.font = '700 11px ' + FONT;
  ctx.textAlign = 'left';
  for (const t of h.tags) {
    const w = ctx.measureText(t).width + 14;
    ctx.fillStyle = 'rgba(15,18,24,0.7)';
    rr(ctx, tx, tagY, w, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(t, tx + 7, tagY + 11.5);
    tx += w + 6;
  }

  // 진행 게이지 (출발 → 역)
  const gy = tagY + (h.tags.length ? 30 : 4);
  const gx0 = pad + 4;
  const gx1 = W - pad - 4;
  ctx.fillStyle = 'rgba(15,18,24,0.55)';
  rr(ctx, gx0 - 4, gy, gx1 - gx0 + 8, 14, 7);
  ctx.fill();
  ctx.fillStyle = h.lineColor;
  rr(ctx, gx0, gy + 4, Math.max(6, (gx1 - gx0) * Math.min(1, h.progress)), 6, 3);
  ctx.fill();
  ctx.fillStyle = '#ffd400';
  ctx.fillRect(gx1 - 2, gy + 1, 3, 12);
  ctx.font = '12px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText('🚇', gx0 + (gx1 - gx0) * Math.min(1, h.progress), gy + 7);

  // ---------- 하단 패널 ----------
  const g = ctx.createLinearGradient(0, panelY - 20, 0, v.H);
  g.addColorStop(0, 'rgba(12,14,20,0)');
  g.addColorStop(0.18, 'rgba(12,14,20,0.82)');
  g.addColorStop(1, 'rgba(12,14,20,0.95)');
  ctx.fillStyle = g;
  ctx.fillRect(0, panelY - 20, W, bottomH + 20);

  const cy = panelY + 58;
  // 속도계 (왼쪽)
  drawSpeedo(ctx, 16 + 46, cy + 6, 46, h.speedKmh, h.maxKmh);

  // 브레이크 단계 (오른쪽)
  drawBrake(ctx, W - 16 - 34, panelY + 14, 34, 92, h.brake);

  // 남은 거리 (가운데)
  const mx = W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9aa5b5';
  ctx.font = '700 11px ' + FONT;
  ctx.fillText(h.result ? '정차 위치' : h.remaining >= 0 ? '정지선까지' : '정지선 지나침', mx, panelY + 16);
  const near = Math.abs(h.remaining) < 1;
  ctx.fillStyle = h.result ? GRADE_COLOR[h.result.j.grade] : h.remaining < 0 ? '#ff6b6b' : near ? '#ffd400' : '#ffffff';
  ctx.font = `900 ${near ? 34 : 30}px ` + FONT;
  ctx.fillText(formatDistance(h.remaining), mx, panelY + 46);

  // 정밀 눈금자
  drawRuler(ctx, mx, panelY + 84, Math.min(W - 200, 220), h.remaining, h.tolScale);

  // 안내
  if (h.showHint) {
    const a = 0.6 + 0.4 * Math.sin(h.time * 4);
    ctx.globalAlpha = a;
    ctx.fillStyle = '#ffd400';
    ctx.font = '800 15px ' + FONT;
    ctx.fillText('👆 화면을 꾹 누르면 브레이크', mx, panelY - 18);
    ctx.globalAlpha = 1;
  }

  if (h.result) drawResult(ctx, v, h.result);

  // 배너 (다음 역 안내 / 변수 경고)
  if (h.banner && h.banner.alpha > 0) {
    const b = h.banner;
    ctx.globalAlpha = b.alpha;
    const by = v.H * 0.3;
    ctx.fillStyle = 'rgba(12,14,20,0.82)';
    rr(ctx, 24, by - 36, W - 48, 72, 16);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 22px ' + FONT;
    ctx.fillText(b.text, W / 2, by - 8);
    ctx.fillStyle = '#ffe08a';
    ctx.font = '700 13px ' + FONT;
    ctx.fillText(b.sub, W / 2, by + 18);
    ctx.globalAlpha = 1;
  }
}

export const FONT = "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', system-ui, sans-serif";

function drawSpeedo(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, kmhV: number, maxKmh: number): void {
  const a0 = Math.PI * 0.8;
  const a1 = Math.PI * 2.2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2b3342';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, a0, a1);
  ctx.stroke();
  const t = Math.min(1, kmhV / maxKmh);
  ctx.strokeStyle = t > 0.75 ? '#ff9b3d' : '#2bd47d';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, a0, a0 + (a1 - a0) * t);
  ctx.stroke();
  // 눈금
  ctx.strokeStyle = '#596377';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + ((a1 - a0) * i) / 10;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
    ctx.lineTo(cx + Math.cos(a) * (r - 17), cy + Math.sin(a) * (r - 17));
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 22px ' + FONT;
  ctx.fillText(String(Math.round(kmhV)), cx, cy - 2);
  ctx.fillStyle = '#9aa5b5';
  ctx.font = '700 10px ' + FONT;
  ctx.fillText('km/h', cx, cy + 16);
}

function drawBrake(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, brake: number): void {
  const n = 8;
  const segH = (h - 18) / n;
  ctx.fillStyle = '#9aa5b5';
  ctx.font = '800 10px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('브레이크', x + w / 2, y + h - 4);
  for (let i = 0; i < n; i++) {
    const on = brake * n > i + 0.02;
    const partial = Math.max(0, Math.min(1, brake * n - i));
    const yy = y + (n - 1 - i) * segH;
    ctx.fillStyle = '#2b3342';
    rr(ctx, x, yy, w, segH - 2, 3);
    ctx.fill();
    if (on) {
      ctx.fillStyle = i >= 6 ? '#ff4d5e' : i >= 3 ? '#ff9b3d' : '#ffd400';
      ctx.globalAlpha = 0.35 + 0.65 * partial;
      rr(ctx, x, yy, w, segH - 2, 3);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

/** 로그 눈금: 가운데 = 정지선, 왼쪽 = 아직 멀리, 오른쪽 = 지나침 */
function drawRuler(ctx: CanvasRenderingContext2D, cx: number, cy: number, width: number, remaining: number, tolScale: number): void {
  const half = width / 2;
  const maxLog = Math.log10(1 + 300 * 10);
  const pos = (d: number) => {
    // d = 정지선까지 거리 (양수 = 아직), 화면에서는 왼쪽
    const s = Math.sign(d);
    return cx - (s * Math.log10(1 + Math.abs(d) * 10) * half) / maxLog;
  };
  ctx.fillStyle = '#2b3342';
  rr(ctx, cx - half - 6, cy - 7, width + 12, 14, 7);
  ctx.fill();
  // 판정 구간 색
  const zones: [number, string][] = [
    [1.5 * tolScale, 'rgba(255,155,61,0.55)'],
    [0.5 * tolScale, 'rgba(43,212,125,0.6)'],
    [0.1 * tolScale, 'rgba(255,212,0,0.95)'],
  ];
  for (const [z, c] of zones) {
    ctx.fillStyle = c;
    const a = pos(z);
    const b = pos(-z);
    ctx.fillRect(a, cy - 5, b - a, 10);
  }
  // 눈금
  ctx.fillStyle = '#6c778a';
  ctx.font = '600 8px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const [d, t] of [
    [100, '100m'],
    [10, '10m'],
    [1, '1m'],
  ] as [number, string][]) {
    const x = pos(d);
    ctx.fillRect(x - 0.5, cy - 7, 1, 14);
    ctx.fillText(t, x, cy + 9);
  }
  // 열차 앞머리
  const clamped = Math.max(-300, Math.min(300, remaining));
  const tx = pos(clamped);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(tx, cy - 3);
  ctx.lineTo(tx - 6, cy - 14);
  ctx.lineTo(tx + 6, cy - 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(tx - 1, cy - 7, 2, 14);
}

/** 역 정차 결과: 오차 cm 를 크게 */
function drawResult(ctx: CanvasRenderingContext2D, v: View, r: ResultHud): void {
  const W = v.W;
  const cx = W / 2;
  const cy = v.insets.top + v.H * 0.27;
  const t = r.t;
  const pop = t < 0.18 ? 0.6 + (t / 0.18) * 0.55 : t < 0.3 ? 1.15 - ((t - 0.18) / 0.12) * 0.15 : 1;
  const col = GRADE_COLOR[r.j.grade];
  ctx.save();
  ctx.translate(cx, cy);

  // 칼정차: 빛줄기
  if (r.j.grade === 'kal') {
    ctx.save();
    ctx.rotate(t * 0.6);
    ctx.fillStyle = 'rgba(255,212,0,0.16)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate((Math.PI * 2) / 12);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-18, -W);
      ctx.lineTo(18, -W);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.scale(pop, pop);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  // 등급
  const label = r.j.grade === 'fail' ? failText(r.j) : GRADE_LABEL[r.j.grade];
  ctx.font = `900 ${r.j.grade === 'kal' ? 40 : 30}px ` + FONT;
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(10,12,18,0.85)';
  ctx.strokeText(label, 0, -46);
  ctx.fillStyle = col;
  ctx.fillText(label, 0, -46);

  // 오차 cm (가장 크게)
  const cm = formatCm(r.j.absCm);
  ctx.font = '900 76px ' + FONT;
  ctx.lineWidth = 10;
  ctx.strokeText(cm, 0, 18);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(cm, 0, 18);

  // 방향
  ctx.font = '800 15px ' + FONT;
  ctx.lineWidth = 5;
  const dir = r.j.side === 'exact' ? '정확히 정지선' : r.j.side === 'over' ? '정지선 지나침 ▶' : '◀ 정지선 못 미침';
  ctx.strokeText(dir, 0, 68);
  ctx.fillStyle = '#dfe6ee';
  ctx.fillText(dir, 0, 68);

  // 점수 / 콤보
  if (r.s.points > 0) {
    ctx.font = '900 22px ' + FONT;
    const txt = `+${r.s.points.toLocaleString('ko-KR')}`;
    ctx.strokeText(txt, 0, 100);
    ctx.fillStyle = col;
    ctx.fillText(txt, 0, 100);
  }
  if (r.s.combo >= 2) {
    ctx.font = '900 16px ' + FONT;
    const txt = `🔥 ${r.s.combo}연속 칼정차 ×${r.s.multiplier.toFixed(2).replace(/0$/, '')}`;
    ctx.strokeText(txt, 0, 128);
    ctx.fillStyle = '#ffd400';
    ctx.fillText(txt, 0, 128);
  }
  ctx.restore();
}
