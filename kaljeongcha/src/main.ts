// =====================================================================
//  3단계: 노선/역 구조 + 변수 (비·만원·짧은 승강장·급정거 승객)
//  ?line=loop | river | airport 로 노선 선택. 노선 끝나면 탭 → 다음 노선
// =====================================================================
import './style.css';
import { CONFIG, kmh } from './config';
import { predictStopX } from './core/train';
import type { LineSummary } from './core/run';
import { GRADE_EMOJI } from './core/judge';
import { LINES, lineById } from './data/lines';
import { GameSession } from './game/session';
import { OneButton } from './input';
import { FONT } from './render/hud';
import { skinById } from './render/themes';
import { readInsets, type View } from './render/view';
import { DebugPanel } from './ui/debug';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;
const ui = document.getElementById('ui') as HTMLDivElement;
const input = new OneButton(canvas);
const params = new URLSearchParams(location.search);
const debug = params.has('debug') ? new DebugPanel(ui, () => start(session.run.line.id)) : null;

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

let summary: LineSummary | null = null;
let session: GameSession;

function start(lineId: string): void {
  summary = null;
  session = new GameSession(lineById(lineId), skinById('basic'), {
    // 4단계에서 버튼 UI 로 바뀜: 지금은 1초 뒤 자동 진행
    onFailChoice: () => setTimeout(() => session.continueAfterFail(), 1000),
    onLineEnd: (s) => (summary = s),
  });
}
start(params.get('line') ?? 'loop');

input.onPress = () => {
  session.notePress();
  if (summary) {
    const i = LINES.findIndex((l) => l.id === summary!.lineId);
    start(LINES[(i + 1) % LINES.length].id);
  }
};

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  session.update(dt, input, view);
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  session.render(ctx, view);
  if (summary) drawSummary(summary);

  if (debug) {
    const p = session.play;
    const pred = predictStopX(p.train, p.params);
    debug.setInfo(
      `속도 ${kmh(p.train.v).toFixed(1)} km/h\n브레이크 ${(p.train.brake * 100).toFixed(0)}%\n` +
        `감속 ${p.train.decel.toFixed(2)} m/s²\n남은 ${p.remaining.toFixed(2)} m\n` +
        `유지 시 정차 ${isFinite(pred) ? (pred * 100).toFixed(0) + 'cm' : '—'}\n시작 거리 ${(-p.startX).toFixed(0)} m`,
    );
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function drawSummary(s: LineSummary): void {
  ctx.fillStyle = 'rgba(10,12,18,0.92)';
  ctx.fillRect(0, 0, view.W, view.H);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 26px ' + FONT;
  ctx.fillText(`${lineById(s.lineId).name} ${s.completed ? '완주!' : '운행 중지'}`, view.W / 2, view.H * 0.3);
  ctx.font = '700 18px ' + FONT;
  ctx.fillText(`평균 오차 ${s.avgCm}cm · 칼정차 ${s.kalCount}회 · ${s.score.toLocaleString()}점`, view.W / 2, view.H * 0.38);
  ctx.font = '28px ' + FONT;
  ctx.fillText(s.stations.map((r) => GRADE_EMOJI[r.grade]).join(''), view.W / 2, view.H * 0.46);
  ctx.font = '900 34px ' + FONT;
  ctx.fillStyle = '#ffd400';
  ctx.fillText('★'.repeat(s.stars) + '☆'.repeat(3 - s.stars), view.W / 2, view.H * 0.54);
  ctx.font = '700 15px ' + FONT;
  ctx.fillStyle = '#9aa5b5';
  ctx.fillText('탭 → 다음 노선', view.W / 2, view.H * 0.64);
}

(window as unknown as { __kal: unknown }).__kal = { get play() { return session.play; }, get session() { return session; } };
(window as unknown as { CONFIG: typeof CONFIG }).CONFIG = CONFIG;
