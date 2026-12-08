// ─────────────────────────────────────────────────────────────
// 칠하기 작업대 (칠하기 단계의 화면 + 입력 전부)
//
// 조작 (도구 전환 없이 바로바로):
//   · 한 손가락으로 몸 위를 문지르기  → 칠하기 (지우개 도구면 지우기)
//   · 한 손가락으로 배경을 누르기     → 돋보기가 뜨고, 떼는 순간 그 색을 뽑음(스포이드)
//     (배경에서 시작해도 빠르게 몸 쪽으로 쓸면 칠하기로 바뀜 — 가장자리 칠하기용)
//   · 몸을 가만히 꾹 (0.35초)         → 스포이드. 투시를 켜면 몸 "뒤" 배경색을 뽑음
//   · 두 손가락 벌리기/모으기/끌기    → 확대·축소·이동
//   · 두 손가락 톡                    → 실행취소
//   · 채우기 도구 + 몸 탭             → 비슷한 색 영역을 한 번에 칠함
// ─────────────────────────────────────────────────────────────
import { sfx } from '../../audio/sfx';
import type { StageDef } from '../../data/stages';
import { rgbToHex } from '../../game/color';
import { dilate, floodRegion } from '../../game/floodFill';
import { UndoStack } from '../../game/undo';
import {
  BOX_H, BOX_W, composeCharacter, renderJellyBase, renderOutline, type Pose,
} from '../../render/character';
import { box, circle, clamp, makeCanvas, rrPath, text, type Ctx } from '../../render/draw';
import {
  iconBrush, iconBucket, iconCheck, iconEraser, iconEye, iconUndo,
} from '../../render/icons';
import { drawMap, MAP_H, MAP_W } from '../../render/maps';
import { C, OUTLINE } from '../../render/theme';
import { Button, ButtonGroup, pill, type Pt } from '../../ui/button';

/** 칠 레이어 해상도 배율 (맵 1px = 칠 3px → 크게 확대해도 부드러움) */
export const PS = 3;
/** 도구 트레이 시작 y */
export const TRAY_Y = 1480;
const VP = { x: 0, y: 0, w: 1080, h: TRAY_Y };
/** 확대 기준점: HUD를 피해 캐릭터가 화면 가운데쯤 오도록 */
const ANCHOR = { x: 540, y: 850 };
/** 브러시 지름 (맵 px) — 소/중/대 */
const BRUSH = [7, 15, 30];
const MAX_RECENT = 6;
const FILL_TOL = 38;

type Tool = 'brush' | 'fill' | 'eraser';
type Mode = 'idle' | 'paint' | 'pick' | 'fill' | 'pinch' | 'wait';

export interface StudioEnv {
  map: HTMLCanvasElement;
  mapData: ImageData;
  stage: StageDef;
  pose: Pose;
  charX: number;
  charY: number;
  pixelScale: () => number;
  onFinish: () => void;
}

interface Stroke {
  id: number;
  last: Pt;
  mid: Pt;
  minX: number; minY: number; maxX: number; maxY: number;
  radius: number;
  screen: Pt;
  /** 꾹 누르기 판정용 */
  start: Pt;
  t0: number;
  moved: boolean;
}

const HOLD_TIME = 0.35;
const SWIPE_TIME = 0.22;

export class PaintStudio {
  readonly paint: HTMLCanvasElement;
  private paintCtx: CanvasRenderingContext2D;
  readonly base: HTMLCanvasElement;
  private charImg: HTMLCanvasElement;
  private charDirty = true;
  private outline: HTMLCanvasElement;
  private readonly OUT_PAD = 6;
  private undo: UndoStack;
  /** 칠할 수 있는 픽셀 (부풀린 실루엣) — 채우기용 */
  private allowed: Uint8Array;
  private probe: CanvasRenderingContext2D;

  tool: Tool = 'brush';
  private brushIdx = 1;
  color: string = C.pink;
  private recent: string[] = [];
  private overlay = false;

  // 보기(확대/이동)
  private zoom: number;
  private fitZoom: number;
  private cx: number;
  private cy: number;
  private bg: { canvas: HTMLCanvasElement; zoom: number; cx: number; cy: number } | null = null;
  private bgTimer = 0;

  // 입력
  private pointers = new Map<number, Pt>();
  private trayId: number | null = null;
  private mode: Mode = 'idle';
  private stroke: Stroke | null = null;
  private pickId = -1;
  private pickT0 = 0;
  private fillStart: Pt | null = null;
  private loupe: { sx: number; sy: number; mx: number; my: number; color: string | null } | null = null;
  private pinch: { a: number; b: number; d0: number; z0: number; anchor: Pt; t0: number; moved: number; m0: Pt } | null = null;

  // 연출
  private t = 0;
  private ripples: { x: number; y: number; color: string; t: number; big: boolean }[] = [];
  private coachT = 0;
  private toast: { msg: string; t: number } | null = null;

  private tray = new ButtonGroup();
  private toolBtns: Record<Tool, Button>;
  private sizeBtns: Button[] = [];
  private eyeBtn: Button;
  private undoBtn: Button;

  constructor(private env: StudioEnv) {
    const { pose } = env;
    [this.paint, this.paintCtx] = makeCanvas(BOX_W * PS, BOX_H * PS);
    this.base = renderJellyBase(pose, PS);
    [this.charImg] = makeCanvas(BOX_W * PS, BOX_H * PS);
    this.outline = renderOutline(pose, PS, 3, this.OUT_PAD);
    this.undo = new UndoStack(this.paint, 20);

    // 채우기 허용 영역
    const [ac, actx] = makeCanvas(this.paint.width, this.paint.height);
    actx.scale(PS, PS);
    actx.fill(pose.paintClip);
    const ad = actx.getImageData(0, 0, ac.width, ac.height).data;
    this.allowed = new Uint8Array(ac.width * ac.height);
    for (let i = 0; i < this.allowed.length; i++) this.allowed[i] = ad[i * 4 + 3] > 0 ? 1 : 0;
    this.probe = makeCanvas(4, 4)[1];

    this.fitZoom = Math.min(VP.w / (BOX_W + 220), (TRAY_Y - 230) / (BOX_H + 70));
    this.zoom = this.fitZoom;
    this.cx = env.charX + BOX_W / 2;
    this.cy = env.charY + BOX_H / 2;
    this.renderBg();

    // ── 도구 트레이 ──
    const tb = this.tray;
    const tool = (t: Tool, x: number, icon: typeof iconBrush, cap: string) =>
      tb.add(new Button(x, 1512, 128, 120, '', () => this.setTool(t), {
        variant: 'tray', icon, iconSize: 58, caption: cap, radius: 28,
        accent: () => (t === 'eraser' ? C.pink : this.color),
      }));
    this.toolBtns = {
      brush: tool('brush', 28, iconBrush, '브러시'),
      fill: tool('fill', 168, iconBucket, '채우기'),
      eraser: tool('eraser', 308, iconEraser, '지우개'),
    };
    this.eyeBtn = tb.add(new Button(468, 1512, 128, 120, '', () => {
      this.overlay = !this.overlay;
      this.eyeBtn.selected = this.overlay;
      this.showToast(this.overlay ? '투시 켬: 몸을 꾹 누르면 뒤 배경색을 뽑아요' : '투시 끔');
    }, { variant: 'tray', icon: iconEye, iconSize: 58, caption: '투시', radius: 28, accent: () => C.sky }));
    this.undoBtn = tb.add(new Button(608, 1512, 128, 120, '', () => this.doUndo(), {
      variant: 'tray', icon: iconUndo, iconSize: 54, caption: '취소', radius: 28, silent: true,
    }));
    BRUSH.forEach((d, i) => {
      this.sizeBtns.push(tb.add(new Button(28 + i * 104, 1658, 92, 92, '', () => {
        this.brushIdx = i;
        if (this.tool === 'fill') this.setTool('brush');
        this.refreshSelection();
      }, {
        variant: 'tray', radius: 46,
        drawContent: (ctx, b, dy) => circle(ctx, b.x + b.w / 2, b.y + b.h / 2 + dy, 5 + d * 0.62,
          b.selected ? C.ink : C.white, null),
      })));
    });
    for (let i = 0; i < MAX_RECENT; i++) {
      tb.add(new Button(352 + i * 116, 1658, 96, 92, '', () => {
        const c = this.recent[i];
        if (!c) return;
        this.color = c;
        if (this.tool === 'eraser') this.setTool('brush');
      }, {
        variant: 'tray', radius: 46,
        drawContent: (ctx, b, dy) => {
          const c = this.recent[i];
          const cx = b.x + b.w / 2, cy = b.y + b.h / 2 + dy;
          if (!c) { circle(ctx, cx, cy, 30, null, C.ink3, 5); return; }
          circle(ctx, cx, cy, 34, c, c === this.color ? C.lemon : C.white, c === this.color ? 8 : 4);
        },
      }));
    }
    tb.add(new Button(28, 1782, 1024, 112, '다 칠했어!', () => this.env.onFinish(), {
      fill: C.mint, icon: iconCheck, iconSize: 64, size: 50, radius: 34,
    }));
    this.refreshSelection();
  }

  // ════════════════ 도구 ════════════════

  private setTool(t: Tool) {
    if (t !== this.tool) {
      const msg = { brush: '몸을 문질러서 칠해요', fill: '몸을 톡! 비슷한 색 영역을 한 번에 칠해요', eraser: '문지른 곳의 칠을 지워요' }[t];
      this.showToast(msg);
    }
    this.tool = t;
    this.refreshSelection();
  }

  private refreshSelection() {
    for (const k of Object.keys(this.toolBtns) as Tool[]) this.toolBtns[k].selected = this.tool === k;
    this.sizeBtns.forEach((b, i) => (b.selected = this.tool !== 'fill' && i === this.brushIdx));
  }

  private showToast(msg: string) { this.toast = { msg, t: 2.2 }; }

  private doUndo() {
    if (this.stroke) this.abortStroke();
    if (this.undo.undo()) {
      this.charDirty = true;
      sfx.undo();
    }
  }

  private setColor(c: string) {
    this.color = c;
    this.recent = [c, ...this.recent.filter((x) => x !== c)].slice(0, MAX_RECENT);
    if (this.tool === 'eraser') this.setTool('brush');
  }

  // ════════════════ 좌표 ════════════════

  private toMap(p: Pt): Pt {
    return { x: this.cx + (p.x - ANCHOR.x) / this.zoom, y: this.cy + (p.y - ANCHOR.y) / this.zoom };
  }

  private applyView(ctx: Ctx) {
    ctx.translate(ANCHOR.x, ANCHOR.y);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.cx, -this.cy);
  }

  private clampView() {
    const { charX, charY } = this.env;
    this.cx = clamp(this.cx, charX - 120, charX + BOX_W + 120);
    this.cy = clamp(this.cy, charY - 160, charY + BOX_H + 160);
  }

  /** 몸 위(또는 붓이 닿을 만큼 가까이)인가? 아니면 배경 → 스포이드 */
  private nearBody(mp: Pt, forFill = false): boolean {
    const lx = mp.x - this.env.charX;
    const ly = mp.y - this.env.charY;
    const pose = this.env.pose;
    if (this.probe.isPointInPath(pose.paintClip, lx, ly)) return true;
    if (forFill) return false;
    this.probe.lineWidth = (BRUSH[this.brushIdx] / 2 + 16 / this.zoom) * 2;
    return this.probe.isPointInStroke(pose.path, lx, ly);
  }

  /** 확대 화면 배경을 벡터로 다시 그려 선명하게 (같은 시드 → 같은 그림) */
  private renderBg() {
    const k = this.env.pixelScale();
    const [c, ctx] = makeCanvas(VP.w * k, VP.h * k);
    ctx.scale(k, k);
    this.applyView(ctx);
    ctx.beginPath();
    ctx.rect(0, 0, MAP_W, MAP_H);
    ctx.clip();
    drawMap(ctx, this.env.stage.mapId, this.env.stage.detail, this.env.stage.seed);
    this.bg = { canvas: c, zoom: this.zoom, cx: this.cx, cy: this.cy };
  }

  // ════════════════ 입력 ════════════════

  down(p: Pt, id: number) {
    if (this.pointers.size === 0 && this.trayId === null && p.y >= TRAY_Y) {
      this.trayId = id;
      this.tray.down(p, id);
      return;
    }
    if (p.y >= TRAY_Y || this.pointers.size >= 2) return;
    this.pointers.set(id, p);
    this.coachT = Math.min(this.coachT, 0.3);

    if (this.pointers.size === 1) {
      const mp = this.toMap(p);
      if (this.tool === 'fill' ? this.nearBody(mp, true) : this.nearBody(mp)) {
        if (this.tool === 'fill') {
          this.mode = 'fill';
          this.fillStart = p;
        } else {
          this.beginStroke(mp, p, id);
          this.mode = 'paint';
        }
      } else {
        this.mode = 'pick';
        this.pickId = id;
        this.pickT0 = this.t;
        this.updateLoupe(p);
      }
    } else {
      // 두 번째 손가락: 그리던 획은 취소하고 확대/이동 제스처로
      if (this.mode === 'paint') this.abortStroke();
      this.loupe = null;
      const [a, b] = [...this.pointers.keys()];
      const pa = this.pointers.get(a)!, pb = this.pointers.get(b)!;
      const m0 = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
      this.pinch = {
        a, b, d0: Math.max(20, Math.hypot(pa.x - pb.x, pa.y - pb.y)), z0: this.zoom,
        anchor: this.toMap(m0), t0: this.t, moved: 0, m0,
      };
      this.mode = 'pinch';
    }
  }

  move(p: Pt, pts: Pt[], id: number) {
    if (this.trayId === id) { this.tray.move(p, id); return; }
    if (!this.pointers.has(id)) return;
    this.pointers.set(id, p);
    if (this.mode === 'paint' && this.stroke?.id === id) {
      const before = this.stroke.screen;
      if (Math.hypot(p.x - this.stroke.start.x, p.y - this.stroke.start.y) > 12) this.stroke.moved = true;
      for (const q of pts) this.extendStroke(this.toMap(q));
      this.stroke.screen = p;
      sfx.brush(Math.hypot(p.x - before.x, p.y - before.y));
    } else if (this.mode === 'pick' && id === this.pickId) {
      const mp = this.toMap(p);
      // 배경에서 시작했지만 바로 몸 쪽으로 쓸었다 → 칠하기로 전환
      if (this.tool !== 'fill' && this.t - this.pickT0 < SWIPE_TIME && this.nearBody(mp, true)) {
        this.loupe = null;
        this.beginStroke(mp, p, id);
        this.stroke!.moved = true;
        this.mode = 'paint';
        return;
      }
      this.updateLoupe(p);
    } else if (this.mode === 'fill' && this.fillStart) {
      if (Math.hypot(p.x - this.fillStart.x, p.y - this.fillStart.y) > 40) this.mode = 'wait';
    } else if (this.mode === 'pinch' && this.pinch) {
      const pa = this.pointers.get(this.pinch.a), pb = this.pointers.get(this.pinch.b);
      if (!pa || !pb) return;
      const d = Math.hypot(pa.x - pb.x, pa.y - pb.y);
      const mid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
      this.pinch.moved = Math.max(this.pinch.moved, Math.abs(d - this.pinch.d0), Math.hypot(mid.x - this.pinch.m0.x, mid.y - this.pinch.m0.y));
      this.zoom = clamp(this.pinch.z0 * (d / this.pinch.d0), this.fitZoom * 0.7, 7.5);
      this.cx = this.pinch.anchor.x - (mid.x - ANCHOR.x) / this.zoom;
      this.cy = this.pinch.anchor.y - (mid.y - ANCHOR.y) / this.zoom;
      this.clampView();
      this.bgTimer = 0.15;
    }
  }

  up(p: Pt, id: number) {
    if (this.trayId === id) {
      this.tray.up(p, id);
      this.trayId = null;
      return;
    }
    if (!this.pointers.has(id)) return;
    this.pointers.delete(id);
    const rest = this.pointers.size;
    switch (this.mode) {
      case 'paint':
        if (this.stroke?.id === id) this.endStroke();
        this.mode = rest ? 'wait' : 'idle';
        break;
      case 'pick':
        if (id === this.pickId) this.commitPick();
        this.mode = rest ? 'wait' : 'idle';
        break;
      case 'fill':
        this.fillAt(this.toMap(p));
        this.mode = rest ? 'wait' : 'idle';
        break;
      case 'pinch':
        if (this.pinch && this.t - this.pinch.t0 < 0.3 && this.pinch.moved < 30) this.doUndo(); // 두 손가락 톡 = 취소
        this.pinch = null;
        this.mode = rest ? 'wait' : 'idle';
        this.bgTimer = 0.01;
        break;
      default:
        if (!rest) this.mode = 'idle';
    }
  }

  /** 시간 종료 등으로 강제 마감 */
  cancelAll() {
    if (this.stroke) this.endStroke();
    this.pointers.clear();
    this.trayId = null;
    this.loupe = null;
    this.pinch = null;
    this.mode = 'idle';
  }

  // ════════════════ 칠하기 ════════════════

  private local(mp: Pt): Pt { return { x: mp.x - this.env.charX, y: mp.y - this.env.charY }; }

  private beginStroke(mp: Pt, screen: Pt, id: number) {
    const l = this.local(mp);
    const ctx = this.paintCtx;
    const r = BRUSH[this.brushIdx] / 2;
    ctx.save();
    // 박스 좌표계로 그리고 (부풀린) 실루엣 밖은 클리핑 → 몸 밖으로는 절대 안 칠해짐
    ctx.setTransform(PS, 0, 0, PS, 0, 0);
    ctx.clip(this.env.pose.paintClip);
    ctx.globalCompositeOperation = this.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = r * 2;
    ctx.strokeStyle = this.color;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(l.x, l.y, r, 0, Math.PI * 2);
    ctx.fill();
    this.charDirty = true;
    this.stroke = {
      id, last: l, mid: l, minX: l.x, minY: l.y, maxX: l.x, maxY: l.y, radius: r, screen,
      start: screen, t0: this.t, moved: false,
    };
  }

  /** 중점을 잇는 2차 곡선으로 손떨림을 줄이고, 빠르게 그어도 끊기지 않게 */
  private extendStroke(mp: Pt) {
    const s = this.stroke;
    if (!s) return;
    const l = this.local(mp);
    if (Math.hypot(l.x - s.last.x, l.y - s.last.y) < 0.6) return;
    const mid = { x: (s.last.x + l.x) / 2, y: (s.last.y + l.y) / 2 };
    const ctx = this.paintCtx;
    ctx.beginPath();
    ctx.moveTo(s.mid.x, s.mid.y);
    ctx.quadraticCurveTo(s.last.x, s.last.y, mid.x, mid.y);
    ctx.stroke();
    s.last = l;
    s.mid = mid;
    s.minX = Math.min(s.minX, l.x); s.minY = Math.min(s.minY, l.y);
    s.maxX = Math.max(s.maxX, l.x); s.maxY = Math.max(s.maxY, l.y);
    this.charDirty = true;
  }

  private strokeRect(s: Stroke) {
    const pad = s.radius + 3;
    return {
      x: (s.minX - pad) * PS, y: (s.minY - pad) * PS,
      w: (s.maxX - s.minX + pad * 2) * PS, h: (s.maxY - s.minY + pad * 2) * PS,
    };
  }

  private endStroke() {
    const s = this.stroke;
    if (!s) return;
    const ctx = this.paintCtx;
    ctx.beginPath();
    ctx.moveTo(s.mid.x, s.mid.y);
    ctx.lineTo(s.last.x, s.last.y);
    ctx.stroke();
    ctx.restore();
    this.stroke = null;
    this.undo.commit(this.strokeRect(s));
    this.charDirty = true;
  }

  private abortStroke() {
    const s = this.stroke;
    if (!s) return;
    this.paintCtx.restore();
    this.stroke = null;
    this.undo.revert(this.strokeRect(s));
    this.charDirty = true;
  }

  // ════════════════ 스포이드 ════════════════

  /** 칠한 몸 위면 그 색, 아니면 배경 맵 색 (투시 중이면 항상 몸 뒤 배경색) */
  private sample(mp: Pt): string | null {
    const mx = Math.floor(mp.x), my = Math.floor(mp.y);
    if (mx < 0 || my < 0 || mx >= MAP_W || my >= MAP_H) return null;
    if (!this.overlay) {
    const lx = Math.floor((mp.x - this.env.charX) * PS);
    const ly = Math.floor((mp.y - this.env.charY) * PS);
    if (lx >= 0 && ly >= 0 && lx < this.paint.width && ly < this.paint.height &&
        this.probe.isPointInPath(this.env.pose.path, lx / PS, ly / PS)) {
      const d = this.paintCtx.getImageData(lx, ly, 1, 1).data;
      if (d[3] > 200) return rgbToHex(d[0], d[1], d[2]);
    }
    }
    const i = (my * MAP_W + mx) * 4;
    const d = this.env.mapData.data;
    return rgbToHex(d[i], d[i + 1], d[i + 2]);
  }

  private updateLoupe(p: Pt) {
    const mp = this.toMap(p);
    this.loupe = { sx: p.x, sy: p.y, mx: mp.x, my: mp.y, color: this.sample(mp) };
  }

  private commitPick() {
    const l = this.loupe;
    this.loupe = null;
    if (!l?.color) return;
    this.setColor(l.color);
    this.ripples.push({ x: l.mx, y: l.my, color: l.color, t: 0, big: false });
    sfx.pick();
  }

  // ════════════════ 채우기 ════════════════

  private fillAt(mp: Pt) {
    const W = this.paint.width, H = this.paint.height;
    const lx = Math.floor((mp.x - this.env.charX) * PS);
    const ly = Math.floor((mp.y - this.env.charY) * PS);
    if (lx < 0 || ly < 0 || lx >= W || ly >= H || !this.allowed[ly * W + lx]) return;
    const img = this.paintCtx.getImageData(0, 0, W, H);
    const d = img.data;
    // 현재 보이는 색 (칠 레이어를 흰 바탕 위에 합성한 색) 기준으로 영역 찾기
    const rgb = new Uint8Array(W * H * 3);
    for (let i = 0, n = W * H; i < n; i++) {
      const a = d[i * 4 + 3] / 255;
      rgb[i * 3] = d[i * 4] * a + 255 * (1 - a);
      rgb[i * 3 + 1] = d[i * 4 + 1] * a + 255 * (1 - a);
      rgb[i * 3 + 2] = d[i * 4 + 2] * a + 255 * (1 - a);
    }
    const reg = floodRegion(rgb, this.allowed, W, H, lx, ly, FILL_TOL);
    if (!reg.count) return;
    const mask = dilate(reg.mask, this.allowed, W, H);
    const n = parseInt(this.color.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
    }
    this.paintCtx.putImageData(img, 0, 0);
    this.undo.commit({ x: reg.minX - 2, y: reg.minY - 2, w: reg.maxX - reg.minX + 5, h: reg.maxY - reg.minY + 5 });
    this.charDirty = true;
    this.ripples.push({ x: mp.x, y: mp.y, color: this.color, t: 0, big: true });
    sfx.fill();
  }

  // ════════════════ 업데이트/그리기 ════════════════

  update(dt: number) {
    this.t += dt;
    this.coachT += dt;
    for (const r of this.ripples) r.t += dt;
    this.ripples = this.ripples.filter((r) => r.t < 0.7);
    if (this.toast) { this.toast.t -= dt; if (this.toast.t <= 0) this.toast = null; }
    if (this.bgTimer > 0 && this.mode !== 'pinch') {
      this.bgTimer -= dt;
      if (this.bgTimer <= 0) this.renderBg();
    }
    this.undoBtn.enabled = this.undo.size > 0;
    // 몸을 가만히 꾹 누르고 있으면 → 스포이드로 전환
    const s = this.stroke;
    if (this.mode === 'paint' && s && !s.moved && this.t - s.t0 > HOLD_TIME) {
      const id = s.id;
      const screen = s.screen;
      this.abortStroke();
      this.mode = 'pick';
      this.pickId = id;
      this.pickT0 = -1;
      this.updateLoupe(screen);
      sfx.tap();
    }
  }

  /** 결과 화면 등에서 쓰는 최종 캐릭터 이미지 */
  composed(): HTMLCanvasElement {
    if (this.charDirty) {
      composeCharacter(this.charImg, this.env.pose, this.base, this.paint, PS);
      this.charDirty = false;
    }
    return this.charImg;
  }

  render(ctx: Ctx, interactive = true) {
    const { charX, charY } = this.env;
    ctx.fillStyle = '#1d1730';
    ctx.fillRect(VP.x, VP.y, VP.w, VP.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(VP.x, VP.y, VP.w, VP.h);
    ctx.clip();
    // 1) 흐린 1:1 맵 (확대 중 빈 곳 메우기용)
    ctx.save();
    this.applyView(ctx);
    ctx.drawImage(this.env.map, 0, 0);
    ctx.restore();
    // 2) 선명한 배경 (이전 보기 기준으로 렌더링한 것을 현재 보기로 변환)
    if (this.bg) {
      const k = this.zoom / this.bg.zoom;
      ctx.save();
      ctx.translate(ANCHOR.x + (this.bg.cx - this.cx) * this.zoom, ANCHOR.y + (this.bg.cy - this.cy) * this.zoom);
      ctx.scale(k, k);
      ctx.translate(-ANCHOR.x, -ANCHOR.y);
      ctx.drawImage(this.bg.canvas, VP.x, VP.y, VP.w, VP.h);
      ctx.restore();
    }
    // 3) 캐릭터
    ctx.save();
    this.applyView(ctx);
    ctx.globalAlpha = this.overlay ? 0.38 : 1;
    ctx.drawImage(this.composed(), charX, charY, BOX_W, BOX_H);
    ctx.globalAlpha = this.overlay ? 0.95 : 0.4;
    const pad = this.OUT_PAD;
    ctx.drawImage(this.outline, charX - pad, charY - pad, BOX_W + pad * 2, BOX_H + pad * 2);
    ctx.globalAlpha = 1;
    for (const r of this.ripples) {
      const k = r.t / 0.7;
      const R = (r.big ? 40 + 160 * k : 6 + 26 * k);
      ctx.globalAlpha = 1 - k;
      ctx.lineWidth = (r.big ? 8 : 5) / this.zoom * 2.4;
      ctx.strokeStyle = r.color;
      ctx.beginPath();
      ctx.arc(r.x, r.y, R / this.zoom * 2.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2 / this.zoom * 2.4;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }
    ctx.restore();
    // 4) 붓 크기 미리보기 링 (손가락에 가려지지 않게 바깥 링)
    if (this.stroke) {
      const r = this.stroke.radius * this.zoom;
      const sp = this.stroke.screen;
      circle(ctx, sp.x, sp.y, r + 3, null, C.white, 4);
      circle(ctx, sp.x, sp.y, r + 6, null, OUTLINE, 3);
    }
    ctx.restore();

    if (this.loupe) this.drawLoupe(ctx, this.loupe);
    if (interactive) this.drawCoach(ctx);
    this.drawTray(ctx);
  }

  /** 스포이드 돋보기: 손가락 위쪽에 픽셀 단위로 크게 보여주고, 테두리가 뽑힐 색 */
  private drawLoupe(ctx: Ctx, l: NonNullable<PaintStudio['loupe']>) {
    const R = 128;
    let ly = l.sy - 250;
    if (ly < R + 30) ly = l.sy + 250;
    const lx = clamp(l.sx, R + 20, 1080 - R - 20);
    const z = Math.max(this.zoom * 2.6, 9);
    ctx.save();
    circle(ctx, lx, ly + 8, R + 16, OUTLINE, null);
    ctx.beginPath();
    ctx.arc(lx, ly, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#1d1730';
    ctx.fillRect(lx - R, ly - R, R * 2, R * 2);
    ctx.translate(lx, ly);
    ctx.scale(z, z);
    ctx.translate(-l.mx, -l.my);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.env.map, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = this.overlay ? 0.38 : 1;
    ctx.drawImage(this.composed(), this.env.charX, this.env.charY, BOX_W, BOX_H);
    ctx.restore();
    // 테두리 = 뽑힐 색
    const col = l.color ?? '#000000';
    ctx.beginPath();
    ctx.arc(lx, ly, R + 8, 0, Math.PI * 2);
    ctx.lineWidth = 22;
    ctx.strokeStyle = col;
    ctx.stroke();
    circle(ctx, lx, ly, R + 19, null, OUTLINE, 6);
    circle(ctx, lx, ly, R - 3, null, OUTLINE, 5);
    // 가운데 조준 칸
    const cs = Math.max(10, z);
    ctx.lineWidth = 4;
    ctx.strokeStyle = C.white;
    ctx.strokeRect(lx - cs / 2, ly - cs / 2, cs, cs);
    ctx.lineWidth = 2;
    ctx.strokeStyle = OUTLINE;
    ctx.strokeRect(lx - cs / 2 - 3, ly - cs / 2 - 3, cs + 6, cs + 6);
    // 이전 색 → 새 색 비교 칩
    box(ctx, lx - 70, ly + R + 30, 140, 50, 25, C.ink, null);
    circle(ctx, lx - 34, ly + R + 55, 16, this.color, C.white, 3);
    text(ctx, '→', lx, ly + R + 56, { size: 26, color: C.white });
    circle(ctx, lx + 34, ly + R + 55, 16, col, C.white, 3);
  }

  private drawCoach(ctx: Ctx) {
    if (this.toast) {
      pill(ctx, this.toast.msg, 540, 232, 32, Math.min(1, this.toast.t / 0.3));
      return;
    }
    const hints = ['몸을 문질러 칠하고, 배경을 누르면 색을 뽑아요', '두 손가락: 확대·이동  ·  두 손가락 톡: 취소', '투시를 켜고 몸을 꾹 누르면 뒤 배경색!'];
    const idx = Math.floor(this.coachT / 3.6);
    if (idx >= hints.length || this.mode !== 'idle') return;
    const local = this.coachT - idx * 3.6;
    const a = Math.min(1, local / 0.3, (3.6 - local) / 0.3);
    pill(ctx, hints[idx], 540, 232, 32, a);
  }

  private drawTray(ctx: Ctx) {
    // 어두운 트레이 (위쪽 모서리만 둥글게)
    ctx.fillStyle = C.ink;
    rrPath(ctx, 0, TRAY_Y, 1080, 480, 44);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(60, TRAY_Y + 10, 960, 4);
    // 현재 색 우물
    box(ctx, 760, 1512, 292, 120, 28, C.ink2, null);
    circle(ctx, 822, 1572, 44, this.color, C.white, 6);
    if (this.tool === 'eraser') {
      ctx.save();
      ctx.lineWidth = 7; ctx.strokeStyle = C.coral; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(796, 1546); ctx.lineTo(848, 1598); ctx.stroke();
      ctx.restore();
    }
    text(ctx, '배경을 꾹', 948, 1554, { size: 26, color: C.white, weight: 800 });
    text(ctx, '→ 색 뽑기', 948, 1592, { size: 26, color: C.lemon, weight: 800 });
    this.tray.draw(ctx);
  }
}
