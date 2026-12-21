// =====================================================================
//  1단계 프로토타입: 열차 물리(속도·감속·관성)만 — 손맛 확인용
//  화면을 누르고 있으면 브레이크. 정차하면 오차 표시 → 탭해서 다시
// =====================================================================
import './style.css';
import { CONFIG, kmh, tuning } from './config';
import { predictStopX } from './core/train';
import { StationPlay } from './game/stationPlay';
import { OneButton } from './input';
import { updateCamera } from './render/camera';
import { drawHud } from './render/hud';
import { drawScene, type SceneState } from './render/scene';
import { THEMES, skinById } from './render/themes';
import { readInsets, type View } from './render/view';
import { DebugPanel } from './ui/debug';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;
const ui = document.getElementById('ui') as HTMLDivElement;
const input = new OneButton(canvas);
const debug = new URLSearchParams(location.search).has('debug') ? new DebugPanel(ui, () => restart()) : null;

const view: View = {
  W: 390, H: 844, dpr: 1, insets: { top: 0, right: 0, bottom: 0, left: 0 },
  ppm: 20, camX: 0, anchorX: 0, railY: 0, shakeX: 0, shakeY: 0,
};

function resize(): void {
  const r = canvas.getBoundingClientRect();
  view.W = r.width;
  view.H = r.height;
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.insets = readInsets();
  canvas.width = Math.round(view.W * view.dpr);
  canvas.height = Math.round(view.H * view.dpr);
}
window.addEventListener('resize', resize);
resize();

let play = new StationPlay({ speedKmh: tuning.testSpeedKmh, brakeMult: 1, massMult: 1 });
let pressedOnce = false;

function restart(): void {
  play = new StationPlay({ speedKmh: tuning.testSpeedKmh, brakeMult: 1, massMult: 1 });
  updateCamera(view, play.train.x, 0);
}

input.onPress = () => {
  pressedOnce = true;
  if (play.phase === 'stopped' && play.stoppedFor > 0.8) restart();
};

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const braking = input.down && play.phase === 'run';
  play.update(dt, braking);
  if (play.phase === 'stopped') play.doorOpen = Math.min(1, Math.max(0, (play.stoppedFor - 0.4) * 2));
  updateCamera(view, play.train.x, dt);

  const err = play.train.x * 100; // cm, 양수 = 지나침
  const scene: SceneState = {
    time: play.time,
    theme: THEMES.city,
    lineColor: '#2bb673',
    skin: skinById('basic'),
    trainX: play.train.x,
    trainV: play.train.v,
    brake: play.train.brake,
    doorOpen: play.doorOpen,
    crowd: false,
    rain: 0,
    shortPlatform: false,
    stationName: '시험역',
    nextName: '시험역',
    lineName: '시운전',
    showStation: true,
    people: play.people,
    bubbles: play.bubbles,
    stumble: 0,
    odometer: play.odometer,
  };

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  drawScene(ctx, view, scene);
  drawHud(ctx, view, {
    speedKmh: kmh(play.train.v),
    maxKmh: 120,
    brake: play.train.brake,
    remaining: play.remaining,
    progress: play.progress,
    showHint: !pressedOnce,
    lineName: '시운전',
    lineColor: '#2bb673',
    stationName: '1단계 · 물리 시험',
    stationIndex: 0,
    stationCount: 1,
    score: 0,
    combo: 0,
    tags: [],
    tolScale: 1,
    time: play.time,
    banner:
      play.phase === 'stopped'
        ? {
            text: `${Math.abs(err) < 1 ? '0' : Math.round(Math.abs(err))}cm ${err > 0 ? '지나침' : err < 0 ? '못 미침' : ''}`,
            sub: play.stoppedFor > 0.8 ? '탭해서 다시' : '정차!',
            alpha: Math.min(1, play.stoppedFor * 4),
          }
        : null,
  });

  if (debug) {
    const pred = predictStopX(play.train, play.params);
    debug.setInfo(
      `속도 ${kmh(play.train.v).toFixed(1)} km/h\n` +
        `브레이크 ${(play.train.brake * 100).toFixed(0)}%\n` +
        `감속 ${play.train.decel.toFixed(2)} m/s²\n` +
        `남은 ${play.remaining.toFixed(2)} m\n` +
        `지금 유지 시 정차 ${isFinite(pred) ? (pred * 100).toFixed(0) + 'cm' : '—'}\n` +
        `시작 거리 ${(-play.startX).toFixed(0)} m`,
    );
  }
  requestAnimationFrame(frame);
}
updateCamera(view, play.train.x, 0);
requestAnimationFrame(frame);

// 콘솔/자동 테스트에서 상태 확인용
(window as unknown as { __kal: unknown }).__kal = { get play() { return play; } };
// 콘솔에서 바로 확인할 수 있게
(window as unknown as { CONFIG: typeof CONFIG }).CONFIG = CONFIG;
