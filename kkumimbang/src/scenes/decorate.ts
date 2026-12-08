// 꾸미기 화면: 스티커 떼기 → 드래그(회전·크기) → 붙이기 → 꾹 눌러 압착
// 이 게임의 "손맛"이 전부 모여 있는 곳.
import { app, H, W, type Pointer, type Scene } from '../core/app';
import { clamp, damp, dist, rand, seeded, Spring } from '../core/math';
import { Particles } from '../core/particles';
import { drawShadow, drawSprite, edgeRadius, maskHit, SHADOW_PAD, sprite, warmSprites } from '../assets/assets';
import { sfx } from '../audio/sfx';
import { haptics } from '../haptics/haptics';
import { sheetDef, SHEETS } from '../data/stickers';
import { caseDef } from '../data/cases';
import {
  CASE_H, CASE_W, clipCase, drawCaseBody, drawCaseTop, drawCoat, insideCamera, insideCase, CAM,
  STICKER_SIZE, type Design, type PlacedData,
} from '../game/design';
import { ButtonSet } from '../ui/button';
import { C, card, rr, text, wrapText } from '../ui/draw';
import { judge, type Check, type Order } from '../game/judge';
import { drawCustomer } from '../ui/customers';
import { game } from '../game/state';
import { backArrow } from '../ui/hud';

// ── 레이아웃 ────────────────────────────────
export const CASE_CX = 195;
export const CASE_CY = 340;
const DRAWER_Y = 574;
const SHEET = { x: 14, y: 622, w: 362, h: 206 };
const SHEET_STICKER = 80;

const COAT_RES = 0.5; // 코팅 마스크 해상도
const COAT_CELL = 16; // 코팅 진행률 계산용 칸 크기
const COAT_BRUSH = 26;
const PICKUP_MOVE = 10;
/** 케이스 하나에 붙일 수 있는 최대 스티커 수 (성능·판정 안정) */
const MAX_STICKERS = 40; // 이만큼 움직이면 붙은 스티커를 다시 집음
const PEEL_DETACH = 34; // 이만큼 끌면 시트에서 완전히 떨어짐

export interface DecorateParams {
  ownedSheets?: string[];
  ownedCases?: string[];
  caseId?: string;
  order?: Order | null;
  customer?: string;
}

interface Slot {
  id: string;
  x: number;
  y: number;
  state: 'idle' | 'peel' | 'gone';
  /** 떼어낸 뒤 다시 채워질 때까지 */
  timer: number;
  pop: Spring;
  // 떼는 중 상태
  pid: number;
  ex: number; ey: number; // 접히기 시작하는 가장자리 점 (슬롯 로컬)
  ux: number; uy: number; // 접히는 방향 (가장자리 → 중심)
  d: number; // 현재 접힌 거리
  dTarget: number;
  sx: number; sy: number; // 터치 시작점
}

interface Placed extends PlacedData {
  uid: number;
  sq: Spring;
  depth: number;
  sheen: number;
  bubbles: { x: number; y: number; r: number }[];
}

interface Floating {
  id: string;
  x: number; y: number; // 화면 좌표 (부드럽게 따라감)
  tx: number; ty: number; // 손가락 목표 위치
  vx: number;
  rot: number;
  scale: number;
  lift: Spring;
  tilt: number;
  pid: number;
  offX: number; offY: number;
}

interface Ghost {
  id: string; x: number; y: number; rot: number; size: number; t: number; tx: number; ty: number;
}

let uidSeq = 1;

export class DecorateScene implements Scene {
  protected placed: Placed[] = [];
  protected slots: Slot[] = [];
  protected floating: Floating | null = null;
  private ghosts: Ghost[] = [];
  private gesture: { pid: number; a0: number; d0: number; rot0: number; scale0: number } | null = null;
  private pressing: { uid: number; pid: number; t: number; maxed: boolean } | null = null;
  private ptrs = new Map<number, { x: number; y: number }>();
  protected selected = -1;
  protected history: string[] = [];
  protected fx = new Particles();
  protected buttons = new ButtonSet();
  protected caseId = 'milk';
  protected ownedSheets: string[] = ['basic'];
  protected ownedCases: string[] = ['milk', 'pink'];
  protected sheetId = 'basic';
  protected time = 0;
  private bg: HTMLCanvasElement | null = null;
  private bgRes = 0;
  private tmp = document.createElement('canvas');
  /** 튜토리얼 진행: 0 떼기 → 1 붙이기 → 2 압착 → 3 회전 안내 → 4 끝 */
  protected tut = 0;
  private tutT = 0;
  private toast: { msg: string; t: number } | null = null;
  private caseBounce = new Spring(1, 1, 400, 14);
  protected order: Order | null = null;
  // ── 코팅 ──
  protected coated = false;
  protected coatMode = false;
  private coatMask = document.createElement('canvas');
  private coatLayer = document.createElement('canvas');
  private coatCells = new Uint8Array(0);
  private coatInside = new Uint8Array(0);
  private coatTotal = 0;
  private coatCount = 0;
  private coatLast: { x: number; y: number } | null = null;
  private coatPid = -1;
  private coatSpeed = 0;
  private coatShine = -1;
  private coatTick = 0;
  protected customer = 'bunny';
  /** 실시간 주문 조건 체크 (0.3초마다 갱신) */
  protected live: Check[] = [];
  private liveTimer = 0;
  private liveOkPrev = new Set<number>();

  constructor() {
    this.setupButtons();
  }

  /** 오른쪽 세로 버튼들 (자식 클래스에서 추가 가능) */
  protected setupButtons() {
    this.buttons.add({
      x: 8, y: 126, w: 56, h: 32, label: '가게', size: 13, color: '#ffffff', textColor: C.ink, radius: 16,
      icon: (ctx, x, y) => backArrow(ctx, x + 4, y, C.ink),
      visible: () => !!this.order,
      onTap: () => app.go('shop'),
    });
    this.buttons.add({
      x: 322, y: 140, w: 58, h: 54, label: '', sub: '되돌리기', size: 12, color: '#ffffff', textColor: C.ink,
      icon: (ctx, x, y) => iconUndo(ctx, x, y),
      enabled: () => this.history.length > 0,
      onTap: () => this.undo(),
    });
    this.buttons.add({
      x: 322, y: 204, w: 58, h: 54, label: '', sub: '비우기', size: 12, color: '#ffffff', textColor: C.ink,
      icon: (ctx, x, y) => iconTrash(ctx, x, y),
      enabled: () => this.placed.length > 0,
      onTap: () => this.clearAll(),
    });
    this.buttons.add({
      x: 318, y: 400, w: 64, h: 62, label: '', size: 15, color: C.lilac,
      icon: (ctx, x, y) => {
        text(ctx, this.coatMode ? '그만' : this.coated ? '코팅됨' : '코팅', x, y, this.coated ? 13 : 16, '#fff');
      },
      sub: '반짝 마감',
      enabled: () => this.placed.length > 0 && !this.coated && !this.floating,
      onTap: () => (this.coatMode ? this.exitCoat(true) : this.enterCoat()),
    });
    this.buttons.add({
      x: 318, y: 478, w: 64, h: 66, label: '납품', sub: '완성!', size: 17, color: C.pinkDeep,
      visible: () => !!this.order,
      enabled: () => this.placed.length > 0 && !this.floating && !this.coatMode,
      pulse: true,
      onTap: () => this.deliver(),
    });
  }

  /** 납품 → 판정 → 결과 화면 */
  protected deliver() {
    const d = this.design();
    const j = judge(d, this.order, game.tipRate);
    app.go('result', { design: d, judgement: j, order: this.order, customer: this.customer });
  }

  enter(params?: unknown) {
    const p = (params ?? {}) as DecorateParams;
    this.ownedSheets = p.ownedSheets ?? ['basic'];
    this.ownedCases = p.ownedCases ?? ['milk', 'pink'];
    this.caseId = p.caseId && this.ownedCases.includes(p.caseId) ? p.caseId : this.ownedCases[0];
    this.order = p.order ?? null;
    this.customer = p.customer ?? 'bunny';
    this.live = [];
    this.liveTimer = 0;
    this.coated = false;
    this.coatMode = false;
    this.coatShine = -1;
    this.initCoat();
    this.liveOkPrev.clear();
    this.placed = [];
    this.history = [];
    this.floating = null;
    this.pressing = null;
    this.gesture = null;
    this.ghosts = [];
    this.selected = -1;
    this.fx.clear();
    this.ptrs.clear();
    this.setSheet(this.ownedSheets[0]);
    // 첫 프레임 끊김 방지: 시트 스티커 스프라이트 미리 굽기
    warmSprites(this.ownedSheets.flatMap((s) => sheetDef(s).stickers));
  }

  protected setSheet(id: string) {
    this.sheetId = id;
    const def = sheetDef(id);
    const cw = SHEET.w / 3, ch = (SHEET.h - 12) / 2;
    this.slots = def.stickers.map((sid, i) => ({
      id: sid,
      x: SHEET.x + cw * (i % 3) + cw / 2,
      y: SHEET.y + 10 + ch * Math.floor(i / 3) + ch / 2,
      state: 'idle',
      timer: 0,
      pop: new Spring(0.6, 1, 500, 13),
      pid: -1, ex: 0, ey: 0, ux: 0, uy: 0, d: 0, dTarget: 0, sx: 0, sy: 0,
    }));
  }

  // ── 상태 저장/되돌리기 ─────────────────────

  protected snapshot() {
    return JSON.stringify({ c: this.caseId, s: this.placed.map(toData) });
  }
  protected pushHistory() {
    this.uncoat();
    this.history.push(this.snapshot());
    if (this.history.length > 40) this.history.shift();
  }
  protected undo() {
    const snap = this.history.pop();
    if (!snap) return;
    this.uncoat();
    const o = JSON.parse(snap) as { c: string; s: PlacedData[] };
    this.caseId = o.c;
    this.placed = o.s.map((d) => makePlaced(d));
    this.selected = -1;
    sfx.play('whoosh');
  }
  protected clearAll() {
    if (!this.placed.length) return;
    this.pushHistory();
    for (const p of this.placed) {
      this.ghosts.push({ id: p.id, x: CASE_CX + p.x, y: CASE_CY + p.y, rot: p.rot, size: STICKER_SIZE * p.scale, t: 0, tx: CASE_CX + p.x + rand(-40, 40), ty: H + 60 });
    }
    this.placed = [];
    this.selected = -1;
    sfx.play('whoosh');
    haptics.medium();
    this.showToast('되돌리기로 복구할 수 있어요');
  }

  /** 지금 디자인 (판정·저장용) */
  design(): Design {
    return { caseId: this.caseId, stickers: this.placed.map(toData), coated: this.coated };
  }

  showToast(msg: string) {
    this.toast = { msg, t: 2.2 };
  }

  // ── 입력 ──────────────────────────────────

  pointerDown(p: Pointer) {
    this.ptrs.set(p.id, { x: p.x, y: p.y });
    if (this.coatMode) {
      if (this.buttons.down(p)) return;
      if (this.coatPid < 0) {
        this.coatPid = p.id;
        this.coatLast = null;
        this.coatStroke(p.x, p.y);
      }
      return;
    }

    // 두 번째 손가락: 들고 있는 스티커 회전/크기
    if (this.floating && p.id !== this.floating.pid) {
      this.startGesture(p);
      return;
    }
    // 붙은 스티커를 누르고 있는데 두 번째 손가락 → 집어 들고 제스처 시작
    if (this.pressing && p.id !== this.pressing.pid) {
      const pr = this.pressing;
      const pl = this.placed.find((q) => q.uid === pr.uid);
      const fp = this.ptrs.get(pr.pid);
      if (pl && fp) {
        this.pickUp(pl, pr.pid, fp.x, fp.y);
        this.startGesture(p);
      }
      return;
    }
    if (this.floating || this.pressing) return;

    if (this.handleUiDown(p)) return;

    // 시트에서 스티커 떼기 시작
    for (const s of this.slots) {
      if (s.state !== 'idle') continue;
      const u = (p.x - s.x) / SHEET_STICKER, v = (p.y - s.y) / SHEET_STICKER;
      if (Math.abs(u) < 0.5 && Math.abs(v) < 0.5 && maskHit(s.id, u, v)) {
        this.startPeel(s, p);
        return;
      }
    }

    // 붙은 스티커 (위에 있는 것부터)
    const hit = this.hitPlaced(p.x, p.y);
    if (hit) {
      this.pressing = { uid: hit.uid, pid: p.id, t: 0, maxed: false };
      this.selected = hit.uid;
      return;
    }
    this.selected = -1;
  }

  /** 버튼·탭 등 UI 처리. 처리했으면 true (자식 클래스 확장용) */
  protected handleUiDown(p: Pointer): boolean {
    if (this.buttons.down(p)) return true;
    // 시트 탭
    const tabs = this.tabRects();
    for (const t of tabs) {
      if (p.x >= t.x && p.x <= t.x + t.w && p.y >= t.y && p.y <= t.y + t.h) {
        if (t.id !== this.sheetId) {
          this.setSheet(t.id);
          sfx.play('tap');
          haptics.selection();
        }
        return true;
      }
    }
    // 케이스 색 스와치
    const sw = this.swatchRects();
    for (const s of sw) {
      if (dist(p.x, p.y, s.x, s.y) < s.r + 6) {
        if (s.id !== this.caseId) {
          this.pushHistory();
          this.caseId = s.id;
          game.data.lastCase = s.id;
          game.save();
          this.caseBounce.kick(0.96, 1.5);
          sfx.play('place');
          haptics.light();
        }
        return true;
      }
    }
    return false;
  }

  pointerMove(p: Pointer) {
    this.ptrs.set(p.id, { x: p.x, y: p.y });
    if (this.coatMode) {
      if (p.id === this.coatPid) this.coatStroke(p.x, p.y);
      return;
    }
    // 떼는 중
    for (const s of this.slots) {
      if (s.state === 'peel' && s.pid === p.id) {
        const dd = dist(s.sx, s.sy, p.x, p.y);
        s.dTarget = 7 + dd * 0.72;
        if (dd > PEEL_DETACH) this.detach(s, p);
        return;
      }
    }
    // 들고 있는 스티커
    const f = this.floating;
    if (f && (p.id === f.pid || (this.gesture && p.id === this.gesture.pid))) {
      if (p.id === f.pid) {
        f.tx = p.x + f.offX;
        f.ty = p.y + f.offY;
      }
      this.updateGesture();
      return;
    }
    // 누르는 중 → 많이 움직이면 집어 들기
    const pr = this.pressing;
    if (pr && pr.pid === p.id && dist(p.startX, p.startY, p.x, p.y) > PICKUP_MOVE) {
      const pl = this.placed.find((q) => q.uid === pr.uid);
      if (pl && pl.depth < 0.75) this.pickUp(pl, p.id, p.x, p.y);
    }
  }

  pointerUp(p: Pointer) {
    this.ptrs.delete(p.id);
    if (this.buttons.up(p)) return;
    if (p.id === this.coatPid) {
      this.coatPid = -1;
      this.coatLast = null;
      return;
    }

    for (const s of this.slots) {
      if (s.state === 'peel' && s.pid === p.id) {
        // 다 못 떼고 놓음 → 다시 착 붙음
        s.state = 'idle';
        s.dTarget = 0;
        s.pid = -1;
        sfx.play('place', 0, 0.1);
        return;
      }
    }

    if (this.gesture && p.id === this.gesture.pid) {
      this.gesture = null;
      return;
    }
    if (this.floating && p.id === this.floating.pid) {
      this.drop();
      return;
    }
    const pr = this.pressing;
    if (pr && pr.pid === p.id) {
      const pl = this.placed.find((q) => q.uid === pr.uid);
      this.pressing = null;
      if (!pl) return;
      if (pl.depth > 0.22) this.popPress(pl);
      else {
        // 살짝 탭: 선택 + 꿈틀
        pl.depth = 0;
        pl.sq.kick(1.05, 0);
        sfx.play('bubble', 0, 0.15);
      }
    }
  }

  wheel(e: WheelEvent) {
    const t = this.floating ?? this.placed.find((q) => q.uid === this.selected);
    if (!t) return;
    if (e.shiftKey || e.altKey) t.rot += e.deltaY * 0.004;
    else t.scale = clamp(t.scale * Math.exp(-e.deltaY * 0.0015), 0.55, 1.9);
  }

  key(e: KeyboardEvent) {
    const t = this.floating ?? this.placed.find((q) => q.uid === this.selected);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      this.undo();
      return;
    }
    if (!t) return;
    if (e.key === 'q' || e.key === 'Q') t.rot -= Math.PI / 12;
    if (e.key === 'e' || e.key === 'E') t.rot += Math.PI / 12;
    if (e.key === '=' || e.key === '+') t.scale = clamp(t.scale * 1.1, 0.55, 1.9);
    if (e.key === '-') t.scale = clamp(t.scale / 1.1, 0.55, 1.9);
    if ((e.key === 'Delete' || e.key === 'Backspace') && !this.floating) {
      const pl = t as Placed;
      this.pushHistory();
      this.placed = this.placed.filter((q) => q !== pl);
      this.ghosts.push({ id: pl.id, x: CASE_CX + pl.x, y: CASE_CY + pl.y, rot: pl.rot, size: STICKER_SIZE * pl.scale, t: 0, tx: CASE_CX + pl.x, ty: H + 60 });
      sfx.play('whoosh');
    }
  }

  // ── 동작 ──────────────────────────────────

  private startPeel(s: Slot, p: Pointer) {
    if (this.placed.length >= MAX_STICKERS) {
      this.showToast(`스티커는 ${MAX_STICKERS}개까지 붙일 수 있어요`);
      sfx.play('meh');
      return;
    }
    s.state = 'peel';
    s.pid = p.id;
    s.sx = p.x;
    s.sy = p.y;
    // 손가락 쪽 가장자리에서부터 접힌다. 중심 근처를 잡으면 오른쪽 아래 모서리.
    let dx = p.x - s.x, dy = p.y - s.y;
    if (Math.hypot(dx, dy) < 8) { dx = 1; dy = 1; }
    const len = Math.hypot(dx, dy);
    const r = edgeRadius(s.id, dx, dy) * SHEET_STICKER;
    s.ex = (dx / len) * r;
    s.ey = (dy / len) * r;
    s.ux = -dx / len;
    s.uy = -dy / len;
    s.d = 0;
    s.dTarget = 7; // 닿자마자 모서리가 살짝 들림
    sfx.play('lift');
    haptics.selection();
  }

  private detach(s: Slot, p: Pointer) {
    s.state = 'gone';
    s.timer = 0.45;
    s.pid = -1;
    s.d = 0;
    const k = STICKER_SIZE / SHEET_STICKER;
    this.floating = {
      id: s.id,
      x: s.x, y: s.y,
      tx: p.x + (s.x - s.sx) * k, ty: p.y + (s.y - s.sy) * k,
      vx: 0,
      rot: 0,
      scale: 1,
      lift: new Spring(0.2, 1, 600, 15),
      tilt: 0,
      pid: p.id,
      offX: (s.x - s.sx) * k, offY: (s.y - s.sy) * k,
    };
    sfx.play('peel');
    haptics.light();
    this.fx.burst('dot', s.x + s.ex, s.y + s.ey, 4, 60, ['#ffffff', '#ffe1ee'], 2.5, 0.35);
    if (this.tut === 0) this.tut = 1;
  }

  private pickUp(pl: Placed, pid: number, px: number, py: number) {
    this.pushHistory();
    this.placed = this.placed.filter((q) => q !== pl);
    this.pressing = null;
    const x = CASE_CX + pl.x, y = CASE_CY + pl.y;
    this.floating = {
      id: pl.id, x, y, tx: x, ty: y, vx: 0, rot: pl.rot, scale: pl.scale,
      lift: new Spring(0, 1, 600, 15), tilt: 0, pid,
      offX: x - px, offY: y - py,
    };
    sfx.play('peel', 0, 0.12);
    haptics.light();
  }

  private startGesture(p: Pointer) {
    const f = this.floating!;
    const a = this.ptrs.get(f.pid);
    if (!a) return;
    this.gesture = {
      pid: p.id,
      a0: Math.atan2(p.y - a.y, p.x - a.x),
      d0: Math.max(20, dist(a.x, a.y, p.x, p.y)),
      rot0: f.rot,
      scale0: f.scale,
    };
    if (this.tut === 3) this.tut = 4;
  }

  private updateGesture() {
    const g = this.gesture, f = this.floating;
    if (!g || !f) return;
    const a = this.ptrs.get(f.pid), b = this.ptrs.get(g.pid);
    if (!a || !b) return;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const d = Math.max(20, dist(a.x, a.y, b.x, b.y));
    f.rot = g.rot0 + (ang - g.a0);
    f.scale = clamp(g.scale0 * (d / g.d0), 0.55, 1.9);
  }

  private drop() {
    const f = this.floating!;
    this.floating = null;
    this.gesture = null;
    // 따라오던 위치가 아니라 손가락이 있는 곳에 붙인다
    f.x = f.tx;
    f.y = f.ty;
    let lx = f.x - CASE_CX, ly = f.y - CASE_CY;
    const onCase = insideCase(lx, ly, 2) && f.y < DRAWER_Y;
    if (!onCase) {
      // 케이스 밖 → 시트로 돌아감
      this.ghosts.push({ id: f.id, x: f.x, y: f.y, rot: f.rot, size: STICKER_SIZE * f.scale, t: 0, tx: CASE_CX, ty: SHEET.y + SHEET.h / 2 });
      sfx.play('whoosh');
      return;
    }
    // 카메라 구멍 위면 살짝 밀어냄
    if (insideCamera(lx, ly)) {
      const toRight = CAM.x + CAM.w - lx, toBottom = CAM.y + CAM.h - ly;
      if (toRight < toBottom) lx = CAM.x + CAM.w + 10;
      else ly = CAM.y + CAM.h + 10;
    }
    this.pushHistory();
    const pl = makePlaced({ id: f.id, x: lx, y: ly, rot: f.rot, scale: f.scale, pressed: false });
    pl.sq.kick(1.16, 0); // 톡! 하고 튕기며 안착
    this.placed.push(pl);
    this.selected = pl.uid;
    const sx = CASE_CX + lx, sy = CASE_CY + ly;
    sfx.play('place', f.scale); // 큰 스티커일수록 낮고 묵직한 톡
    haptics.light();
    this.fx.ring(sx, sy, STICKER_SIZE * f.scale * 0.55, 'rgba(255,255,255,0.9)', 0.35);
    this.fx.burst('dot', sx, sy, 7, 140, ['#ffd1e3', '#fff3b0', '#c9f2e6', '#ffffff'], 3.2, 0.45);
    this.caseBounce.kick(0.985, 0);
    if (this.tut === 1) this.tut = 2;
    this.onPlaced();
  }

  /** 붙였을 때 (자식 클래스 훅) */
  protected onPlaced() { /* 확장용 */ }

  private popPress(pl: Placed) {
    const depth = pl.depth;
    pl.depth = 0;
    pl.sq.kick(0.9, 3.5);
    pl.sheen = 0;
    const sx = CASE_CX + pl.x, sy = CASE_CY + pl.y;
    sfx.play('press', depth);
    haptics.medium();
    this.fx.ring(sx, sy, STICKER_SIZE * pl.scale * 0.6, 'rgba(255,255,255,0.95)', 0.4);
    // 기포가 빠지며 톡톡
    if (!pl.pressed) {
      const size = STICKER_SIZE * pl.scale;
      const cs = Math.cos(pl.rot), sn = Math.sin(pl.rot);
      pl.bubbles.forEach((b, i) => {
        const bx = sx + (b.x * cs - b.y * sn) * size, by = sy + (b.x * sn + b.y * cs) * size;
        this.fx.burst('dot', bx, by, 4, 50, ['#ffffff'], 1.8, 0.3);
        setTimeout(() => sfx.play('bubble', 0, 0.2), 40 + i * 55);
      });
    }
    this.fx.burst('spark', sx, sy, 4, 110, ['#fff7c2', '#ffffff'], 4, 0.5);
    pl.pressed = true;
    if (this.tut === 2) this.tut = 3;
  }

  protected hitPlaced(x: number, y: number): Placed | null {
    for (let i = this.placed.length - 1; i >= 0; i--) {
      const pl = this.placed[i];
      const size = STICKER_SIZE * pl.scale;
      const dx = x - (CASE_CX + pl.x), dy = y - (CASE_CY + pl.y);
      const cs = Math.cos(-pl.rot), sn = Math.sin(-pl.rot);
      const u = (dx * cs - dy * sn) / size, v = (dx * sn + dy * cs) / size;
      if (maskHit(pl.id, u, v)) return pl;
    }
    return null;
  }

  // ── 업데이트 ──────────────────────────────

  update(dt: number) {
    this.time += dt;
    this.buttons.update(dt);
    this.caseBounce.update(dt);

    for (const s of this.slots) {
      s.d = damp(s.d, s.dTarget, s.state === 'peel' ? 30 : 18, dt);
      if (s.state === 'gone') {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.state = 'idle';
          s.dTarget = 0;
          s.d = 0;
          s.pop.kick(0.55, 0);
        }
      }
      s.pop.update(dt);
    }

    const f = this.floating;
    if (f) {
      const px = f.x;
      f.x = damp(f.x, f.tx, 28, dt);
      f.y = damp(f.y, f.ty, 28, dt);
      f.vx = (f.x - px) / Math.max(dt, 1e-3);
      // 끌 때 살랑 기울어짐 (매달린 느낌)
      f.tilt = damp(f.tilt, clamp(f.vx * 0.0009, -0.3, 0.3), 10, dt);
      f.lift.update(dt);
    }

    const pr = this.pressing;
    if (pr) {
      pr.t += dt;
      const pl = this.placed.find((q) => q.uid === pr.uid);
      if (pl) {
        pl.depth = clamp((pr.t - 0.06) / 0.32, 0, 1);
        if (pl.depth >= 1 && !pr.maxed) {
          pr.maxed = true;
          haptics.selection();
        }
      }
    }

    for (const pl of this.placed) {
      pl.sq.update(dt);
      if (pl.sheen >= 0) {
        pl.sheen += dt * 2.2;
        if (pl.sheen > 1) pl.sheen = -1;
      }
    }

    // 두 손가락 안내는 몇 초 보여주고 넘어감 (PC에선 못 하니까)
    if (this.tut === 3) {
      this.tutT += dt;
      if (this.tutT > 5) this.tut = 4;
    }
    if (this.order) {
      this.liveTimer -= dt;
      if (this.liveTimer <= 0) {
        this.liveTimer = 0.3;
        this.updateLive();
      }
    }

    for (const g of this.ghosts) g.t += dt / 0.32;
    this.ghosts = this.ghosts.filter((g) => g.t < 1);

    if (this.toast) {
      this.toast.t -= dt;
      if (this.toast.t <= 0) this.toast = null;
    }
    // 코팅 소리: 문지르는 속도에 따라
    this.coatSpeed = Math.max(0, this.coatSpeed - dt * 4);
    sfx.setCoat(this.coatMode ? this.coatSpeed : 0);
    if (this.coatShine >= 0) {
      this.coatShine += dt * 0.9;
      if (this.coatShine > 1.2) this.coatShine = -1;
    }
    this.fx.update(dt);
  }

  exit() {
    sfx.setCoat(0);
  }

  // ── 코팅 ──────────────────────────────────

  private initCoat() {
    this.coatMask.width = Math.ceil(CASE_W * COAT_RES);
    this.coatMask.height = Math.ceil(CASE_H * COAT_RES);
    const cols = Math.ceil(CASE_W / COAT_CELL), rows = Math.ceil(CASE_H / COAT_CELL);
    this.coatCells = new Uint8Array(cols * rows);
    this.coatInside = new Uint8Array(cols * rows);
    this.coatTotal = 0;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const lx = -CASE_W / 2 + (c + 0.5) * COAT_CELL, ly = -CASE_H / 2 + (r + 0.5) * COAT_CELL;
        if (insideCase(lx, ly, 4) && !insideCamera(lx, ly)) {
          this.coatInside[r * cols + c] = 1;
          this.coatTotal++;
        }
      }
    this.coatCount = 0;
  }

  private enterCoat() {
    this.selected = -1;
    this.coatMode = true;
    this.initCoat();
    this.showToast('케이스를 손가락으로 쓱쓱 문질러요!');
    sfx.play('whoosh');
  }

  private exitCoat(cancel: boolean) {
    this.coatMode = false;
    this.coatPid = -1;
    sfx.setCoat(0);
    if (cancel) this.initCoat();
  }

  /** 코팅 후에 스티커를 바꾸면 코팅이 벗겨진다 */
  private uncoat() {
    if (!this.coated) return;
    this.coated = false;
    this.initCoat();
    this.showToast('스티커를 바꿔서 코팅이 벗겨졌어요');
  }

  /** 문지른 자리를 마스크에 칠하고 진행률을 올린다 */
  private coatStroke(x: number, y: number) {
    const lx = x - CASE_CX, ly = y - CASE_CY;
    const last = this.coatLast;
    this.coatLast = { x: lx, y: ly };
    const g = this.coatMask.getContext('2d')!;
    g.setTransform(COAT_RES, 0, 0, COAT_RES, (CASE_W / 2) * COAT_RES, (CASE_H / 2) * COAT_RES);
    g.strokeStyle = '#000';
    g.fillStyle = '#000';
    g.lineCap = 'round';
    g.lineWidth = COAT_BRUSH * 2;
    g.beginPath();
    if (last) {
      g.moveTo(last.x, last.y);
      g.lineTo(lx, ly);
      g.stroke();
    } else {
      g.arc(lx, ly, COAT_BRUSH, 0, Math.PI * 2);
      g.fill();
    }
    // 칸 표시
    const cols = Math.ceil(CASE_W / COAT_CELL);
    const from = last ?? { x: lx, y: ly };
    const len = Math.hypot(lx - from.x, ly - from.y);
    const steps = Math.max(1, Math.ceil(len / 6));
    let gained = 0;
    for (let i = 0; i <= steps; i++) {
      const sx = from.x + ((lx - from.x) * i) / steps, sy = from.y + ((ly - from.y) * i) / steps;
      const c0 = Math.floor((sx - COAT_BRUSH + CASE_W / 2) / COAT_CELL), c1 = Math.floor((sx + COAT_BRUSH + CASE_W / 2) / COAT_CELL);
      const r0 = Math.floor((sy - COAT_BRUSH + CASE_H / 2) / COAT_CELL), r1 = Math.floor((sy + COAT_BRUSH + CASE_H / 2) / COAT_CELL);
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          if (c < 0 || r < 0 || c >= cols) continue;
          const idx = r * cols + c;
          if (idx >= this.coatCells.length || !this.coatInside[idx] || this.coatCells[idx]) continue;
          const cx = -CASE_W / 2 + (c + 0.5) * COAT_CELL, cy = -CASE_H / 2 + (r + 0.5) * COAT_CELL;
          if (Math.hypot(cx - sx, cy - sy) < COAT_BRUSH * 0.9) {
            this.coatCells[idx] = 1;
            this.coatCount++;
            gained++;
          }
        }
    }
    if (last) this.coatSpeed = Math.min(1, this.coatSpeed + len / 60);
    this.coatTick += len;
    if (this.coatTick > 40) {
      this.coatTick = 0;
      haptics.selection();
    }
    if (gained || Math.random() < 0.3) {
      this.fx.emit('spark', x + rand(-14, 14), y + rand(-14, 14), { vy: rand(-40, -10), size: rand(3, 5), max: 0.5, color: ['#ffffff', '#fff3b0', '#ffd1e3', '#c9f2e6'][Math.floor(rand(0, 4))] });
    }
    if (this.coatProgress >= 0.92) this.finishCoat();
  }

  get coatProgress() {
    return this.coatTotal ? this.coatCount / this.coatTotal : 0;
  }

  private finishCoat() {
    this.exitCoat(false);
    this.coated = true;
    this.coatShine = 0;
    sfx.play('coatDone');
    haptics.success();
    this.caseBounce.kick(1.03, 0);
    for (let i = 0; i < 16; i++) {
      this.fx.emit('spark', CASE_CX + rand(-CASE_W / 2, CASE_W / 2), CASE_CY + rand(-CASE_H / 2, CASE_H / 2), { vy: rand(-30, 0), size: rand(4, 7), max: rand(0.5, 1), color: '#ffffff' });
    }
    this.showToast('반짝반짝 코팅 완료!');
  }

  // ── 그리기 ────────────────────────────────

  render(ctx: CanvasRenderingContext2D) {
    this.drawBackground(ctx);
    this.drawTop(ctx);
    this.drawSwatches(ctx);
    this.drawCase(ctx);
    this.buttons.render(ctx, this.time);
    this.drawDrawer(ctx);
    if (this.coatMode) this.drawCoatPanel(ctx);
    for (const g of this.ghosts) {
      const e = g.t * g.t;
      ctx.globalAlpha = 1 - g.t;
      drawSprite(ctx, sprite(g.id).art, g.x + (g.tx - g.x) * e, g.y + (g.ty - g.y) * e, g.size * (1 - g.t * 0.6), g.rot + g.t * 1.5);
      ctx.globalAlpha = 1;
    }
    this.drawFloating(ctx);
    this.fx.render(ctx);
    this.drawOverlay(ctx);
  }

  protected drawBackground(ctx: CanvasRenderingContext2D) {
    const pr = app.pixelRatio;
    if (!this.bg || this.bgRes !== pr) {
      // 데스크 매트 배경은 한 번만 그려 캐시
      this.bgRes = pr;
      const c = document.createElement('canvas');
      c.width = Math.round(W * pr);
      c.height = Math.round(H * pr);
      const g = c.getContext('2d')!;
      g.scale(pr, pr);
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#ffeef5');
      gr.addColorStop(1, '#fde3ee');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,0.65)';
      for (let y = 10; y < DRAWER_Y; y += 22)
        for (let x = (y / 22) % 2 ? 11 : 0; x < W; x += 22) {
          g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill();
        }
      this.bg = c;
    }
    ctx.drawImage(this.bg, 0, 0, W, H);
  }

  /** 상단: 안내 카드 (주문이 있는 모드에선 자식 클래스가 바꿔 그림) */
  protected drawTop(ctx: CanvasRenderingContext2D) {
    if (this.order) {
      this.drawOrderCard(ctx);
      return;
    }
    const hints = [
      '아래 시트에서 스티커를 잡고 쭈욱~ 떼어보세요',
      '케이스 위에 놓으면 톡! 하고 붙어요',
      '붙인 스티커를 꾹~ 눌렀다 떼면 뽁! 압착돼요',
      '들고 있을 때 두 번째 손가락으로 돌리고 키워요 (PC: 휠 / Shift+휠)',
      '마음껏 꾸며보세요! 시트로 끌어다 놓으면 떼어져요',
    ];
    card(ctx, 16, 16, W - 32, 62, 20, '#ffffff');
    wrapText(ctx, hints[Math.min(this.tut, 4)], W / 2, 28, W - 64, 19, 14.5, C.ink, 'center', 800);
  }

  private updateLive() {
    const j = judge(this.design(), this.order, 0);
    this.live = j.checks;
    // 새로 충족된 조건이 생기면 반짝 알림
    j.checks.forEach((c, i) => {
      if (c.ok && !this.liveOkPrev.has(i) && this.placed.length) {
        this.liveOkPrev.add(i);
        sfx.play('star', i, 0.02);
      } else if (!c.ok) this.liveOkPrev.delete(i);
    });
  }

  /** 상단 주문 카드: 손님 얼굴 + 주문 문구 + 조건 체크 칩 */
  private drawOrderCard(ctx: CanvasRenderingContext2D) {
    const o = this.order!;
    card(ctx, 12, 10, W - 24, 106, 22, '#ffffff');
    ctx.save();
    rr(ctx, 12, 10, 70, 106, 22);
    ctx.clip();
    ctx.fillStyle = '#ffeef5';
    ctx.fillRect(12, 10, 70, 106);
    drawCustomer(ctx, this.customer, 47, 56, 0.48, this.time, 'normal');
    ctx.restore();
    wrapText(ctx, '“' + o.text + '”', 92, 18, W - 118, 17, 13.5, C.ink, 'left', 800);
    // 조건 칩
    ctx.font = `800 11px sans-serif`;
    let x = 92, y = 76;
    const checks = this.live.length ? this.live : o.rules.map(() => ({ label: '', ok: false } as Check));
    checks.forEach((c, i) => {
      const label = (c.ok ? '✓ ' : '') + (c.label || '…') + (c.progress && !c.ok ? ` ${c.progress}` : '');
      ctx.font = `800 11px "Apple SD Gothic Neo", sans-serif`;
      const w = ctx.measureText(label).width + 16;
      if (x + w > W - 20) { x = 92; y += 21; }
      const col = c.ok ? C.mintDeep : '#f1e6ec';
      ctx.fillStyle = col;
      rr(ctx, x, y, w, 18, 9);
      ctx.fill();
      text(ctx, label, x + w / 2, y + 9.5, 11, c.ok ? '#fff' : C.inkSoft);
      x += w + 5;
      void i;
    });
  }

  protected swatchRects() {
    return this.ownedCases.slice(0, 8).map((id, i) => ({ id, x: 36, y: 186 + i * 44, r: 16 }));
  }

  private drawSwatches(ctx: CanvasRenderingContext2D) {
    for (const s of this.swatchRects()) {
      const d = caseDef(s.id);
      const sel = s.id === this.caseId;
      if (sel) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = C.pink; ctx.lineWidth = 2.5; ctx.stroke();
      }
      ctx.fillStyle = 'rgba(140,90,120,0.2)';
      ctx.beginPath(); ctx.arc(s.x, s.y + 2, s.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = d.base;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      if (d.pattern !== 'none') {
        ctx.fillStyle = d.pattern === 'gradient' ? d.accent : d.accent;
        ctx.beginPath(); ctx.arc(s.x + 5, s.y + 5, s.r * 0.45, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(140,90,120,0.25)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke();
    }
  }

  /** 케이스 + 붙은 스티커 */
  protected drawCase(ctx: CanvasRenderingContext2D) {
    const k = this.caseBounce.x;
    const pr = app.pixelRatio;
    ctx.save();
    ctx.translate(CASE_CX, CASE_CY);
    ctx.scale(k, k);
    ctx.translate(-CASE_CX, -CASE_CY);
    drawCaseBody(ctx, this.caseId, CASE_CX, CASE_CY, 1, pr);
    ctx.save();
    clipCase(ctx, CASE_CX, CASE_CY, 1);
    for (const pl of this.placed) this.drawPlacedLive(ctx, pl);
    this.drawCaseOverlayInClip(ctx);
    ctx.restore();
    drawCaseTop(ctx, this.caseId, CASE_CX, CASE_CY, 1, pr);
    // 선택 표시
    const sel = this.placed.find((q) => q.uid === this.selected);
    if (sel && !this.pressing) {
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -this.time * 20;
      ctx.strokeStyle = 'rgba(240,106,156,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(CASE_CX + sel.x, CASE_CY + sel.y, STICKER_SIZE * sel.scale * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /** 케이스 클립 안 추가 레이어 (코팅 등, 자식 클래스 확장용) */
  protected drawCaseOverlayInClip(ctx: CanvasRenderingContext2D) {
    if (this.coated) {
      drawCoat(ctx, CASE_CX, CASE_CY, 1, 1, this.coatShine);
      return;
    }
    if (!this.coatMode) return;
    // 코팅 중: 문지른 부분만 코팅 레이어가 보이도록 마스크 합성
    const pr = Math.min(app.pixelRatio, 1.5);
    const w = Math.ceil(CASE_W * pr), h = Math.ceil(CASE_H * pr);
    if (this.coatLayer.width !== w) { this.coatLayer.width = w; this.coatLayer.height = h; }
    const g = this.coatLayer.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    g.setTransform(pr, 0, 0, pr, 0, 0);
    drawCoat(g, CASE_W / 2, CASE_H / 2, 1, 1);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(0, 0, CASE_W, CASE_H);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(this.coatMask, 0, 0, w, h);
    ctx.drawImage(this.coatLayer, CASE_CX - CASE_W / 2, CASE_CY - CASE_H / 2, CASE_W, CASE_H);
    // 아직 안 칠한 곳 안내 (은은한 점선 테두리)
    ctx.save();
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -this.time * 30;
    ctx.strokeStyle = 'rgba(198,168,255,0.7)';
    ctx.lineWidth = 3;
    rr(ctx, CASE_CX - CASE_W / 2 + 6, CASE_CY - CASE_H / 2 + 6, CASE_W - 12, CASE_H - 12, 32);
    ctx.stroke();
    ctx.restore();
  }

  private drawPlacedLive(ctx: CanvasRenderingContext2D, pl: Placed) {
    const sp = sprite(pl.id);
    const press = pl.depth;
    const scale = pl.scale * pl.sq.x * (1 - press * 0.07);
    const size = STICKER_SIZE * scale;
    const x = CASE_CX + pl.x, y = CASE_CY + pl.y;
    // 압착 전엔 살짝 떠 있어 그림자가 크고, 누를수록·압착 후엔 납작
    const lift = pl.pressed ? 0 : 0.14 * (1 - press);
    drawShadow(ctx, pl.id, x, y, size, pl.rot, lift + Math.max(0, pl.sq.x - 1) * 2);
    if (pl.sheen >= 0) this.drawSheen(ctx, pl, x, y, size);
    else drawSprite(ctx, sp.art, x, y, size, pl.rot);
    // 압착 전 기포
    if (!pl.pressed) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(pl.rot);
      for (const b of pl.bubbles) {
        const bx = b.x * size, by = b.y * size, r = b.r * size * (1 - press * 0.5);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath(); ctx.ellipse(bx, by, r, r * 0.8, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(160,120,150,0.35)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath(); ctx.arc(bx - r * 0.35, by - r * 0.3, r * 0.3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  /** 압착 직후 반짝 띠가 스티커 위를 지나감 (실루엣 안에서만) */
  private drawSheen(ctx: CanvasRenderingContext2D, pl: Placed, x: number, y: number, size: number) {
    const pr = app.pixelRatio;
    const n = Math.ceil(size * pr);
    if (this.tmp.width < n) { this.tmp.width = n; this.tmp.height = n; }
    const g = this.tmp.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, n, n);
    g.drawImage(sprite(pl.id).art, 0, 0, n, n);
    g.globalCompositeOperation = 'source-atop';
    const t = pl.sheen;
    const bx = -n * 0.6 + t * n * 2.2;
    const gr = g.createLinearGradient(bx, 0, bx + n * 0.5, n * 0.5);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(pl.rot);
    ctx.drawImage(this.tmp, 0, 0, n, n, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  protected tabRects() {
    const owned = SHEETS.filter((s) => this.ownedSheets.includes(s.id));
    const w = Math.min(84, (SHEET.w - 4) / owned.length - 4);
    return owned.map((s, i) => ({ id: s.id, name: s.name, color: s.color, x: SHEET.x + 2 + i * (w + 4), y: DRAWER_Y + 10, w, h: 34 }));
  }

  /** 코팅 중 서랍 위 안내 패널 + 진행 바 */
  private drawCoatPanel(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = 'rgba(255,248,251,0.86)';
    rr(ctx, 0, DRAWER_Y, W, H - DRAWER_Y + 40, 28);
    ctx.fill();
    text(ctx, '쓱쓱 문질러서 반짝 코팅!', W / 2, DRAWER_Y + 70, 20, C.ink);
    text(ctx, '케이스 전체를 골고루 문질러 주세요', W / 2, DRAWER_Y + 100, 13, C.inkSoft, 'center', 700);
    const bw = 280, bx = W / 2 - bw / 2, by = DRAWER_Y + 130;
    card(ctx, bx, by, bw, 26, 13, '#f1e6ec', 'rgba(0,0,0,0)', 0);
    const pgs = Math.min(1, this.coatProgress / 0.92);
    if (pgs > 0) {
      const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      gr.addColorStop(0, '#ffc2d6');
      gr.addColorStop(0.5, '#d9c8ff');
      gr.addColorStop(1, '#b8f0e0');
      ctx.fillStyle = gr;
      rr(ctx, bx, by, Math.max(26, bw * pgs), 26, 13);
      ctx.fill();
    }
    text(ctx, Math.round(pgs * 100) + '%', W / 2, by + 13.5, 13, C.ink);
  }

  private drawDrawer(ctx: CanvasRenderingContext2D) {
    // 서랍 패널
    ctx.fillStyle = 'rgba(160,100,140,0.16)';
    rr(ctx, 0, DRAWER_Y - 6, W, H - DRAWER_Y + 40, 28);
    ctx.fill();
    ctx.fillStyle = '#fff8fb';
    rr(ctx, 0, DRAWER_Y, W, H - DRAWER_Y + 40, 28);
    ctx.fill();
    // 탭
    for (const t of this.tabRects()) {
      const on = t.id === this.sheetId;
      card(ctx, t.x, t.y + (on ? 0 : 3), t.w, t.h, 14, on ? t.color : '#f3e6ee', 'rgba(150,90,130,0.15)', on ? 3 : 2);
      text(ctx, t.name, t.x + t.w / 2, t.y + t.h / 2 + (on ? 1 : 4), 13.5, on ? '#fff' : C.inkSoft);
    }
    // 스티커 시트 (이형지)
    const sd = sheetDef(this.sheetId);
    card(ctx, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 20, '#ffffff', 'rgba(150,90,130,0.18)', 5);
    ctx.save();
    rr(ctx, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 20);
    ctx.clip();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = sd.color;
    ctx.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(200,160,190,0.18)';
    ctx.lineWidth = 1;
    for (let x = SHEET.x + 12; x < SHEET.x + SHEET.w; x += 14) {
      ctx.beginPath(); ctx.moveTo(x, SHEET.y); ctx.lineTo(x, SHEET.y + SHEET.h); ctx.stroke();
    }
    // 광택
    const gl = ctx.createLinearGradient(SHEET.x, SHEET.y, SHEET.x + SHEET.w, SHEET.y + SHEET.h);
    gl.addColorStop(0, 'rgba(255,255,255,0)');
    gl.addColorStop(0.45, 'rgba(255,255,255,0)');
    gl.addColorStop(0.5, 'rgba(255,255,255,0.5)');
    gl.addColorStop(0.56, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
    ctx.restore();
    text(ctx, sd.name + ' 시트', SHEET.x + SHEET.w - 14, SHEET.y + SHEET.h - 12, 10.5, 'rgba(155,134,160,0.75)', 'right', 700);

    for (const s of this.slots) this.drawSlot(ctx, s);
  }

  private drawSlot(ctx: CanvasRenderingContext2D, s: Slot) {
    const sp = sprite(s.id);
    // 칼선 자국 (떼어낸 자리)
    ctx.globalAlpha = 0.28;
    drawSprite(ctx, sp.back, s.x, s.y, SHEET_STICKER, 0);
    ctx.globalAlpha = 1;
    if (s.state === 'gone') return;
    const size = SHEET_STICKER * s.pop.x;
    if (s.d < 0.5) {
      drawSprite(ctx, sp.art, s.x, s.y, size, 0);
      return;
    }
    drawPeel(ctx, sp.art, sp.back, sp.shadow, s.x, s.y, size, s.ex, s.ey, s.ux, s.uy, s.d);
  }

  private drawFloating(ctx: CanvasRenderingContext2D) {
    const f = this.floating;
    if (!f) return;
    const lift = clamp(f.lift.x, 0, 1.3);
    const size = STICKER_SIZE * f.scale * (1 + 0.1 * lift);
    const rot = f.rot + f.tilt;
    drawShadow(ctx, f.id, f.x, f.y, size, rot, lift);
    drawSprite(ctx, sprite(f.id).art, f.x, f.y - lift * 3, size, rot);
    // 두 손가락 제스처 중: 회전 가이드
    if (this.gesture) {
      ctx.strokeStyle = 'rgba(240,106,156,0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(f.x, f.y, size * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  /** 토스트 등 최상단 */
  protected drawOverlay(ctx: CanvasRenderingContext2D) {
    if (this.order && !game.data.tutorialDone && !this.coatMode) {
      const hints = ['시트에서 스티커를 잡고 쭈욱~ 떼어보세요', '케이스 위에 놓으면 톡! 붙어요', '붙인 스티커를 꾹~ 눌렀다 떼면 뽁! 압착', '두 손가락으로 돌리고 키울 수 있어요', ''];
      const h = hints[Math.min(this.tut, 4)];
      if (h) {
        const a = 0.75 + 0.25 * Math.sin(this.time * 4);
        ctx.globalAlpha = a;
        card(ctx, W / 2 - 140, 551, 280, 22, 11, C.pinkDeep, 'rgba(0,0,0,0)', 0);
        text(ctx, h, W / 2, 562.5, 12, '#fff');
        ctx.globalAlpha = 1;
      }
      if (this.tut >= 4) {
        game.data.tutorialDone = true;
        game.save();
      }
    }
    if (this.toast) {
      const a = Math.min(1, this.toast.t * 3);
      ctx.globalAlpha = a;
      ctx.font = `800 14px sans-serif`;
      const w = 260;
      card(ctx, W / 2 - w / 2, 92, w, 34, 17, 'rgba(91,69,96,0.88)', 'rgba(0,0,0,0)', 0);
      text(ctx, this.toast.msg, W / 2, 109, 13.5, '#fff');
      ctx.globalAlpha = 1;
    }
  }

  /** 케이스 영역 비율 계산 등에 쓰는 크기 정보 */
  static caseRect() {
    return { x: CASE_CX - CASE_W / 2, y: CASE_CY - CASE_H / 2, w: CASE_W, h: CASE_H };
  }
}

// ── 도우미 ────────────────────────────────────

function toData(p: Placed): PlacedData {
  return { id: p.id, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, rot: Math.round(p.rot * 1000) / 1000, scale: Math.round(p.scale * 1000) / 1000, pressed: p.pressed };
}

function makePlaced(d: PlacedData): Placed {
  const uid = uidSeq++;
  // 기포 2~3개를 스티커 안쪽 무작위 위치에 (uid 시드로 고정)
  const r = seeded(uid * 7919);
  const bubbles: Placed['bubbles'] = [];
  for (let tries = 0; tries < 40 && bubbles.length < 2 + (uid % 2); tries++) {
    const bx = (r() - 0.5) * 0.6, by = (r() - 0.5) * 0.6;
    if (maskHit(d.id, bx, by)) bubbles.push({ x: bx, y: by, r: 0.035 + r() * 0.03 });
  }
  return { ...d, uid, sq: new Spring(1, 1, 520, 13), depth: 0, sheen: -1, bubbles };
}

/** 반평면으로 클립: (fx,fy)를 지나고 (ux,uy) 쪽을 남김 */
function clipHalf(ctx: CanvasRenderingContext2D, fx: number, fy: number, ux: number, uy: number) {
  const L = 400, px = -uy, py = ux;
  ctx.beginPath();
  ctx.moveTo(fx + px * L, fy + py * L);
  ctx.lineTo(fx + px * L + ux * L, fy + py * L + uy * L);
  ctx.lineTo(fx - px * L + ux * L, fy - py * L + uy * L);
  ctx.lineTo(fx - px * L, fy - py * L);
  ctx.closePath();
  ctx.clip();
}

/**
 * 스티커가 가장자리부터 말려 올라가는 그림.
 * 접는 선(fold) 기준으로 남은 부분은 그대로, 접힌 부분은 선에 대해 반사시켜 뒷면을 그린다.
 */
export function drawPeel(
  ctx: CanvasRenderingContext2D, art: HTMLCanvasElement, back: HTMLCanvasElement, shadow: HTMLCanvasElement,
  cx: number, cy: number, size: number, ex: number, ey: number, ux: number, uy: number, d: number,
) {
  const fx = ex + ux * d, fy = ey + uy * d;
  const h = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  // 1) 아직 붙어 있는 부분
  ctx.save();
  clipHalf(ctx, fx, fy, ux, uy);
  ctx.drawImage(art, -h, -h, size, size);
  ctx.restore();
  // 3) 접혀 넘어온 뒷면 (접는 선에 대한 반사 변환)
  const fu = fx * ux + fy * uy;
  ctx.save();
  ctx.transform(1 - 2 * ux * ux, -2 * ux * uy, -2 * ux * uy, 1 - 2 * uy * uy, 2 * fu * ux, 2 * fu * uy);
  clipHalf(ctx, fx, fy, -ux, -uy);
  // 들린 날개가 드리우는 그림자 (살짝 어긋나게)
  const ss = size * SHADOW_PAD;
  ctx.globalAlpha = Math.min(0.7, d / 18);
  ctx.drawImage(shadow, -ss / 2 - ux * 3, -ss / 2 - uy * 3, ss, ss);
  ctx.globalAlpha = 1;
  ctx.drawImage(back, -h, -h, size, size);
  ctx.restore();
  ctx.restore();
}

// ── 아이콘 ────────────────────────────────────

function iconUndo(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x + 1, y + 1, 8, Math.PI * 1.1, Math.PI * 0.6, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 7); ctx.lineTo(x - 7.5, y + 0.5); ctx.lineTo(x - 0.5, y - 2);
  ctx.stroke();
}

function iconTrash(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 6); ctx.lineTo(x + 9, y - 6);
  ctx.moveTo(x - 3, y - 9); ctx.lineTo(x + 3, y - 9);
  ctx.moveTo(x - 7, y - 6); ctx.lineTo(x - 5.5, y + 9); ctx.lineTo(x + 5.5, y + 9); ctx.lineTo(x + 7, y - 6);
  ctx.stroke();
}
