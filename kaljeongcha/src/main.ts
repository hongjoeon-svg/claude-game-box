// =====================================================================
//  2단계: 판정 + 역 1개 루프
//  화면을 누르고 있으면 브레이크 → 정차 → 오차 판정·점수·콤보 → 문 열림·승객 반응 → 다음 판
// =====================================================================
import './style.css';
import { CONFIG, kmh, tuning } from './config';
import { predictStopX } from './core/train';
import { StationPlay, type StationSetup } from './game/stationPlay';
import { OneButton } from './input';
import { resultViewRange, updateCamera } from './render/camera';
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

let seed = 1;
function testSetup(): StationSetup {
  return {
    speedKmh: tuning.testSpeedKmh, brakeMult: 1, massMult: 1, tolScale: 1,
    rain: false, crowd: false, shortPlatform: false, stumbleAtM: null, seed: seed++,
  };
}

let score = 0;
let combo = 0;
let play = new StationPlay(testSetup(), combo);
let pressedOnce = false;
let resultT = 0;
let fade = 0; // 0~1 암전
let advancing = false;

function restart(): void {
  play = new StationPlay(testSetup(), combo);
  updateCamera(view, play.train.x, 0);
  resultT = 0;
}

input.onPress = () => {
  pressedOnce = true;
  if (play.showingResult) play.skip();
};

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const braking = input.down && play.phase === 'run';
  const [viewLeft, viewRight] = resultViewRange(view);
  const ev = play.update(dt, braking, viewLeft, viewRight);
  if (ev === 'result') {
    score += play.score!.points;
    combo = play.score!.combo;
    resultT = 0;
  }
  if (play.showingResult) resultT += dt;

  // 다음 판으로 (암전 → 새 역)
  if (play.readyToAdvance && !advancing) advancing = true;
  if (advancing) {
    fade = Math.min(1, fade + dt / CONFIG.timing.fade);
    if (fade >= 1) {
      advancing = false;
      restart();
    }
  } else fade = Math.max(0, fade - dt / CONFIG.timing.fade);

  updateCamera(view, play.train.x, dt, Math.min(1, play.phase === 'run' ? 0 : play.stoppedFor / 0.6));
  view.shakeX = Math.sin(play.time * 28) * play.jolt * view.ppm;

  const scene: SceneState = {
    time: play.time,
    theme: THEMES.city,
    lineColor: '#2bb673',
    skin: skinById('basic'),
    trainX: play.train.x,
    trainV: play.train.v,
    brake: play.train.brake,
    doorOpen: play.doorOpen,
    crowd: play.setup.crowd,
    rain: play.setup.rain ? 1 : 0,
    shortPlatform: play.setup.shortPlatform,
    stationName: '시험역',
    nextName: '시험역',
    lineName: '시운전',
    showStation: true,
    people: play.people,
    bubbles: play.bubbles,
    stumble: play.stumble,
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
    stationName: '2단계 · 판정 시험',
    stationIndex: 0,
    stationCount: 1,
    score,
    combo,
    tags: [],
    tolScale: play.setup.tolScale,
    time: play.time,
    banner: null,
    result: play.showingResult && play.judgement && play.score ? { j: play.judgement, s: play.score, t: resultT } : null,
  });
  if (fade > 0) {
    ctx.fillStyle = `rgba(8,10,14,${fade})`;
    ctx.fillRect(0, 0, view.W, view.H);
  }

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
(window as unknown as { CONFIG: typeof CONFIG }).CONFIG = CONFIG;
