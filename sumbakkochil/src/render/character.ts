// ─────────────────────────────────────────────────────────────
// 캐릭터 "말랑이": 둥근 젤리 같은 단순한 사람 실루엣.
// 좌표는 "캐릭터 박스"(BOX_W x BOX_H, 맵 픽셀) 기준.
// 실루엣은 Path2D 하나 → 마스크/클리핑/판정에 그대로 사용.
// ─────────────────────────────────────────────────────────────
import { makeCanvas, type Ctx } from './draw';
import { C, OUTLINE } from './theme';

export const BOX_W = 240;
export const BOX_H = 420;

export type PoseId = 'stand' | 'crouch' | 'wall';

export interface Pose {
  id: PoseId;
  name: string;
  path: Path2D;
  /** 칠하기 클리핑용 (살짝 부풀린 실루엣) */
  paintClip: Path2D;
  /** 얼굴 중심 (배치 단계에서만 그림) */
  face: [number, number];
}

/** 두 점을 잇는 캡슐(팔다리). 모두 같은 방향으로 그려야 합집합이 구멍 없이 채워짐 */
function capsule(p: Path2D, x1: number, y1: number, x2: number, y2: number, r: number) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  p.moveTo(x1 + Math.cos(ang + Math.PI / 2) * r, y1 + Math.sin(ang + Math.PI / 2) * r);
  p.arc(x1, y1, r, ang + Math.PI / 2, ang - Math.PI / 2);
  p.arc(x2, y2, r, ang - Math.PI / 2, ang + Math.PI / 2);
  p.closePath();
}

function roundRect(p: Path2D, x: number, y: number, w: number, h: number, r: number) {
  p.moveTo(x + r, y);
  p.arcTo(x + w, y, x + w, y + h, r);
  p.arcTo(x + w, y + h, x, y + h, r);
  p.arcTo(x, y + h, x, y, r);
  p.arcTo(x, y, x + w, y, r);
  p.closePath();
}

function disc(p: Path2D, x: number, y: number, r: number) {
  p.moveTo(x + r, y);
  p.arc(x, y, r, 0, Math.PI * 2);
  p.closePath();
}

/** g: 바깥으로 부풀리는 양(px) */
function standPath(g = 0): Path2D {
  const p = new Path2D();
  disc(p, 120, 88, 76 + g); // 큰 머리
  roundRect(p, 50 - g, 138 - g, 140 + g * 2, 196 + g * 2, 66 + g); // 젤리 몸통
  capsule(p, 66, 192, 34, 286, 24 + g); // 팔
  capsule(p, 174, 192, 206, 286, 24 + g);
  capsule(p, 94, 320, 92, 390, 28 + g); // 다리
  capsule(p, 146, 320, 148, 390, 28 + g);
  return p;
}

/**
 * 칠하기는 실루엣보다 CLIP_GROW 만큼 크게 클리핑하고, 화면에 그릴 때 정확한
 * 실루엣으로 한 번 더 잘라냄 (안 그러면 안티앨리어싱 때문에 테두리에 흰 띠가 남음)
 */
const CLIP_GROW = 3;

// Phase 3에서 웅크리기/벽에 붙기 포즈 추가 예정
export const POSES: Record<'stand', Pose> = {
  stand: { id: 'stand', name: '서기', path: standPath(), paintClip: standPath(CLIP_GROW), face: [120, 92] },
};

/**
 * 칠하기 전 젤리 바탕: 흰색 + 오른쪽 아래 라벤더 그늘 + 머리 광택.
 * (판정에서는 칠 안 한 곳을 그냥 "흰색/최대 감점"으로 보므로 그늘은 보기용)
 */
export function renderJellyBase(pose: Pose, scale: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(BOX_W * scale, BOX_H * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fill(pose.path);
  ctx.save();
  ctx.clip(pose.path);
  const g = ctx.createLinearGradient(40, 40, 220, 400);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(226,218,250,0.5)');
  g.addColorStop(1, 'rgba(196,184,240,0.9)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, BOX_W, BOX_H);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(86, 50, 22, 12, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(70, 190, 7, 24, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return c;
}

/** 실루엣 바깥쪽 외곽선만 남긴 캔버스 (팔·몸이 겹치는 안쪽 선은 안 보이게) */
export function renderOutline(pose: Pose, scale: number, width: number, pad: number, color = OUTLINE) {
  const [c, ctx] = makeCanvas((BOX_W + pad * 2) * scale, (BOX_H + pad * 2) * scale);
  ctx.scale(scale, scale);
  ctx.translate(pad, pad);
  ctx.lineJoin = 'round';
  ctx.lineWidth = width * 2;
  ctx.strokeStyle = color;
  ctx.stroke(pose.path);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fill(pose.path);
  return c;
}

/** 화면 표시용 합성: 젤리 바탕 + 칠 레이어 → 정확한 실루엣으로 잘라냄 */
export function composeCharacter(out: HTMLCanvasElement, pose: Pose, base: HTMLCanvasElement, paint: HTMLCanvasElement, scale: number) {
  const ctx = out.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, out.width, out.height);
  ctx.drawImage(base, 0, 0);
  ctx.drawImage(paint, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fill(pose.path);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}

/** 얼굴 (배치 단계·타이틀용): 눈, 볼터치, 입. mood: 'idle' | 'lift' | 'happy' */
export function drawFace(ctx: Ctx, pose: Pose, t: number, mood: 'idle' | 'lift' | 'happy' = 'idle') {
  const [fx, fy] = pose.face;
  const blink = mood === 'idle' && t % 3.4 > 3.25 ? 0.15 : 1;
  ctx.fillStyle = OUTLINE;
  for (const dx of [-26, 26]) {
    if (mood === 'happy') {
      ctx.lineWidth = 7; ctx.strokeStyle = OUTLINE; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(fx + dx, fy + 4, 10, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(fx + dx, fy, 10, (mood === 'lift' ? 15 : 13) * blink, 0, 0, Math.PI * 2);
      ctx.fill();
      if (blink > 0.5) {
        ctx.fillStyle = C.white;
        ctx.beginPath(); ctx.arc(fx + dx + 3, fy - 5, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = OUTLINE;
      }
    }
  }
  ctx.fillStyle = 'rgba(255,122,162,0.45)';
  for (const dx of [-48, 48]) {
    ctx.beginPath(); ctx.ellipse(fx + dx, fy + 22, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineWidth = 6; ctx.strokeStyle = OUTLINE; ctx.lineCap = 'round';
  ctx.beginPath();
  if (mood === 'lift') { ctx.ellipse(fx, fy + 30, 8, 10, 0, 0, Math.PI * 2); ctx.stroke(); }
  else { ctx.arc(fx, fy + 22, 10, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke(); }
}
