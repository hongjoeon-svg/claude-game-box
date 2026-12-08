// 에셋 관리: 스티커 스프라이트(그림 + 흰 다이컷 테두리 + 뒷면 + 그림자 + 터치 마스크)를
// 한 번만 만들어서 캐시한다. 매 프레임 shadowBlur 를 쓰면 아이폰에서 느려지므로 미리 구워둔다.
// 진짜 이미지로 바꾸려면 manifest.ts 에 경로만 추가하면 된다.
import { STICKER_IMAGES } from './manifest';
import { STICKER_ART } from './stickerArt';

/** 스프라이트 한 변 픽셀 수 */
const SPR = 256;
/** 그림이 차지하는 비율 (나머지는 테두리·여백) */
const ART_FRAC = 0.76;
const BORDER = SPR * 0.05;
/** 터치 판정용 마스크 해상도 */
const M = 48;
/** 그림자 캔버스는 스프라이트보다 넓게(블러가 잘리지 않게) */
export const SHADOW_PAD = 1.3;

export interface StickerSprite {
  art: HTMLCanvasElement;
  /** 떼어낼 때 보이는 스티커 뒷면 */
  back: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
  /** M×M 알파 마스크 (1=스티커 영역) */
  mask: Uint8Array;
}

const images = new Map<string, HTMLImageElement>();
const cache = new Map<string, StickerSprite>();

function canvas(w: number, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** 교체용 이미지 미리 로딩 (없으면 즉시 끝남) */
export async function preloadAssets() {
  const jobs = Object.entries(STICKER_IMAGES).map(
    ([id, url]) =>
      new Promise<void>((res) => {
        const img = new Image();
        img.onload = () => { images.set(id, img); res(); };
        img.onerror = () => { console.warn('[assets] 이미지 로딩 실패, 코드 그림 사용:', id); res(); };
        img.src = url;
      }),
  );
  await Promise.all(jobs);
}

/** 실루엣을 원형으로 여러 번 찍어 바깥으로 r 만큼 부풀린다 (다이컷 테두리) */
function dilate(src: HTMLCanvasElement, r: number, color: string) {
  const out = canvas(SPR);
  const g = out.getContext('2d')!;
  const n = 20;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.drawImage(src, Math.cos(a) * r, Math.sin(a) * r);
  }
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, SPR, SPR);
  return out;
}

function build(id: string): StickerSprite {
  // 1) 그림
  const art = canvas(SPR);
  const a = art.getContext('2d')!;
  a.translate(SPR / 2, SPR / 2);
  const k = (SPR * ART_FRAC) / 100;
  a.scale(k, k);
  a.lineJoin = 'round';
  a.lineCap = 'round';
  const img = images.get(id);
  if (img) {
    const s = 100 / Math.max(img.width, img.height);
    a.drawImage(img, (-img.width * s) / 2, (-img.height * s) / 2, img.width * s, img.height * s);
  } else {
    (STICKER_ART[id] ?? STICKER_ART.heart)(a);
  }

  // 2) 실루엣 → 흰 테두리 + 연한 외곽선
  const edge = dilate(art, BORDER + 2.2, '#e7dbe8');
  const blob = dilate(art, BORDER, '#ffffff');

  const final = canvas(SPR);
  const f = final.getContext('2d')!;
  f.drawImage(edge, 0, 0);
  f.drawImage(blob, 0, 0);
  f.drawImage(art, 0, 0);

  // 3) 뒷면 (실리콘 이형지 느낌의 연한 회보라 그라데이션)
  const back = canvas(SPR);
  const b = back.getContext('2d')!;
  b.drawImage(edge, 0, 0);
  b.globalCompositeOperation = 'source-in';
  const grad = b.createLinearGradient(0, 0, SPR, SPR);
  grad.addColorStop(0, '#fbf8fc');
  grad.addColorStop(1, '#e4dbe8');
  b.fillStyle = grad;
  b.fillRect(0, 0, SPR, SPR);

  // 4) 그림자 (오프셋 트릭으로 그림자만 그린다: 모든 브라우저에서 동작)
  const SH = Math.round((SPR / 2) * SHADOW_PAD);
  const shadow = canvas(SH);
  const s = shadow.getContext('2d')!;
  s.shadowColor = 'rgba(90,40,80,0.55)';
  s.shadowBlur = 7;
  s.shadowOffsetX = 2000;
  const sw = SPR / 2;
  s.drawImage(edge, (SH - sw) / 2 - 2000, (SH - sw) / 2, sw, sw);

  // 5) 터치 마스크
  const mc = canvas(M);
  const mg = mc.getContext('2d', { willReadFrequently: true })!;
  mg.drawImage(edge, 0, 0, M, M);
  const data = mg.getImageData(0, 0, M, M).data;
  const mask = new Uint8Array(M * M);
  for (let i = 0; i < M * M; i++) mask[i] = data[i * 4 + 3] > 60 ? 1 : 0;

  return { art: final, back, shadow, mask };
}

export function sprite(id: string): StickerSprite {
  let s = cache.get(id);
  if (!s) {
    s = build(id);
    cache.set(id, s);
  }
  return s;
}

/** 자주 쓰는 스티커를 미리 구워 첫 터치 때 끊김이 없게 */
export function warmSprites(ids: string[]) {
  ids.forEach((id) => sprite(id));
}

const warmQueue: string[] = [];
/** 나머지 스티커는 한 프레임에 하나씩 천천히 굽는다 (상점을 처음 열 때 멈칫하지 않게) */
export function queueWarm(ids: string[]) {
  for (const id of ids) if (!cache.has(id) && !warmQueue.includes(id)) warmQueue.push(id);
}
/** 게임 루프에서 매 프레임 호출 */
export function tickWarm() {
  const id = warmQueue.shift();
  if (id && !cache.has(id)) sprite(id);
}

/**
 * 스티커 로컬 좌표(u,v ∈ [-0.5,0.5], 스프라이트 크기 기준)가 스티커 영역인지
 */
export function maskHit(id: string, u: number, v: number) {
  const mx = Math.floor((u + 0.5) * M), my = Math.floor((v + 0.5) * M);
  if (mx < 0 || my < 0 || mx >= M || my >= M) return false;
  return sprite(id).mask[my * M + mx] === 1;
}

/** 중심에서 (dx,dy) 방향으로 스티커 가장자리까지의 거리 (스프라이트 크기 비율) */
export function edgeRadius(id: string, dx: number, dy: number) {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  let last = 0.1;
  for (let r = 0; r <= 0.5; r += 0.01) {
    if (maskHit(id, ux * r, uy * r)) last = r;
  }
  return last;
}

/** 스프라이트 그리기 (중심 x,y / 한 변 size / 회전 rot) */
export function drawSprite(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, size: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

/** 그림자 그리기 (lift = 들려 있는 높이 0~1) */
export function drawShadow(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, rot: number, lift: number) {
  const sp = sprite(id);
  const sz = size * SHADOW_PAD * (1 + lift * 0.06);
  ctx.save();
  ctx.globalAlpha = 0.5 - lift * 0.18;
  ctx.translate(x + 1 + lift * 7, y + 2 + lift * 12);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(sp.shadow, -sz / 2, -sz / 2, sz, sz);
  ctx.restore();
}
