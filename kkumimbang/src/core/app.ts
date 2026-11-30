// 앱 뼈대: 캔버스 크기 맞춤, 게임 루프, 씬 전환, 포인터 입력 분배
import { clamp } from './math';
import { tickWarm } from '../assets/assets';
import { particleQuality } from './particles';

/** 논리 해상도 (모든 씬은 이 좌표계로 그린다) */
export const W = 390;
export const H = 844;

export interface Pointer {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  /** 누른 시각 (ms) */
  t0: number;
}

export interface Scene {
  enter?(params?: unknown): void;
  exit?(): void;
  update(dt: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  pointerDown?(p: Pointer): void;
  pointerMove?(p: Pointer): void;
  pointerUp?(p: Pointer, cancelled: boolean): void;
  wheel?(e: WheelEvent, x: number, y: number): void;
  key?(e: KeyboardEvent): void;
}

type SceneFactory = () => Scene;

class App {
  canvas!: HTMLCanvasElement;
  ctx!: CanvasRenderingContext2D;
  /** 캔버스 실제 픽셀 / 논리 픽셀 비율 (캐시 스프라이트 해상도 결정에 사용) */
  pixelRatio = 1;
  time = 0;
  private scenes = new Map<string, Scene>();
  private factories = new Map<string, SceneFactory>();
  current: Scene | null = null;
  currentName = '';
  private pointers = new Map<number, Pointer>();
  private fade = 0; // 0 = 없음, 전환 중엔 0→1→0
  private fadeDir = 0;
  private pending: { name: string; params?: unknown } | null = null;
  private firstGestureHandlers: Array<() => void> = [];
  private lastT = 0;
  /** 최근 프레임 시간 (성능 점검용) */
  frameMs = 16.7;
  /** 실제 update+render 에 걸린 시간 */
  workMs = 0;
  private slowTime = 0;
  private debug = /[?&]debug/.test(location.search);

  init(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D 미지원');
    this.ctx = ctx;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    this.bindInput();
    requestAnimationFrame((t) => this.frame(t));
  }

  /** 화면에 390x844 비율을 유지한 채 꽉 차게(contain) 맞춘다 */
  resize() {
    const wrap = this.canvas.parentElement!;
    const aw = wrap.clientWidth, ah = wrap.clientHeight;
    const s = Math.min(aw / W, ah / H);
    const cssW = Math.floor(W * s), cssH = Math.floor(H * s);
    // 저사양 기기 대비: 백버퍼 배율은 최대 2배로 제한
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.pixelRatio = this.canvas.width / W;
  }

  register(name: string, factory: SceneFactory) {
    this.factories.set(name, factory);
  }

  private getScene(name: string) {
    let s = this.scenes.get(name);
    if (!s) {
      const f = this.factories.get(name);
      if (!f) throw new Error('없는 씬: ' + name);
      s = f();
      this.scenes.set(name, s);
    }
    return s;
  }

  /** 씬 전환 (페이드). instant=true면 즉시 */
  go(name: string, params?: unknown, instant = false) {
    if (instant || !this.current) {
      this.switchTo(name, params);
      return;
    }
    this.pending = { name, params };
    this.fadeDir = 1;
  }

  private switchTo(name: string, params?: unknown) {
    this.current?.exit?.();
    this.pointers.clear();
    this.current = this.getScene(name);
    this.currentName = name;
    this.current.enter?.(params);
  }

  /** 첫 사용자 터치 시 실행 (iOS 오디오 잠금 해제용) */
  onFirstGesture(fn: () => void) {
    this.firstGestureHandlers.push(fn);
  }

  private toLogical(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  }

  private bindInput() {
    const c = this.canvas;
    const gesture = () => {
      const hs = this.firstGestureHandlers;
      this.firstGestureHandlers = [];
      hs.forEach((h) => h());
    };
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      gesture();
      try { c.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
      const { x, y } = this.toLogical(e);
      const p: Pointer = { id: e.pointerId, x, y, startX: x, startY: y, t0: performance.now() };
      this.pointers.set(e.pointerId, p);
      if (this.fadeDir === 0) this.current?.pointerDown?.(p);
    });
    c.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      e.preventDefault();
      const { x, y } = this.toLogical(e);
      p.x = x;
      p.y = y;
      if (this.fadeDir === 0) this.current?.pointerMove?.(p);
    });
    const up = (cancelled: boolean) => (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const { x, y } = this.toLogical(e);
      p.x = x;
      p.y = y;
      this.pointers.delete(e.pointerId);
      if (this.fadeDir === 0) this.current?.pointerUp?.(p, cancelled);
    };
    c.addEventListener('pointerup', up(false));
    c.addEventListener('pointercancel', up(true));
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const { x, y } = this.toLogical(e);
      this.current?.wheel?.(e, x, y);
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.current?.key?.(e));
    // iOS 사파리 핀치줌/더블탭 확대 방지
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  private frame(t: number) {
    requestAnimationFrame((tt) => this.frame(tt));
    const dt = clamp((t - (this.lastT || t)) / 1000, 0, 1 / 20);
    this.frameMs = this.frameMs * 0.95 + (t - (this.lastT || t)) * 0.05;
    this.lastT = t;
    this.time += dt;

    // 페이드 전환
    if (this.fadeDir !== 0) {
      this.fade += this.fadeDir * dt * 5;
      if (this.fadeDir > 0 && this.fade >= 1) {
        this.fade = 1;
        this.fadeDir = -1;
        if (this.pending) this.switchTo(this.pending.name, this.pending.params);
        this.pending = null;
      } else if (this.fadeDir < 0 && this.fade <= 0) {
        this.fade = 0;
        this.fadeDir = 0;
      }
    }

    tickWarm();
    const ctx = this.ctx;
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    const w0 = performance.now();
    if (this.current) {
      this.current.update(dt);
      this.current.render(ctx);
    }
    this.workMs = this.workMs * 0.9 + (performance.now() - w0) * 0.1;
    // 저사양 대응: 2초 이상 프레임이 밀리면 파티클 양을 절반으로
    if (this.frameMs > 24) this.slowTime += dt;
    else this.slowTime = Math.max(0, this.slowTime - dt * 0.5);
    if (this.slowTime > 2 && particleQuality.value > 0.5) {
      particleQuality.value = 0.5;
      console.info('[perf] 프레임 저하 감지 → 파티클 품질 낮춤');
    }
    if (this.debug) {
      ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, H - 22, 190, 22);
      ctx.fillStyle = '#7fffb0';
      ctx.font = '11px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${(1000 / this.frameMs).toFixed(0)}fps work ${this.workMs.toFixed(1)}ms q${particleQuality.value}`, 6, H - 11);
    }
    if (this.fade > 0) {
      ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
      ctx.globalAlpha = this.fade;
      ctx.fillStyle = '#fff4f8';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }
}

export const app = new App();
