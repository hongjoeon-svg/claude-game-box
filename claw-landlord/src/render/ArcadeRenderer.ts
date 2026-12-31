// =====================================================================
//  "내 뽑기방" 화면 — 기계 12자리 (3열 × 4줄)
//  기계를 살수록 빈 자리가 채워지고, 알바가 있는 기계는 알아서 뽑습니다.
// =====================================================================
import { CONFIG } from '../config';
import { pickDollDef, DollDef } from '../data/dolls';
import type { Arcade, AutoMachine } from '../game/Arcade';
import type { Effects } from '../fx/Effects';
import { drawDoll, roundRect, circle, shade } from './drawDoll';

export const FLOOR_W = 360;
export const FLOOR_H = 540;
const HEAD_H = 60; // 위쪽 간판 높이
const COLS = 3;
const CELL_W = FLOOR_W / COLS; // 120
const CELL_H = (FLOOR_H - HEAD_H) / 4; // 120
const CAB_W = 100;
const CAB_H = 110;

/** 기계별 몸체 색 (1호기 ~ 12호기) */
const PALETTE = [
  '#ff6fa3', '#4fc3f7', '#ffb74d', '#81c784', '#ba68c8', '#ff8a65',
  '#4db6ac', '#f06292', '#9575cd', '#aed581', '#ffd54f', '#e57373',
];

/** 슬롯 정보 — 그리기와 터치 판정이 같은 좌표를 씀 */
export function slotRect(i: number): { x: number; y: number; w: number; h: number } {
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  return {
    x: col * CELL_W + (CELL_W - CAB_W) / 2,
    y: HEAD_H + row * CELL_H + (CELL_H - CAB_H) / 2,
    w: CAB_W,
    h: CAB_H,
  };
}

/** 화면 좌표(뽑기방 내부 좌표) → 슬롯 번호 (없으면 -1) */
export function hitSlot(x: number, y: number): number {
  if (y < HEAD_H || y > FLOOR_H || x < 0 || x > FLOOR_W) return -1;
  const col = Math.floor(x / CELL_W);
  const row = Math.floor((y - HEAD_H) / CELL_H);
  const i = row * COLS + col;
  return i < CONFIG.arcade.maxMachines ? i : -1;
}

/** 슬롯 i 의 코인 문구 띄울 위치 */
export function slotCenter(i: number): { x: number; y: number } {
  const r = slotRect(i);
  return { x: r.x + r.w / 2, y: r.y + 40 };
}

export interface FloorView {
  machines: number; // 가진 기계 수
  alba: number[];
  nextCost: number | null;
  coins: number;
  perSec: number;
  selected: number; // 선택된 슬롯 (-1 없음)
  playerClawX: number; // 1호기 집게 위치 (0~1)
}

export class ArcadeRenderer {
  private time = 0;
  /** 기계마다 바닥에 깔린 인형 (장식) */
  private piles: DollDef[][] = [];

  constructor() {
    for (let i = 0; i < CONFIG.arcade.maxMachines; i++) {
      this.piles.push(Array.from({ length: 5 }, () => pickDollDef()));
    }
  }

  draw(ctx: CanvasRenderingContext2D, arcade: Arcade, v: FloorView, fx: Effects, dt: number): void {
    this.time += dt;
    this.drawRoom(ctx, v);
    for (let i = 0; i < CONFIG.arcade.maxMachines; i++) {
      const k = i + 1;
      const r = slotRect(i);
      if (k === 1) this.drawCabinet(ctx, r, 0, null, v);
      else if (k <= v.machines) this.drawCabinet(ctx, r, i, arcade.machines[i], v);
      else if (k === v.machines + 1) this.drawForSale(ctx, r, v);
      else this.drawEmpty(ctx, r);
      if (v.selected === i) {
        ctx.strokeStyle = '#ffe14d';
        ctx.lineWidth = 4;
        roundRect(ctx, r.x - 4, r.y - 4, r.w + 8, r.h + 8, 14);
        ctx.stroke();
      }
    }
    fx.draw(ctx, FLOOR_W);
  }

  // ---- 방 (벽·바닥·간판) ----
  private drawRoom(ctx: CanvasRenderingContext2D, v: FloorView): void {
    // 바닥 타일
    const tile = 30;
    for (let y = HEAD_H - 10; y < FLOOR_H; y += tile) {
      for (let x = 0; x < FLOOR_W; x += tile) {
        ctx.fillStyle = ((x + y) / tile) % 2 === 0 ? '#3a2456' : '#33204c';
        ctx.fillRect(x, y, tile, tile);
      }
    }
    // 벽
    const g = ctx.createLinearGradient(0, 0, 0, HEAD_H);
    g.addColorStop(0, '#1e1030');
    g.addColorStop(1, '#2d1a45');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FLOOR_W, HEAD_H - 6);
    // 꼬마전구 줄
    for (let i = 0; i < 18; i++) {
      const x = 10 + i * 20;
      const on = Math.floor(this.time * 3 + i) % 3 !== 0;
      ctx.fillStyle = on ? ['#ff6fa3', '#ffe14d', '#7ee0ff'][i % 3] : '#4a3560';
      circle(ctx, x, 6 + Math.sin(i * 1.3) * 2, 3);
      ctx.fill();
    }
    // 네온 간판
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 20px "Pretendard", "Apple SD Gothic Neo", sans-serif';
    ctx.shadowColor = '#ff6fa3';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffd1e3';
    ctx.fillText('★ 내 뽑기방 ★', FLOOR_W / 2, 26);
    ctx.shadowBlur = 0;
    ctx.font = '800 12px "Pretendard", "Apple SD Gothic Neo", sans-serif';
    ctx.fillStyle = '#ffe14d';
    const rate = v.perSec > 0 ? `  ·  초당 +${fmtRate(v.perSec)}` : '';
    ctx.fillText(`기계 ${v.machines}/${CONFIG.arcade.maxMachines}대${rate}`, FLOOR_W / 2, 46);
  }

  // ---- 기계 한 대 ----
  private drawCabinet(
    ctx: CanvasRenderingContext2D,
    r: { x: number; y: number; w: number; h: number },
    i: number,
    m: AutoMachine | null,
    v: FloorView,
  ): void {
    const k = i + 1;
    const isBoss = k === 1;
    const level = isBoss ? 1 : v.alba[i] ?? 0;
    const color = PALETTE[i % PALETTE.length];
    const { x, y, w, h } = r;

    // 그림자 + 몸체
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    roundRect(ctx, x + 3, y + 6, w, h, 10);
    ctx.fill();
    ctx.fillStyle = color;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = shade(color, -0.35);
    ctx.lineWidth = 2;
    ctx.stroke();

    // 위 간판
    ctx.fillStyle = '#2a1640';
    roundRect(ctx, x + 6, y + 5, w - 12, 16, 5);
    ctx.fill();
    ctx.font = '900 11px "Pretendard", "Apple SD Gothic Neo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = m && m.winFlash > 0 ? '#ffffff' : '#ffe14d';
    ctx.fillText(isBoss ? '👑 1호기' : `${k}호기`, x + w / 2, y + 13.5);

    // 유리창
    const gx = x + 8;
    const gy = y + 25;
    const gw = w - 16;
    const gh = 58;
    ctx.fillStyle = '#1b2a4a';
    ctx.fillRect(gx, gy, gw, gh);
    // 배출구 (왼쪽 아래)
    ctx.fillStyle = '#0f1830';
    ctx.fillRect(gx, gy + gh - 20, 18, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(gx + 18, gy + gh - 24, 2, 24);
    // 바닥 인형들
    const pile = this.piles[i];
    for (let j = 0; j < pile.length; j++) {
      const px = gx + 30 + j * 10.5;
      const py = gy + gh - 7 - (j % 2) * 5;
      this.mini(ctx, pile[j], px, py, 0.24);
    }

    // 집게
    const railY = gy + 4;
    const clawX = isBoss ? v.playerClawX : m ? m.clawX : 0;
    const clawY = m ? m.clawY : 0;
    const cx = gx + 9 + clawX * (gw - 18);
    const cy = railY + 6 + clawY * (gh - 26);
    ctx.fillStyle = '#9aa6c8';
    ctx.fillRect(gx, railY - 2, gw, 3);
    ctx.strokeStyle = '#c9d2ea';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, railY);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.fillStyle = '#dfe6f5';
    ctx.fillRect(cx - 4, cy - 2, 8, 4);
    const open = m && m.closed ? 1.5 : 4;
    ctx.strokeStyle = '#dfe6f5';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy + 2);
    ctx.lineTo(cx - open, cy + 8);
    ctx.moveTo(cx + 2, cy + 2);
    ctx.lineTo(cx + open, cy + 8);
    ctx.stroke();
    if (m && m.holding) this.mini(ctx, m.doll, cx, cy + 10, 0.24, m.grade !== 'common');
    if (m && m.fallY >= 0) {
      const fy = cy + 10 + m.fallY * (gy + gh - 8 - (cy + 10));
      this.mini(ctx, m.doll, m.toX * (gw - 18) + gx + 9, fy, 0.24);
    }

    // 유리 반사
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(gx + gw - 26, gy);
    ctx.lineTo(gx + gw - 12, gy);
    ctx.lineTo(gx + gw - 34, gy + gh);
    ctx.lineTo(gx + gw - 48, gy + gh);
    ctx.fill();

    // 알바 없는 기계는 어둡게
    if (!isBoss && level <= 0) {
      ctx.fillStyle = 'rgba(10,5,20,0.5)';
      ctx.fillRect(gx, gy, gw, gh);
    }
    if (m && m.winFlash > 0) {
      ctx.fillStyle = `rgba(255,240,150,${m.winFlash * 0.6})`;
      ctx.fillRect(gx, gy, gw, gh);
    }

    // 아래 명패
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, x + 6, y + h - 22, w - 12, 16, 5);
    ctx.fill();
    ctx.font = '800 10px "Pretendard", "Apple SD Gothic Neo", sans-serif';
    if (isBoss) {
      ctx.fillStyle = '#ffffff';
      ctx.fillText('사장님 전용', x + w / 2, y + h - 14);
    } else if (level > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`🧑‍🔧 ${albaName(k)} Lv.${level}`, x + w / 2, y + h - 14);
    } else {
      const blink = Math.floor(this.time * 2) % 2 === 0;
      ctx.fillStyle = blink ? '#ffe14d' : '#ff8fb1';
      ctx.fillText('알바 구함!', x + w / 2, y + h - 14);
    }
  }

  // ---- 다음에 살 수 있는 자리 ----
  private drawForSale(ctx: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, v: FloorView): void {
    const can = v.nextCost !== null && v.coins >= v.nextCost;
    const pulse = can ? 0.5 + 0.5 * Math.sin(this.time * 5) : 0;
    ctx.fillStyle = can ? `rgba(255,225,77,${0.1 + pulse * 0.12})` : 'rgba(255,255,255,0.05)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 10);
    ctx.fill();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = can ? '#ffe14d' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = can ? '#ffe14d' : 'rgba(255,255,255,0.7)';
    ctx.font = '900 30px "Pretendard", "Apple SD Gothic Neo", sans-serif';
    ctx.fillText('+', r.x + r.w / 2, r.y + 36);
    ctx.font = '800 12px "Pretendard", "Apple SD Gothic Neo", sans-serif';
    ctx.fillText('기계 들이기', r.x + r.w / 2, r.y + 64);
    if (v.nextCost !== null) {
      ctx.font = '900 12px "Pretendard", "Apple SD Gothic Neo", sans-serif';
      ctx.fillText(`💰 ${v.nextCost.toLocaleString('ko-KR')}`, r.x + r.w / 2, r.y + 84);
    }
  }

  // ---- 아직 못 사는 빈 자리 ----
  private drawEmpty(ctx: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }): void {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 10);
    ctx.fill();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 11px "Pretendard", "Apple SD Gothic Neo", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillText('빈 자리', r.x + r.w / 2, r.y + r.h / 2);
  }

  private mini(ctx: CanvasRenderingContext2D, def: DollDef, x: number, y: number, s: number, glow = false): void {
    ctx.save();
    ctx.translate(x, y);
    if (glow) {
      ctx.fillStyle = 'rgba(255,230,120,0.5)';
      circle(ctx, 0, 0, 8);
      ctx.fill();
    }
    ctx.scale(s, s);
    drawDoll(ctx, def);
    ctx.restore();
  }
}

export function albaName(k: number): string {
  const names = CONFIG.arcade.albaNames;
  return names[(k - 2) % names.length] ?? '알바';
}

/** 초당 수익 표시: 10 미만은 소수점 한 자리 */
export function fmtRate(n: number): string {
  return n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString('ko-KR');
}
