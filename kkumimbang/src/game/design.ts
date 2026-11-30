// 완성작(디자인) 데이터 구조와 그리기.
// 꾸미기 화면·결과·앨범·이미지 저장이 모두 같은 함수로 그려서 모양이 항상 일치한다.
import { drawShadow, drawSprite, sprite } from '../assets/assets';
import { caseDef, type CaseDef } from '../data/cases';
import { heartPath, rr } from '../ui/draw';
import { seeded } from '../core/math';

/** 케이스 크기 (논리 px, 배율 1 기준) */
export const CASE_W = 208;
export const CASE_H = 424;
export const CASE_R = 38;
/** 카메라 구멍 (케이스 중심 기준 로컬 좌표) */
export const CAM = { x: -CASE_W / 2 + 13, y: -CASE_H / 2 + 13, w: 82, h: 86, r: 24 };
/** 스티커 기본 표시 크기 (스프라이트 한 변) */
export const STICKER_SIZE = 72;

export interface PlacedData {
  id: string;
  /** 케이스 중심 기준 좌표 */
  x: number;
  y: number;
  rot: number;
  scale: number;
  pressed: boolean;
}

export interface Design {
  caseId: string;
  stickers: PlacedData[];
  coated: boolean;
  /** 앨범용 메타 */
  stars?: number;
  date?: number;
  customer?: string;
}

/** 케이스 외곽 경로 */
export function casePath(ctx: CanvasRenderingContext2D, cx: number, cy: number, k: number) {
  rr(ctx, cx - (CASE_W / 2) * k, cy - (CASE_H / 2) * k, CASE_W * k, CASE_H * k, CASE_R * k);
}

/** 스티커가 붙을 수 있는 영역으로 클립 (케이스 - 카메라 구멍) */
export function clipCase(ctx: CanvasRenderingContext2D, cx: number, cy: number, k: number) {
  ctx.beginPath();
  const x = cx - (CASE_W / 2) * k, y = cy - (CASE_H / 2) * k;
  roundRectSub(ctx, x, y, CASE_W * k, CASE_H * k, CASE_R * k);
  roundRectSub(ctx, cx + CAM.x * k, cy + CAM.y * k, CAM.w * k, CAM.h * k, CAM.r * k);
  ctx.clip('evenodd');
}

function roundRectSub(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 로컬 좌표가 케이스 안(카메라 제외)인지 */
export function insideCase(lx: number, ly: number, margin = 0) {
  const hw = CASE_W / 2 - margin, hh = CASE_H / 2 - margin;
  if (Math.abs(lx) > hw || Math.abs(ly) > hh) return false;
  // 모서리 둥근 부분
  const r = CASE_R;
  const qx = Math.abs(lx) - (hw - r), qy = Math.abs(ly) - (hh - r);
  if (qx > 0 && qy > 0 && qx * qx + qy * qy > r * r) return false;
  return true;
}

export function insideCamera(lx: number, ly: number) {
  return lx >= CAM.x && lx <= CAM.x + CAM.w && ly >= CAM.y && ly <= CAM.y + CAM.h;
}

// ── 케이스 그림 캐시 ───────────────────────

const caseCache = new Map<string, { body: HTMLCanvasElement; top: HTMLCanvasElement; res: number }>();
const PAD = 24;

function drawPattern(g: CanvasRenderingContext2D, d: CaseDef) {
  const x = -CASE_W / 2, y = -CASE_H / 2;
  const rnd = seeded(d.id.length * 997 + 13);
  switch (d.pattern) {
    case 'dots':
      g.fillStyle = d.accent;
      for (let yy = y + 10, row = 0; yy < -y; yy += 26, row++)
        for (let xx = x + (row % 2 ? 13 : 0); xx < -x + 13; xx += 26) {
          g.beginPath(); g.arc(xx, yy, 5.5, 0, Math.PI * 2); g.fill();
        }
      break;
    case 'check':
      g.fillStyle = d.accent;
      g.globalAlpha = 0.55;
      for (let xx = x; xx < -x; xx += 32) g.fillRect(xx, y, 16, CASE_H);
      for (let yy = y; yy < -y; yy += 32) g.fillRect(x, yy, CASE_W, 16);
      g.globalAlpha = 1;
      break;
    case 'stripe':
      g.strokeStyle = d.accent;
      g.lineWidth = 12;
      for (let i = -CASE_H; i < CASE_W + CASE_H; i += 30) {
        g.beginPath(); g.moveTo(x + i, y); g.lineTo(x + i - CASE_H, -y); g.stroke();
      }
      break;
    case 'hearts':
      g.fillStyle = d.accent;
      for (let yy = y + 16, row = 0; yy < -y; yy += 34, row++)
        for (let xx = x + (row % 2 ? 17 : 0); xx < -x + 17; xx += 34) {
          heartPath(g, xx, yy, 14); g.fill();
        }
      break;
    case 'gradient': {
      const gr = g.createLinearGradient(0, y, 0, -y);
      gr.addColorStop(0, '#ffd6a8');
      gr.addColorStop(0.45, d.base);
      gr.addColorStop(1, d.accent);
      g.fillStyle = gr;
      g.fillRect(x, y, CASE_W, CASE_H);
      break;
    }
    case 'glitter':
      for (let i = 0; i < 260; i++) {
        const gx = x + rnd() * CASE_W, gy = y + rnd() * CASE_H;
        g.fillStyle = ['#ffc2d6', '#c9b5ff', '#a8e6d8', '#fff2a8', '#ffffff'][i % 5];
        g.globalAlpha = 0.5 + rnd() * 0.5;
        g.beginPath(); g.arc(gx, gy, 0.8 + rnd() * 1.8, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      break;
  }
}

function buildCase(d: CaseDef, res: number) {
  const w = Math.ceil((CASE_W + PAD * 2) * res), h = Math.ceil((CASE_H + PAD * 2) * res);
  const body = document.createElement('canvas');
  body.width = w; body.height = h;
  const g = body.getContext('2d')!;
  g.scale(res, res);
  g.translate(CASE_W / 2 + PAD, CASE_H / 2 + PAD);
  // 바닥 그림자
  g.save();
  g.shadowColor = 'rgba(120,60,100,0.28)';
  g.shadowBlur = 16;
  g.shadowOffsetY = 8;
  g.fillStyle = d.base;
  rr(g, -CASE_W / 2, -CASE_H / 2, CASE_W, CASE_H, CASE_R);
  g.fill();
  g.restore();
  // 본체 + 무늬
  g.save();
  rr(g, -CASE_W / 2, -CASE_H / 2, CASE_W, CASE_H, CASE_R);
  g.clip();
  const base = g.createLinearGradient(-CASE_W / 2, -CASE_H / 2, CASE_W / 2, CASE_H / 2);
  base.addColorStop(0, '#ffffff');
  base.addColorStop(0.12, d.base);
  base.addColorStop(1, d.base);
  g.fillStyle = base;
  g.fillRect(-CASE_W / 2, -CASE_H / 2, CASE_W, CASE_H);
  drawPattern(g, d);
  // 측면 두께감
  const side = g.createLinearGradient(-CASE_W / 2, 0, CASE_W / 2, 0);
  side.addColorStop(0, 'rgba(255,255,255,0.45)');
  side.addColorStop(0.06, 'rgba(255,255,255,0)');
  side.addColorStop(0.94, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(90,40,80,0.10)');
  g.fillStyle = side;
  g.fillRect(-CASE_W / 2, -CASE_H / 2, CASE_W, CASE_H);
  g.restore();
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(140,90,120,0.22)';
  rr(g, -CASE_W / 2, -CASE_H / 2, CASE_W, CASE_H, CASE_R);
  g.stroke();

  // 위 레이어: 카메라 섬 + 테두리 하이라이트 (스티커 위에 그려짐)
  const top = document.createElement('canvas');
  top.width = w; top.height = h;
  const t = top.getContext('2d')!;
  t.scale(res, res);
  t.translate(CASE_W / 2 + PAD, CASE_H / 2 + PAD);
  // 구멍 테두리 (케이스 색으로 도톰하게)
  t.fillStyle = d.pattern === 'gradient' ? '#ffd6c0' : d.base;
  rr(t, CAM.x - 4, CAM.y - 4, CAM.w + 8, CAM.h + 8, CAM.r + 4);
  t.fill();
  t.strokeStyle = 'rgba(140,90,120,0.25)';
  t.lineWidth = 1.5;
  t.stroke();
  // 폰 카메라
  t.fillStyle = '#3e3546';
  rr(t, CAM.x, CAM.y, CAM.w, CAM.h, CAM.r);
  t.fill();
  const lens = (lx: number, ly: number, r: number) => {
    t.fillStyle = '#2a2330';
    t.beginPath(); t.arc(lx, ly, r + 3, 0, Math.PI * 2); t.fill();
    t.fillStyle = '#6e6378';
    t.beginPath(); t.arc(lx, ly, r + 1, 0, Math.PI * 2); t.fill();
    const lg = t.createRadialGradient(lx - r * 0.3, ly - r * 0.3, 1, lx, ly, r);
    lg.addColorStop(0, '#5d6a8f');
    lg.addColorStop(1, '#141019');
    t.fillStyle = lg;
    t.beginPath(); t.arc(lx, ly, r, 0, Math.PI * 2); t.fill();
    t.fillStyle = 'rgba(255,255,255,0.7)';
    t.beginPath(); t.arc(lx - r * 0.35, ly - r * 0.35, r * 0.22, 0, Math.PI * 2); t.fill();
  };
  lens(CAM.x + 24, CAM.y + 24, 13);
  lens(CAM.x + 24, CAM.y + 62, 13);
  lens(CAM.x + 60, CAM.y + 43, 13);
  t.fillStyle = '#fff6d6';
  t.beginPath(); t.arc(CAM.x + 62, CAM.y + 14, 4.5, 0, Math.PI * 2); t.fill();
  t.fillStyle = '#29222e';
  t.beginPath(); t.arc(CAM.x + 62, CAM.y + 72, 3, 0, Math.PI * 2); t.fill();
  // 케이스 가장자리 광택
  t.save();
  rr(t, -CASE_W / 2, -CASE_H / 2, CASE_W, CASE_H, CASE_R);
  t.clip();
  t.strokeStyle = 'rgba(255,255,255,0.6)';
  t.lineWidth = 3;
  rr(t, -CASE_W / 2 + 2.5, -CASE_H / 2 + 2.5, CASE_W - 5, CASE_H - 5, CASE_R - 2);
  t.stroke();
  t.restore();
  return { body, top, res };
}

function getCase(id: string, px: number) {
  // 해상도 단계를 0.5 단위로 나눠 캐시 재사용
  const res = Math.min(6, Math.ceil(px * 2) / 2);
  const key = id + '@' + res;
  let c = caseCache.get(key);
  if (!c) {
    c = buildCase(caseDef(id), res);
    caseCache.set(key, c);
  }
  return c;
}

/** 케이스 본체 (px = 캔버스 픽셀 배율 × k) */
export function drawCaseBody(ctx: CanvasRenderingContext2D, caseId: string, cx: number, cy: number, k: number, px: number) {
  const c = getCase(caseId, px * k);
  ctx.drawImage(c.body, cx - (CASE_W / 2 + PAD) * k, cy - (CASE_H / 2 + PAD) * k, (CASE_W + PAD * 2) * k, (CASE_H + PAD * 2) * k);
}

export function drawCaseTop(ctx: CanvasRenderingContext2D, caseId: string, cx: number, cy: number, k: number, px: number) {
  const c = getCase(caseId, px * k);
  ctx.drawImage(c.top, cx - (CASE_W / 2 + PAD) * k, cy - (CASE_H / 2 + PAD) * k, (CASE_W + PAD * 2) * k, (CASE_H + PAD * 2) * k);
}

/**
 * 코팅 레이어 (케이스 클립 안에서 호출). shine = 0~1 반짝 띠 위치 애니메이션
 */
export function drawCoat(ctx: CanvasRenderingContext2D, cx: number, cy: number, k: number, alpha = 1, shine = -1) {
  const x = cx - (CASE_W / 2) * k, y = cy - (CASE_H / 2) * k, w = CASE_W * k, h = CASE_H * k;
  ctx.save();
  ctx.globalAlpha = alpha;
  // 홀로그램 틴트
  const holo = ctx.createLinearGradient(x, y, x + w, y + h);
  holo.addColorStop(0, 'rgba(255,190,220,0.20)');
  holo.addColorStop(0.35, 'rgba(190,240,255,0.16)');
  holo.addColorStop(0.65, 'rgba(220,200,255,0.20)');
  holo.addColorStop(1, 'rgba(255,240,190,0.16)');
  ctx.fillStyle = holo;
  ctx.fillRect(x, y, w, h);
  // 고정 광택 띠
  const gl = ctx.createLinearGradient(x, y, x + w * 0.9, y + h * 0.5);
  gl.addColorStop(0, 'rgba(255,255,255,0.0)');
  gl.addColorStop(0.32, 'rgba(255,255,255,0.0)');
  gl.addColorStop(0.4, 'rgba(255,255,255,0.38)');
  gl.addColorStop(0.47, 'rgba(255,255,255,0.0)');
  gl.addColorStop(0.55, 'rgba(255,255,255,0.18)');
  gl.addColorStop(0.6, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = gl;
  ctx.fillRect(x, y, w, h);
  // 지나가는 반짝 띠
  if (shine >= 0 && shine <= 1) {
    const sx = x - w + shine * w * 3;
    const sg = ctx.createLinearGradient(sx, y, sx + w * 0.6, y + h * 0.35);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, 'rgba(255,255,255,0.7)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

/** 붙은 스티커 하나 그리기 */
export function drawPlaced(ctx: CanvasRenderingContext2D, s: PlacedData, cx: number, cy: number, k: number, extraScale = 1) {
  const size = STICKER_SIZE * s.scale * k * extraScale;
  const x = cx + s.x * k, y = cy + s.y * k;
  drawShadow(ctx, s.id, x, y, size, s.rot, s.pressed ? 0 : 0.12);
  drawSprite(ctx, sprite(s.id).art, x, y, size, s.rot);
}

/** 완성작 전체 그리기 (결과·앨범·이미지 저장용, 애니메이션 없음) */
export function renderDesign(ctx: CanvasRenderingContext2D, d: Design, cx: number, cy: number, k: number, px: number) {
  drawCaseBody(ctx, d.caseId, cx, cy, k, px);
  ctx.save();
  clipCase(ctx, cx, cy, k);
  for (const s of d.stickers) drawPlaced(ctx, s, cx, cy, k);
  if (d.coated) drawCoat(ctx, cx, cy, k);
  ctx.restore();
  drawCaseTop(ctx, d.caseId, cx, cy, k, px);
}
