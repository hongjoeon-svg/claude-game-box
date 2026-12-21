// =====================================================================
//  노선 한 판 진행 (역 → 역). 화면(메뉴)·사운드·진동은 hooks 로 연결
// =====================================================================
import { CONFIG, kmh } from '../config';
import { LineRun, type LineSummary, type StationRecord } from '../core/run';
import type { Judgement, ScoreResult } from '../core/judge';
import { MOD_TAG, type LineDef } from '../data/lines';
import { STUMBLE_LINES } from '../data/text';
import type { OneButton } from '../input';
import { resultViewRange, updateCamera } from '../render/camera';
import { drawHud } from '../render/hud';
import { Fx } from '../render/fx';
import { drawScene } from '../render/scene';
import { THEMES, type Skin } from '../render/themes';
import type { View } from '../render/view';
import { StationPlay } from './stationPlay';

export interface SessionHooks {
  /** 새 역 진입 (안내 방송 차임) */
  onStationStart?(index: number, name: string): void;
  /** 열차가 멈춘 순간 */
  onStop?(j: Judgement): void;
  /** 문 열림 + 결과 표시 순간 */
  onResult?(rec: StationRecord, s: ScoreResult): void;
  /** 급정거 승객 */
  onStumble?(): void;
  /** 정지선 한참 지나침 → ATC 비상제동 */
  onEmergency?(): void;
  /** 실패: 광고 보고 다시 / 계속 선택 대기 (UI 가 retryStation() 또는 continueAfterFail() 호출) */
  onFailChoice?(canRetry: boolean, aborted: boolean): void;
  /** 노선 끝 (완주 또는 운행 중지) */
  onLineEnd?(summary: LineSummary): void;
}

type State = 'play' | 'failChoice' | 'fading' | 'ended';

export class GameSession {
  readonly run: LineRun;
  play: StationPlay;
  state: State = 'play';
  paused = false;
  private readonly hooks: SessionHooks;
  private skin: Skin;
  private fade = 1;
  private bannerT = 0;
  private resultT = 0;
  private shakeT = 0;
  private odometerBase = 0;
  private comboBeforeStation = 0;
  private retriedIndex = new Set<number>();
  private pressedOnce = false;
  private afterFade: (() => void) | null = null;
  private fx = new Fx();
  private pendingBurst = false;

  constructor(line: LineDef, skin: Skin, hooks: SessionHooks, seed = Date.now()) {
    this.run = new LineRun(line, seed);
    this.skin = skin;
    this.hooks = hooks;
    this.play = this.newPlay();
    this.hooks.onStationStart?.(0, this.run.station.name);
  }

  private newPlay(): StationPlay {
    this.comboBeforeStation = this.run.combo;
    this.bannerT = 0;
    this.resultT = 0;
    this.shakeT = 0;
    return new StationPlay(this.run.setupFor(), this.run.combo);
  }

  /** 첫 입력 전까지 "꾹 누르세요" 안내 */
  notePress(): void {
    this.pressedOnce = true;
    if (this.state === 'play' && this.play.showingResult) this.play.skip();
  }

  private lastDt = 0;

  update(dt: number, input: OneButton, view: View): void {
    this.lastDt = this.paused ? 0 : dt;
    if (this.paused) return;
    const p = this.play;
    this.bannerT += dt;
    if (this.state === 'play') {
      const braking = input.down && p.phase === 'run';
      const [l, r] = resultViewRange(view);
      const ev = p.update(dt, braking, l, r);
      if (ev === 'stopped') this.hooks.onStop?.(p.judgement!);
      if (ev === 'emergency') this.hooks.onEmergency?.();
      if (ev === 'stumble') {
        this.shakeT = CONFIG.modifiers.stumbleShakeSec;
        p.bubbles.push({ x: p.train.x - 12, h: 4.4, text: STUMBLE_LINES[Math.floor(Math.random() * STUMBLE_LINES.length)], t: 0, life: 1.3 });
        this.hooks.onStumble?.();
      }
      if (ev === 'result') {
        const rec = this.run.record(p.judgement!, p.score!);
        this.resultT = 0;
        if (rec.grade === 'kal') this.pendingBurst = true;
        this.hooks.onResult?.(rec, p.score!);
      }
      if (p.showingResult) this.resultT += dt;
      if (p.readyToAdvance) {
        if (p.judgement!.grade === 'fail') {
          this.state = 'failChoice';
          const canRetry = !this.retriedIndex.has(this.run.index);
          this.hooks.onFailChoice?.(canRetry, this.run.aborted);
        } else {
          this.goNext();
        }
      }
    } else if (this.state === 'failChoice') {
      // 결과 화면 유지 (승객 애니메이션은 계속)
      p.update(dt, false, 0, 0);
      this.resultT += dt;
    }

    if (this.state === 'fading') {
      this.fade = Math.min(1, this.fade + dt / CONFIG.timing.fade);
      if (this.fade >= 1 && this.afterFade) {
        const fn = this.afterFade;
        this.afterFade = null;
        fn();
      }
    } else {
      this.fade = Math.max(0, this.fade - dt / CONFIG.timing.fade);
    }
    this.shakeT = Math.max(0, this.shakeT - dt);
    this.fx.update(dt);
  }

  /** 지금까지 달린 거리 (효과음 레일 이음매용) */
  get odometer(): number {
    return this.odometerBase + this.play.odometer;
  }

  private fadeThen(fn: () => void): void {
    this.state = 'fading';
    this.afterFade = fn;
  }

  private goNext(): void {
    this.fadeThen(() => {
      this.odometerBase += this.play.odometer;
      this.run.advance();
      if (this.run.finished) {
        this.state = 'ended';
        this.hooks.onLineEnd?.(this.run.summary());
        return;
      }
      this.play = this.newPlay();
      this.state = 'play';
      this.hooks.onStationStart?.(this.run.index, this.run.station.name);
    });
  }

  /** 광고 시청 완료 후: 같은 역 다시 */
  retryStation(): void {
    if (this.state !== 'failChoice') return;
    this.retriedIndex.add(this.run.index);
    this.run.undoLastFail(this.comboBeforeStation);
    this.fadeThen(() => {
      this.odometerBase += this.play.odometer;
      this.play = this.newPlay();
      this.state = 'play';
      this.hooks.onStationStart?.(this.run.index, this.run.station.name);
    });
  }

  /** 실패 그대로 다음 역 (또는 운행 중지) */
  continueAfterFail(): void {
    if (this.state !== 'failChoice') return;
    if (this.run.aborted) {
      this.fadeThen(() => {
        this.state = 'ended';
        this.hooks.onLineEnd?.(this.run.summary());
      });
      return;
    }
    this.goNext();
  }

  render(ctx: CanvasRenderingContext2D, view: View): void {
    const p = this.play;
    const line = this.run.line;
    const def = this.run.station;
    const focus = p.phase === 'run' ? 0 : Math.min(1, p.stoppedFor / 0.6);
    updateCamera(view, p.train.x, this.lastDt, focus);
    // 흔들림: 정차 반동 + 급정거 승객
    const sh = this.shakeT > 0 ? (this.shakeT / CONFIG.modifiers.stumbleShakeSec) * CONFIG.modifiers.stumbleShakePx : 0;
    view.shakeX = Math.sin(p.time * 28) * p.jolt * view.ppm + (Math.random() - 0.5) * 2 * sh;
    view.shakeY = (Math.random() - 0.5) * 2 * sh * 0.6;

    const theme = THEMES[line.scenery];
    drawScene(ctx, view, {
      time: p.time,
      theme,
      lineColor: line.color,
      skin: this.skin,
      trainX: p.train.x,
      trainV: p.train.v,
      brake: p.train.brake,
      doorOpen: p.doorOpen,
      crowd: p.setup.crowd,
      rain: p.setup.rain ? 1 : 0,
      shortPlatform: p.setup.shortPlatform,
      stationName: def ? def.name : '',
      nextName: this.run.nextStationName,
      lineName: line.name,
      showStation: true,
      people: p.people,
      bubbles: p.bubbles,
      stumble: p.stumble,
      odometer: this.odometerBase + p.odometer,
    });
    view.shakeX = 0;
    view.shakeY = 0;

    const tags = def ? def.mods.map((m) => MOD_TAG[m]).filter(Boolean) : [];
    const bannerDur = CONFIG.timing.banner;
    const bannerAlpha = this.bannerT < bannerDur ? Math.min(1, this.bannerT * 5, (bannerDur - this.bannerT) * 3) : 0;
    const shownResult = p.showingResult || this.state === 'failChoice';
    drawHud(ctx, view, {
      speedKmh: kmh(p.train.v),
      maxKmh: Math.max(80, Math.ceil(p.setup.speedKmh / 20) * 20 + 20),
      brake: p.train.brake,
      remaining: p.remaining,
      progress: p.progress,
      showHint: !this.pressedOnce && this.run.index === 0 && p.phase === 'run',
      lineName: line.name,
      lineColor: line.color,
      stationName: def ? def.name : '',
      stationIndex: Math.min(this.run.index, this.run.stationCount - 1),
      stationCount: this.run.stationCount,
      score: this.run.score,
      combo: this.run.combo,
      tags,
      tolScale: p.setup.tolScale,
      time: p.time,
      banner: p.emergency && p.phase === 'run'
        ? { text: '🚨 ATC 비상제동', sub: '정지선을 한참 지나쳤어요', alpha: 1 }
        : bannerAlpha > 0 && p.phase === 'run'
          ? {
              text: `이번 역은 ${def.name}`,
              sub: tags.length ? tags.join('   ') : `${p.setup.speedKmh}km/h 진입 · 정지선에 딱!`,
              alpha: bannerAlpha,
            }
          : null,
      result: shownResult && p.judgement && p.score ? { j: p.judgement, s: p.score, t: this.resultT } : null,
      fails: this.run.fails,
      maxFails: CONFIG.run.maxFails,
    });

    if (this.pendingBurst) {
      this.pendingBurst = false;
      this.fx.burst(view.W / 2, view.insets.top + view.H * 0.27, 90);
    }
    this.fx.draw(ctx, view.W, view.H);

    if (this.fade > 0) {
      ctx.fillStyle = `rgba(8,10,14,${this.fade})`;
      ctx.fillRect(0, 0, view.W, view.H);
    }
  }
}
