// 진입점: 캔버스 스케일링, 멀티터치 입력, 게임 루프, 씬 전환
import { sfx } from './audio/sfx';
import { Screen } from './render/screen';
import type { Scene, SceneHost } from './scenes/scene';
import { TitleScene } from './scenes/TitleScene';
import { getSave, loadSave } from './storage/storage';
import type { Pt } from './ui/button';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const screen = new Screen(canvas);
let scene: Scene | null = null;

const host: SceneHost = {
  go(next) {
    scene?.exit?.();
    scene = next;
    next.enter?.();
  },
  pixelScale: () => canvas.width / 1080,
};

// ── 입력: 손가락마다 id로 구분 (두 손가락 확대 지원) ──
const toPt = (e: PointerEvent): Pt => screen.toLogical(e.clientX, e.clientY);
const active = new Set<number>();

canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock(); // iOS: 첫 터치 이후에만 소리 재생 가능
  active.add(e.pointerId);
  try { canvas.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
  scene?.pointerDown?.(toPt(e), e.pointerId);
  e.preventDefault();
});
canvas.addEventListener('pointermove', (e) => {
  if (!active.has(e.pointerId)) return;
  // getCoalescedEvents: 프레임 사이에 합쳐진 중간 좌표까지 받아 선이 매끄럽게
  const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
  const pts = events.length > 0 ? events.map(toPt) : [toPt(e)];
  scene?.pointerMove?.(toPt(e), pts, e.pointerId);
  e.preventDefault();
});
const end = (e: PointerEvent) => {
  if (!active.delete(e.pointerId)) return;
  scene?.pointerUp?.(toPt(e), e.pointerId);
};
canvas.addEventListener('pointerup', end);
canvas.addEventListener('pointercancel', end);
// iOS 사파리 길게 누르기 메뉴/확대 방지
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

// ── 게임 루프 ──
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); // 탭 전환 후 큰 dt 방지
  last = now;
  if (scene) {
    scene.update(dt);
    screen.begin();
    scene.render(screen.ctx);
  }
  requestAnimationFrame(frame);
}

void loadSave().then(() => {
  sfx.enabled = getSave().settings.sound;
  host.go(new TitleScene(host));
  requestAnimationFrame(frame);
});
