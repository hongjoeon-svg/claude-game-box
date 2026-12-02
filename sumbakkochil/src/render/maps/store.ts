// ─────────────────────────────────────────────────────────────
// 맵 1: 편의점 "숨숨마트" (정면 뷰, 1080x1920 맵 좌표)
//
//  0~150    천장 + LED 조명
//  150~1180 뒷벽: 왼쪽 음료 냉장고(유리문 3칸) / 오른쪽 진열대(컵라면·과자·삼각김밥·병)
//  1180~    바닥 타일 + 가운데 행사 매대(과자 봉지, 2+1 POP)
//
// 주의: shadowBlur 는 확대(변환) 상태에 따라 결과가 달라지므로 쓰지 않음.
//  → 1:1 판정용 맵과 확대 화면용 맵이 같은 그림이 되도록 그림자도 도형으로 그림.
// detail(1~5)이 오를수록 상품이 작고 촘촘해지며 포장 무늬가 많아짐.
// ─────────────────────────────────────────────────────────────
import { box, cel, rrPath, text, type Ctx } from '../draw';
import { C, OUTLINE, SHADE, SHADE_DEEP, SHINE } from '../theme';
import { pick, range, type Rng } from '../../game/rng';

const CANDY = [C.strawberry, C.mint, C.lemon, C.sky, C.grape, C.tangerine, C.leaf, C.pink, '#ff9ec4', '#7ee0ff'];
const SOFT = [C.pinkLight, C.mintLight, C.lemonLight, C.skyLight, C.grapeLight, C.peachLight];

const WALL_TOP = 150;
const FLOOR_Y = 1180;

export function drawStore(ctx: Ctx, detail: number, rng: Rng) {
  drawWall(ctx, detail);
  drawCeiling(ctx);
  drawFloor(ctx, detail);
  // 벽 쪽 가구 아래 바닥 그림자 (AO)
  ctx.fillStyle = SHADE_DEEP;
  ctx.fillRect(14, FLOOR_Y - 6, 1052, 22);
  ctx.fillStyle = SHADE;
  ctx.fillRect(14, FLOOR_Y + 16, 1052, 24);
  drawFridge(ctx, 26, 236, 516, 950, detail, rng);
  drawShelf(ctx, 562, 236, 492, 950, detail, rng);
  drawGondola(ctx, 46, 1300, 988, 440, detail, rng);
}

// ── 벽 / 천장 / 바닥 ─────────────────────────────

function drawWall(ctx: Ctx, detail: number) {
  ctx.fillStyle = '#ffeedc';
  ctx.fillRect(0, 0, 1080, FLOOR_Y);
  // 벽지: 굵은 세로 줄 + (난이도 높으면) 가는 줄
  ctx.fillStyle = '#ffe2c6';
  const sw = 54;
  for (let x = 0; x < 1080; x += sw * 2) ctx.fillRect(x, WALL_TOP, sw, FLOOR_Y - WALL_TOP);
  if (detail >= 3) {
    ctx.fillStyle = '#ffd6b3';
    for (let x = sw / 2 - 3; x < 1080; x += sw) ctx.fillRect(x, WALL_TOP, 6, FLOOR_Y - WALL_TOP);
  }
  // 조명 빛 번짐 (방사형 그라데이션은 변환을 따라가므로 안전)
  for (const lx of [205, 540, 875]) {
    const g = ctx.createRadialGradient(lx, WALL_TOP, 10, lx, WALL_TOP, 420);
    g.addColorStop(0, 'rgba(255,252,220,0.75)');
    g.addColorStop(1, 'rgba(255,252,220,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - 420, WALL_TOP, 840, 420);
  }
}

function drawCeiling(ctx: Ctx) {
  ctx.fillStyle = '#cfc3ee';
  ctx.fillRect(0, 0, 1080, WALL_TOP);
  ctx.fillStyle = '#bfb1e6';
  for (let x = 0; x < 1080; x += 180) ctx.fillRect(x, 0, 6, WALL_TOP);
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(0, WALL_TOP - 8, 1080, 10);
  // LED 패널
  for (const lx of [205, 540, 875]) {
    box(ctx, lx - 130, 46, 260, 50, 25, '#fffdf0', OUTLINE, 6);
    ctx.fillStyle = '#fff6b8';
    rrPath(ctx, lx - 108, 62, 216, 18, 9);
    ctx.fill();
  }
}

function drawFloor(ctx: Ctx, detail: number) {
  const t = 135;
  for (let y = FLOOR_Y, row = 0; y < 1920; y += t, row++) {
    for (let x = -t / 2 * (row % 2), col = 0; x < 1080; x += t, col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#efe4ff' : '#dcf4ea';
      ctx.fillRect(x, y, t, t);
      if (detail >= 2) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(x + 12, y + 12, t * 0.35, 8);
      }
    }
  }
  ctx.strokeStyle = '#c7b9e3';
  ctx.lineWidth = 4;
  for (let y = FLOOR_Y; y < 1920; y += t) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1080, y); ctx.stroke();
  }
  for (let y = FLOOR_Y, row = 0; y < 1920; y += t, row++) {
    for (let x = -t / 2 * (row % 2); x < 1080; x += t) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + t); ctx.stroke();
    }
  }
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(0, FLOOR_Y - 5, 1080, 9);
}

// ── 음료 냉장고 ─────────────────────────────

function drawFridge(ctx: Ctx, x: number, y: number, w: number, h: number, detail: number, rng: Rng) {
  cel(ctx, x, y, w, h, 22, '#e3ecf7', { shine: false, shade: 0.06 });
  // 상단 간판 (빛나는 하늘색)
  const sg = ctx.createLinearGradient(0, y + 18, 0, y + 92);
  sg.addColorStop(0, '#9fdcff');
  sg.addColorStop(1, C.sky);
  box(ctx, x + 22, y + 18, w - 44, 74, 18, '#000', OUTLINE, 6);
  rrPath(ctx, x + 22, y + 18, w - 44, 74, 18);
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = OUTLINE; ctx.stroke();
  text(ctx, '시원한 음료', x + w / 2, y + 57, { size: 40, weight: 900, color: C.white, stroke: OUTLINE, strokeW: 9 });

  const doors = 3;
  const gap = 12;
  const dw = (w - 44 - gap * (doors - 1)) / doors;
  const dy = y + 112;
  const dh = h - 134;
  for (let d = 0; d < doors; d++) {
    const dx = x + 22 + d * (dw + gap);
    rrPath(ctx, dx, dy, dw, dh, 12);
    const ig = ctx.createLinearGradient(0, dy, 0, dy + dh);
    ig.addColorStop(0, '#e9f9ff');
    ig.addColorStop(1, '#b4e2f7');
    ctx.fillStyle = ig;
    ctx.fill();
    ctx.save();
    rrPath(ctx, dx, dy, dw, dh, 12);
    ctx.clip();
    // 안쪽 LED 줄
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(dx, dy + 6, dw, 8);
    const shelves = detail >= 4 ? 5 : 4;
    const sh = dh / shelves;
    for (let s = 0; s < shelves; s++) {
      const floorY = dy + (s + 1) * sh - 16;
      drinkRow(ctx, dx + 8, dx + dw - 8, floorY, sh * 0.82, detail, rng);
      // 선반 철망
      ctx.fillStyle = '#93abc6';
      ctx.fillRect(dx, floorY, dw, 12);
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(dx, floorY + 12, dw, 4);
      // 가격표
      for (let px = dx + 10; px < dx + dw - 40; px += 70) {
        ctx.fillStyle = C.white;
        ctx.fillRect(px, floorY + 1, 36, 10);
        ctx.fillStyle = C.coral;
        ctx.fillRect(px + 4, floorY + 4, 16, 4);
      }
    }
    // 유리 반사광 (사선 띠 두 줄)
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    for (let k = 0; k < 2; k++) {
      const ox = dx + 30 + k * 54;
      const bw = 30 - k * 14;
      ctx.beginPath();
      ctx.moveTo(ox, dy);
      ctx.lineTo(ox + bw, dy);
      ctx.lineTo(ox + bw - 150, dy + dh);
      ctx.lineTo(ox - 150, dy + dh);
      ctx.fill();
    }
    ctx.restore();
    rrPath(ctx, dx, dy, dw, dh, 12);
    ctx.lineWidth = 7; ctx.strokeStyle = OUTLINE; ctx.stroke();
    // 손잡이
    cel(ctx, dx + dw - 24, dy + dh * 0.36, 14, dh * 0.28, 7, '#f4f7fb', { lw: 5, shine: false });
  }
}

/** 음료 한 줄: 페트병 / 캔 / 바나나우유 같은 단지 모양을 섞어서 */
function drinkRow(ctx: Ctx, x0: number, x1: number, floorY: number, maxH: number, detail: number, rng: Rng) {
  let bx = x0;
  const k = detail >= 3 ? 0.82 : 1;
  while (bx < x1 - 16) {
    const kind = rng();
    const col = pick(rng, CANDY);
    if (kind < 0.5) {
      // 페트병
      const bw = range(rng, 26, 34) * k;
      const bh = range(rng, maxH * 0.62, maxH * 0.86);
      if (bx + bw > x1) break;
      cel(ctx, bx, floorY - bh + 18, bw, bh - 18, 9, col, { lw: 4 });
      cel(ctx, bx + bw * 0.26, floorY - bh + 4, bw * 0.48, 18, 4, col, { lw: 4, shine: false });
      box(ctx, bx + bw * 0.22, floorY - bh - 8, bw * 0.56, 14, 4, C.white, OUTLINE, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(bx + 3, floorY - bh * 0.56, bw - 6, bh * 0.2);
      if (detail >= 2) {
        ctx.fillStyle = pick(rng, CANDY);
        ctx.fillRect(bx + 3, floorY - bh * 0.5, bw - 6, bh * 0.07);
      }
      bx += bw + range(rng, 3, 8);
    } else if (kind < 0.8) {
      // 캔 (짧고 통통)
      const bw = range(rng, 30, 36) * k;
      const bh = range(rng, maxH * 0.42, maxH * 0.5);
      if (bx + bw > x1) break;
      cel(ctx, bx, floorY - bh, bw, bh, 6, col, { lw: 4 });
      ctx.fillStyle = '#d9e2ec';
      ctx.fillRect(bx + 2, floorY - bh + 2, bw - 4, 6);
      ctx.fillStyle = C.white;
      ctx.beginPath();
      ctx.arc(bx + bw / 2, floorY - bh * 0.48, bw * 0.24, 0, Math.PI * 2);
      ctx.fill();
      bx += bw + range(rng, 3, 7);
    } else {
      // 단지 우유 (배불뚝이)
      const bw = range(rng, 36, 42) * k;
      const bh = range(rng, maxH * 0.45, maxH * 0.55);
      if (bx + bw > x1) break;
      const jar = SOFT[Math.floor(rng() * SOFT.length)];
      ctx.beginPath();
      ctx.moveTo(bx + bw * 0.3, floorY - bh);
      ctx.lineTo(bx + bw * 0.7, floorY - bh);
      ctx.bezierCurveTo(bx + bw * 1.15, floorY - bh * 0.7, bx + bw * 1.05, floorY, bx + bw * 0.5, floorY);
      ctx.bezierCurveTo(bx - bw * 0.05, floorY, bx - bw * 0.15, floorY - bh * 0.7, bx + bw * 0.3, floorY - bh);
      ctx.closePath();
      ctx.fillStyle = jar;
      ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = OUTLINE; ctx.stroke();
      box(ctx, bx + bw * 0.24, floorY - bh - 10, bw * 0.52, 12, 4, col, OUTLINE, 4);
      bx += bw + range(rng, 4, 8);
    }
  }
}

// ── 오른쪽 진열대 ─────────────────────────────

function drawShelf(ctx: Ctx, x: number, y: number, w: number, h: number, detail: number, rng: Rng) {
  cel(ctx, x, y, w, h, 18, '#f6d2ad', { shine: false, shade: 0.05 });
  // 간판
  box(ctx, x + 20, y + 18, w - 40, 74, 18, C.lemon, OUTLINE, 6);
  text(ctx, '라면 · 간식 · 김밥', x + w / 2, y + 57, { size: 36, weight: 900, color: C.ink });

  const rows = 4;
  const top = y + 110;
  const rh = (h - 128) / rows;
  const kinds: ((x0: number, x1: number, floorY: number, mh: number) => void)[] = [
    (a, b, f, m) => ramenRow(ctx, a, b, f, m, detail, rng),
    (a, b, f, m) => boxRow(ctx, a, b, f, m, detail, rng),
    (a, b, f, m) => kimbapRow(ctx, a, b, f, m, detail, rng),
    (a, b, f, m) => boxRow(ctx, a, b, f, m, detail, rng),
  ];
  for (let r = 0; r < rows; r++) {
    const ry = top + r * rh;
    const floorY = ry + rh - 30;
    ctx.fillStyle = r % 2 === 0 ? '#fde3c6' : '#fbd8b6';
    ctx.fillRect(x + 14, ry, w - 28, rh - 30);
    ctx.fillStyle = SHADE;
    ctx.fillRect(x + 14, ry, w - 28, 14);
    kinds[r](x + 22, x + w - 22, floorY, rh - 44);
    // 노란 가격 레일
    ctx.fillStyle = C.lemon;
    ctx.fillRect(x + 6, floorY, w - 12, 28);
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(x + 6, floorY, w - 12, 5);
    ctx.fillRect(x + 6, floorY + 25, w - 12, 5);
    for (let tx = x + 26; tx < x + w - 70; tx += 104) {
      ctx.fillStyle = C.white;
      ctx.fillRect(tx, floorY + 7, 58, 16);
      ctx.fillStyle = C.coral;
      ctx.fillRect(tx + 6, floorY + 12, 28, 6);
    }
  }
}

/** 컵라면: 아래가 좁은 사다리꼴 컵 + 뚜껑 + 띠 */
function ramenRow(ctx: Ctx, x0: number, x1: number, floorY: number, mh: number, detail: number, rng: Rng) {
  let bx = x0;
  const k = detail >= 3 ? 0.8 : 1;
  while (bx < x1 - 50) {
    const bw = range(rng, 70, 84) * k;
    const bh = range(rng, mh * 0.62, mh * 0.8);
    if (bx + bw > x1) break;
    const col = pick(rng, [C.coral, C.tangerine, C.lemon, C.strawberry, C.leaf]);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bx, floorY - bh);
    ctx.lineTo(bx + bw, floorY - bh);
    ctx.lineTo(bx + bw * 0.86, floorY);
    ctx.lineTo(bx + bw * 0.14, floorY);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = SHADE;
    ctx.fillRect(bx + bw * 0.72, floorY - bh, bw, bh);
    ctx.fillStyle = C.white;
    ctx.fillRect(bx, floorY - bh * 0.6, bw, bh * 0.26);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx + bw / 2, floorY - bh * 0.47, bh * 0.1, 0, Math.PI * 2);
    ctx.fill();
    if (detail >= 2) {
      ctx.fillStyle = 'rgba(42,35,64,0.25)';
      for (let i = 0; i < 3; i++) ctx.fillRect(bx + bw * (0.25 + i * 0.2), floorY - bh * 0.2, 5, bh * 0.12);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(bx, floorY - bh);
    ctx.lineTo(bx + bw, floorY - bh);
    ctx.lineTo(bx + bw * 0.86, floorY);
    ctx.lineTo(bx + bw * 0.14, floorY);
    ctx.closePath();
    ctx.lineWidth = 5; ctx.strokeStyle = OUTLINE; ctx.lineJoin = 'round'; ctx.stroke();
    // 뚜껑
    box(ctx, bx - 5, floorY - bh - 12, bw + 10, 16, 6, '#f5f1e8', OUTLINE, 5);
    bx += bw + range(rng, 8, 14);
  }
}

/** 과자 상자: 다양한 포장 무늬 */
function boxRow(ctx: Ctx, x0: number, x1: number, floorY: number, mh: number, detail: number, rng: Rng) {
  let bx = x0;
  const k = detail >= 3 ? 0.75 : 1;
  while (bx < x1 - 30) {
    const bw = Math.min(range(rng, 58, 104) * k, x1 - bx);
    if (bw < 30) break;
    const bh = range(rng, mh * 0.55, mh * 0.92);
    const col = pick(rng, CANDY);
    cel(ctx, bx, floorY - bh, bw, bh, 8, col, { lw: 5, shine: false });
    packPattern(ctx, bx, floorY - bh, bw, bh, detail, rng);
    bx += bw + range(rng, 5, 12);
  }
}

function packPattern(ctx: Ctx, x: number, y: number, w: number, h: number, detail: number, rng: Rng) {
  ctx.save();
  rrPath(ctx, x + 3, y + 3, w - 6, h - 6, 6);
  ctx.clip();
  const kinds = detail >= 2 ? 5 : 3;
  const kind = Math.floor(rng() * kinds);
  const accent = pick(rng, CANDY);
  if (kind === 0) {
    ctx.fillStyle = C.white;
    ctx.fillRect(x, y + h * 0.34, w, h * 0.28);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h * 0.48, Math.min(w, h) * 0.13, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 1) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h * 0.22);
    ctx.quadraticCurveTo(x + w / 2, y + h * 0.42, x, y + h * 0.22);
    ctx.fill();
  } else if (kind === 2) {
    // 별 스티커
    ctx.fillStyle = C.lemon;
    ctx.beginPath();
    const cx = x + w * 0.5, cy = y + h * 0.42, r = Math.min(w, h) * 0.22;
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? r : r * 0.5;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.fill();
  } else if (kind === 3) {
    ctx.fillStyle = accent;
    const st = detail >= 4 ? 9 : 14;
    for (let yy = y; yy < y + h; yy += st * 2) ctx.fillRect(x, yy, w, st);
  } else {
    ctx.fillStyle = accent;
    const st = detail >= 4 ? 15 : 22;
    for (let yy = y + 8, row = 0; yy < y + h; yy += st, row++)
      for (let xx = x + 8 + (row % 2) * (st / 2); xx < x + w; xx += st) {
        ctx.beginPath();
        ctx.arc(xx, yy, st * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
  }
  // 셰이딩 다시 (무늬 위에도)
  ctx.fillStyle = SHADE;
  ctx.fillRect(x + w * 0.75, y, w, h);
  ctx.fillStyle = SHINE;
  ctx.fillRect(x + w * 0.12, y + 8, Math.max(4, w * 0.07), h * 0.5);
  ctx.restore();
}

/** 삼각김밥 진열 (한국 편의점 필수템) */
function kimbapRow(ctx: Ctx, x0: number, x1: number, floorY: number, mh: number, detail: number, rng: Rng) {
  let bx = x0;
  const s = Math.min(mh * 0.85, 92) * (detail >= 3 ? 0.85 : 1);
  while (bx + s <= x1) {
    const band = pick(rng, [C.coral, C.leaf, C.tangerine, C.sky, C.grape]);
    const top = floorY - s * 0.88;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bx + s / 2, top);
    ctx.quadraticCurveTo(bx + s * 1.02, floorY, bx + s * 0.9, floorY);
    ctx.lineTo(bx + s * 0.1, floorY);
    ctx.quadraticCurveTo(bx - s * 0.02, floorY, bx + s / 2, top);
    ctx.closePath();
    ctx.fillStyle = '#fbfaf6';
    ctx.fill();
    ctx.clip();
    // 김 (아래쪽 어두운 초록)
    ctx.fillStyle = '#3f5a4a';
    ctx.fillRect(bx, floorY - s * 0.3, s, s * 0.3);
    // 색 띠 + 빨간 뜯는 줄
    ctx.fillStyle = band;
    ctx.fillRect(bx, top + s * 0.3, s, s * 0.2);
    ctx.fillStyle = C.coral;
    ctx.fillRect(bx + s * 0.47, top, s * 0.06, s);
    ctx.fillStyle = SHADE;
    ctx.fillRect(bx + s * 0.68, top, s, s);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(bx + s / 2, top);
    ctx.quadraticCurveTo(bx + s * 1.02, floorY, bx + s * 0.9, floorY);
    ctx.lineTo(bx + s * 0.1, floorY);
    ctx.quadraticCurveTo(bx - s * 0.02, floorY, bx + s / 2, top);
    ctx.closePath();
    ctx.lineWidth = 5; ctx.strokeStyle = OUTLINE; ctx.lineJoin = 'round'; ctx.stroke();
    bx += s + range(rng, 2, 8);
  }
}

// ── 가운데 행사 매대 ─────────────────────────────

function drawGondola(ctx: Ctx, x: number, y: number, w: number, h: number, detail: number, rng: Rng) {
  // 바닥 그림자
  ctx.fillStyle = SHADE_DEEP;
  rrPath(ctx, x - 10, y + h - 20, w + 20, 50, 25);
  ctx.fill();
  cel(ctx, x, y, w, h, 22, '#ffc6d6', { shine: false, shade: 0.08 });

  const rows = 2;
  const rh = (h - 70) / rows;
  for (let r = 0; r < rows; r++) {
    const ry = y + 26 + r * rh;
    const floorY = ry + rh - 26;
    ctx.fillStyle = '#ffdbe5';
    ctx.fillRect(x + 14, ry, w - 28, rh - 26);
    ctx.fillStyle = SHADE;
    ctx.fillRect(x + 14, ry, w - 28, 12);
    let bx = x + 26;
    while (bx < x + w - 70) {
      const bw = range(rng, 74, 112) * (detail >= 3 ? 0.8 : 1);
      if (bx + bw > x + w - 24) break;
      const bh = range(rng, rh * 0.58, rh * 0.86);
      snackBag(ctx, bx, floorY - bh, bw, bh, pick(rng, CANDY), pick(rng, CANDY), detail, rng);
      bx += bw + range(rng, 6, 14);
    }
    // 빨강/흰 줄무늬 가격 띠
    ctx.fillStyle = C.white;
    ctx.fillRect(x + 8, floorY, w - 16, 26);
    ctx.fillStyle = C.coral;
    for (let sx = x + 8; sx < x + w - 16; sx += 52) ctx.fillRect(sx, floorY, 26, 26);
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(x + 8, floorY, w - 16, 5);
    ctx.fillRect(x + 8, floorY + 22, w - 16, 5);
  }
  cel(ctx, x + 12, y + h - 44, w - 24, 32, 10, '#f0a8bd', { lw: 5, shine: false });

  // POP: 막대 위 동그란 "2+1" 배지 + 행사 간판
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(x + w - 160, y - 120, 10, 130);
  box(ctx, x + w / 2 - 200, y - 86, 400, 92, 24, C.coral, OUTLINE, 7);
  text(ctx, '오늘만 행사!', x + w / 2, y - 38, { size: 50, weight: 900, color: C.white, stroke: OUTLINE, strokeW: 9 });
  ctx.save();
  ctx.translate(x + w - 155, y - 150);
  ctx.rotate(0.15);
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rr = i % 2 === 0 ? 74 : 62;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = C.lemon;
  ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = OUTLINE; ctx.lineJoin = 'round'; ctx.stroke();
  text(ctx, '2+1', 0, 4, { size: 48, weight: 900, color: C.coral, stroke: OUTLINE, strokeW: 8 });
  ctx.restore();
}

/** 과자 봉지: 위아래 톱니 + 볼록한 옆선 */
function snackBag(
  ctx: Ctx, x: number, y: number, w: number, h: number,
  col: string, accent: string, detail: number, rng: Rng,
) {
  const teeth = 7;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(x, y + 8);
    for (let i = 0; i <= teeth; i++) ctx.lineTo(x + (w * i) / teeth, y + (i % 2 === 0 ? 8 : 0));
    ctx.quadraticCurveTo(x + w + 8, y + h / 2, x + w, y + h - 8);
    for (let i = teeth; i >= 0; i--) ctx.lineTo(x + (w * i) / teeth, y + h - (i % 2 === 0 ? 8 : 0));
    ctx.quadraticCurveTo(x - 8, y + h / 2, x, y + 8);
    ctx.closePath();
  };
  ctx.save();
  path();
  ctx.fillStyle = col;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = C.white;
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h * 0.46, w * 0.33, h * 0.19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h * 0.46, w * 0.17, h * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  if (detail >= 2 && rng() < 0.6) {
    ctx.fillStyle = accent;
    ctx.fillRect(x, y + h * 0.74, w, h * 0.09);
  }
  ctx.fillStyle = SHADE;
  ctx.fillRect(x + w * 0.74, y, w, h);
  ctx.fillStyle = SHINE;
  ctx.beginPath();
  ctx.ellipse(x + w * 0.2, y + h * 0.3, w * 0.05, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  path();
  ctx.lineWidth = 5; ctx.strokeStyle = OUTLINE; ctx.lineJoin = 'round'; ctx.stroke();
}
