// 공통 리듬 씬: 시계 · 판정 · 입력(탭/홀드) · 일시정지 · 결과 이동.
// 화면은 채보의 "view"로 고른 StageView가 그린다.
// 판정은 전부 오디오 시계(곡 시간) 기준. 입력 시각은 DOM 이벤트의 timeStamp.

import Phaser from 'phaser';
import { SongPlayer } from '../audio/SongPlayer';
import { COLORS, DEBUG, GAME_H, GAME_W } from '../config';
import { haptics } from '../platform/haptics';
import { safeInsets, type Insets } from '../platform/safeArea';
import { eventPerfTime } from '../platform/tapInput';
import { beatToSec, judgePoints, releasePairs, type Chart, type JudgePoint } from '../rhythm/chart';
import { getChart } from '../rhythm/charts';
import { Judge } from '../rhythm/Judge';
import { progress } from '../progress/save';
import { DIFFICULTIES, DIFFICULTY_LABEL, DIFFICULTY_WINDOWS, type Difficulty } from '../settings';
import { settings, updateSettings } from '../settingsStore';
import { practiceChart, tutorialFor } from '../stage/tutorials';
import { clock, debugInfo, engine, taps } from '../services';
import type { StageView } from '../stage/StageView';
import { viewDef } from '../stage/views';
import { button, fmtMs, setButtonLabel, setupCamera, text, toDesign } from '../ui/ui';
import type { ResultData } from './ResultScene';

type State = 'card' | 'loading' | 'playing' | 'paused' | 'ending' | 'result';

export interface StageData {
  /** 플레이할 채보 (없으면 결재 도장) */
  chart?: Chart;
  /** 결과 화면에서 "메뉴/편집으로"가 돌아갈 씬 */
  returnTo?: string;
  /** 연습 중이면 원래 채보 (chart는 연습 채보) */
  practiceOf?: Chart;
  /** 시작 카드 없이 바로 (다시 하기·본게임 시작) */
  skipCard?: boolean;
}

const KEYS = new Set(['Space', 'KeyF', 'KeyJ', 'Enter']);
/** ?autoplay: 자동 연주 (화면 확인·스크린샷용) */
const AUTOPLAY = new URLSearchParams(location.search).has('autoplay');

export class RhythmStageScene extends Phaser.Scene {
  private chart!: Chart;
  private judge!: Judge;
  private points: JudgePoint[] = [];
  private times: number[] = [];
  private player!: SongPlayer;
  private view!: StageView;
  private state: State = 'loading';
  private returnTo = 'Menu';
  private data0: StageData = {};
  private releaseOf: number[] = [];
  private loaded!: Promise<void>;
  private difficulty: Difficulty = 'normal';
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private endTime = 0;
  private downs = new Set<number | string>();
  private autoNext = 0;

  private popup!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private progress!: Phaser.GameObjects.Rectangle;
  private combo = 0;

  constructor() {
    super('Stage');
  }

  init(data: StageData): void {
    this.data0 = { ...data };
    this.chart = data?.chart ?? getChart('stamp');
    this.returnTo = data?.returnTo ?? 'Menu';
  }

  create(): void {
    setupCamera(this);
    this.state = 'loading';
    this.combo = 0;
    this.autoNext = 0;
    this.downs.clear();

    this.points = judgePoints(this.chart);
    this.times = this.points.map((p) => p.time);
    const releaseOf = releasePairs(this.points);
    this.releaseOf = releaseOf;
    this.setDifficulty(settings().difficulty);
    this.endTime = beatToSec(this.chart, this.chart.lengthBeats);
    this.insets = safeInsets(this.game.canvas);
    debugInfo.scene = `Stage:${this.chart.view}`;
    debugInfo.bpm = this.chart.bpm;

    this.view = viewDef(this.chart.view).create();
    this.view.init({
      scene: this,
      chart: this.chart,
      points: this.points,
      releaseOf,
      spb: 60 / this.chart.bpm,
      top: this.insets.top,
      bottom: this.insets.bottom,
      audio: engine.ctx,
      sfx: engine.sfx,
    });
    this.buildHud();

    this.player = new SongPlayer(engine, clock);
    this.player.setExtraEvents(this.view.cues());
    this.loaded = this.player.load(this.chart);
    this.loaded.catch(() => {}); // 에러는 begin()에서 보여 준다

    const offTap = taps().on((perf, x, y, id) => this.onDown(perf, x, y, id));
    const offUp = taps().onRelease((perf, id) => this.onUp(perf, id));
    const onKeyDown = (e: KeyboardEvent) => {
      if (!KEYS.has(e.code) || e.repeat) return;
      e.preventDefault();
      if (e.code === 'Enter') return;
      this.onDown(eventPerfTime(e), -1, -1, 'key:' + e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Escape') this.pause();
      if (KEYS.has(e.code)) this.onUp(eventPerfTime(e), 'key:' + e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    const onVis = () => {
      if (document.hidden) this.pause();
    };
    document.addEventListener('visibilitychange', onVis);
    const offState = engine.onStateChange((s) => {
      // iOS 전화·알림 등으로 오디오가 끊긴 경우
      if (s !== 'running' && !engine.userPaused && this.state === 'playing') this.pause();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offTap();
      offUp();
      offState();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVis);
      this.player.stop();
      engine.userPaused = false;
    });

    if (DEBUG || new URLSearchParams(location.search).has('test')) {
      const ob = (window as unknown as { __ob?: Record<string, unknown> }).__ob;
      if (ob) Object.assign(ob, { judge: this.judge, times: this.times, points: this.points, stage: this, card: null, practiceDone: null });
    }

    const card = settings().showCard && !this.data0.skipCard && !this.data0.practiceOf && this.returnTo !== 'Editor' && !AUTOPLAY;
    if (card) this.showCard();
    else this.begin();
  }

  private setDifficulty(d: Difficulty): void {
    this.difficulty = d;
    this.judge = new Judge(this.times, DIFFICULTY_WINDOWS[d], this.releaseOf);
    const ob = (window as unknown as { __ob?: Record<string, unknown> }).__ob;
    if (ob && ob.stage === this) ob.judge = this.judge;
  }

  /** 음악이 준비되면 재생 시작 */
  private begin(): void {
    this.state = 'loading';
    const loading = text(this, GAME_W / 2, GAME_H / 2, '음악 불러오는 중…', 18, { color: COLORS.sub }).setDepth(150).setAlpha(0);
    this.time.delayedCall(250, () => loading.active && loading.setAlpha(1)); // 금방 끝나면 안 보이게
    this.loaded
      .then(() => {
        if (!this.scene.isActive()) return;
        loading.destroy();
        this.player.play(0, 1, 0.6);
        this.state = 'playing';
      })
      .catch((e: Error) => {
        loading.setAlpha(1).setText(`${e.message}`).setColor(COLORS.accentCss).setWordWrapWidth(340);
        button(this, GAME_W / 2, 780, 200, 52, '돌아가기', () => this.leave(), { size: 16 }).setDepth(150);
      });
  }

  // ───────── 시작 카드 (규칙 설명 · 연습 · 난이도) ─────────
  private showCard(): void {
    this.state = 'card';
    const cx = GAME_W / 2;
    const tut = tutorialFor(this.chart.view);
    const firstTime = !progress().best[this.chart.id];
    const c = this.add.container(0, 0).setDepth(180);
    c.add(this.add.rectangle(cx, GAME_H / 2, GAME_W, GAME_H, 0x10141f, 0.72).setInteractive());
    const lines = tut.howto.map((l) => `▸ ${l}`).join('\n');
    const body = text(this, 46, 0, lines, 15, { color: COLORS.ink, origin: [0, 0], wrap: GAME_W - 92, bold: false, lineSpacing: 8, align: 'left' });
    const bh = body.height;
    const h = bh + 244;
    const top = GAME_H / 2 - h / 2 - 20;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRoundedRect(24, top + 6, GAME_W - 48, h, 18);
    g.fillStyle(COLORS.paper, 1).fillRoundedRect(24, top, GAME_W - 48, h, 18);
    g.fillStyle(COLORS.accent, 1).fillRoundedRect(24, top, GAME_W - 48, 10, { tl: 18, tr: 18, bl: 0, br: 0 });
    c.add(g);
    c.add(text(this, cx, top + 34, this.chart.view === 'remix' ? '승진 시험' : '오늘의 업무', 13, { color: '#7a7365', bold: false }));
    c.add(text(this, cx, top + 64, this.chart.title, 28, { color: COLORS.ink }));
    body.setY(top + 96);
    c.add(body);

    // 난이도 (탭하면 바뀜)
    const dy = top + 96 + bh + 32;
    const chip = button(this, cx, dy, 200, 34, '', () => {
      const i = DIFFICULTIES.indexOf(this.difficulty);
      const d = DIFFICULTIES[(i + 1) % DIFFICULTIES.length];
      updateSettings({ difficulty: d });
      this.setDifficulty(d);
      setChip();
    }, { size: 14, fill: 0x3d4766 });
    const setChip = () => setButtonLabel(chip, `난이도: ${DIFFICULTY_LABEL[this.difficulty]}  ⟳`);
    setChip();
    c.add(chip);

    const by = top + 96 + bh + 110;
    const go = () => {
      c.destroy(true);
      this.begin();
    };
    const spots: Record<string, { x: number; y: number } | null> = { start: null, practice: null };
    if (tut.practice) {
      const spec = tut.practice;
      const px = cx - 78;
      c.add(
        button(this, px, by, 140, 54, '연습하기', () => {
          this.scene.restart({ chart: practiceChart(this.chart, spec), practiceOf: this.chart, returnTo: this.returnTo } satisfies StageData);
        }, { fill: firstTime ? 0xb8743a : COLORS.panel, size: 17 }),
      );
      if (firstTime) c.add(text(this, px, by - 40, '처음이면 추천!', 12, { color: '#b8743a' }));
      c.add(button(this, cx + 78, by, 140, 54, '시작 ▶', go, { fill: COLORS.accent, size: 18 }));
      spots.practice = { x: px, y: by };
      spots.start = { x: cx + 78, y: by };
    } else {
      c.add(button(this, cx, by, 220, 54, '시작 ▶', go, { fill: COLORS.accent, size: 18 }));
      spots.start = { x: cx, y: by };
    }
    const back = text(this, cx, top + h + 30, '메뉴로', 14, { color: COLORS.sub, bold: false });
    back.setInteractive({ useHandCursor: true }).on('pointerup', () => this.leave());
    c.add(back);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 180 });

    const ob = (window as unknown as { __ob?: Record<string, unknown> }).__ob;
    if (ob) this.time.delayedCall(200, () => (ob.card = spots));
  }

  private buildHud(): void {
    const hudY = this.insets.top + 18;
    this.add.rectangle(20, hudY, GAME_W - 110, 8, 0x000000, 0.25).setOrigin(0, 0.5).setDepth(90);
    this.progress = this.add.rectangle(20, hudY, 1, 8, 0xffd23f).setOrigin(0, 0.5).setDepth(91);
    text(this, 20, hudY + 22, this.chart.title, 15, { origin: [0, 0.5] }).setDepth(90).setStroke('#1b1f2a', 4);
    const pause = this.add.graphics().setDepth(90);
    pause.fillStyle(0x000000, 0.3).fillRoundedRect(GAME_W - 66, hudY - 14, 48, 40, 10);
    pause.fillStyle(0xffffff, 0.9).fillRect(GAME_W - 49, hudY - 4, 5, 20).fillRect(GAME_W - 39, hudY - 4, 5, 20);

    const py = this.view.popupY;
    this.popup = text(this, GAME_W / 2, py, '', 34).setDepth(95).setAlpha(0).setStroke('#1b1f2a', 6);
    this.comboText = text(this, GAME_W / 2, py + 44, '', 16, { color: '#ffffff' }).setDepth(95).setStroke('#1b1f2a', 4);
    const hint = text(this, GAME_W / 2, GAME_H - this.insets.bottom - 26, this.view.hint, 14, { color: '#ffffff', bold: false });
    this.hintText = hint;
    hint.setDepth(90).setAlpha(0.85).setStroke('#1b1f2a', 4);
  }

  // ───────── 입력 ─────────
  private onDown(perf: number, cx: number, cy: number, id: number | string): void {
    if (this.state !== 'playing' || AUTOPLAY) return;
    if (cx >= 0) {
      const p = toDesign(this, cx, cy);
      if (p.x > GAME_W - 80 && p.y < this.insets.top + 60) {
        this.pause();
        return;
      }
    }
    this.downs.add(id);
    clock.sample();
    this.press(clock.songTimeAt(perf));
  }

  private onUp(perf: number, id: number | string): void {
    if (!this.downs.delete(id)) return;
    if (this.downs.size > 0 || this.state !== 'playing') return;
    clock.sample();
    this.release(clock.songTimeAt(perf));
  }

  private press(t: number): void {
    const r = this.judge.press(t);
    if (r.kind === 'empty') {
      haptics.impact('light');
      this.view.onEmpty(t);
      return;
    }
    const perfect = r.grade === 'perfect';
    haptics.impact(perfect ? 'medium' : 'light');
    debugInfo.lastDeltaMs = r.delta * 1000;
    this.combo++;
    this.view.onHit(r.index, r.grade, r.delta);
    if (r.hold >= 0) this.view.onHoldStart(r.index, r.hold);
    this.showPopup(perfect ? 'Perfect!' : 'Good', perfect ? COLORS.gold : COLORS.good, r.delta);
  }

  private release(t: number): void {
    this.view.onUp(t);
    for (const r of this.judge.release(t)) {
      this.view.onHoldEnd(r.index, r.grade, false);
      if (r.grade === 'miss') this.missFeedback();
      else {
        this.combo++;
        haptics.impact('light');
        this.showPopup(r.grade === 'perfect' ? 'Perfect!' : 'Good', r.grade === 'perfect' ? COLORS.gold : COLORS.good, r.delta);
      }
    }
  }

  private missFeedback(): void {
    this.combo = 0;
    this.showPopup('Miss', COLORS.miss, null);
  }

  private showPopup(label: string, color: string, delta: number | null): void {
    const y = this.view.popupY;
    this.comboText.setY(y + 44);
    this.popup.setText(DEBUG && delta !== null ? `${label}\n${fmtMs(delta)}` : label).setColor(color);
    this.popup.setAlpha(1).setScale(1.25).setY(y);
    this.tweens.killTweensOf(this.popup);
    this.tweens.add({ targets: this.popup, scale: 1, duration: 90 });
    this.tweens.add({ targets: this.popup, alpha: 0, y: y - 20, delay: 350, duration: 250 });
  }

  // ───────── 프레임 ─────────
  update(): void {
    clock.sample();
    if (this.state !== 'playing' && this.state !== 'ending') return;
    this.player.tick();
    const t = clock.now();

    if (AUTOPLAY && this.state === 'playing') {
      while (this.autoNext < this.points.length && this.points[this.autoNext].time <= t) {
        const p = this.points[this.autoNext++];
        if (p.kind === 'press') this.press(p.time);
        else this.release(p.time);
      }
    }

    if (this.state === 'playing') {
      // 입력 이벤트는 최대 1~2프레임 늦게 도착할 수 있다 → miss 선언을 그만큼 미룬다
      const dt = this.game.loop.delta / 1000;
      const grace = Phaser.Math.Clamp(dt * 2, 0.03, 0.15);
      for (const e of this.judge.update(t - grace)) {
        if (e.kind === 'press') {
          this.view.onMiss(e.index);
          this.missFeedback();
        } else if (e.grade === 'miss') {
          this.view.onHoldEnd(e.index, 'miss', true);
        } else {
          this.combo++;
          this.view.onHoldEnd(e.index, 'perfect', true);
          this.showPopup('Perfect!', COLORS.gold, null);
        }
      }
    }

    this.view.update(t);
    // 리믹스처럼 도중에 안내 문구가 바뀌는 화면
    if (this.hintText.text !== this.view.hint) this.hintText.setText(this.view.hint);
    this.progress.width = Math.max(1, Phaser.Math.Clamp(t / this.endTime, 0, 1) * (GAME_W - 110));
    this.comboText.setText(this.combo >= 5 ? `${this.combo} 콤보` : '');

    if (this.state === 'playing' && t > this.endTime) this.finish();
  }

  private restart(): void {
    this.scene.restart({ ...this.data0, skipCard: true } satisfies StageData);
  }

  private leave(): void {
    this.scene.start(this.returnTo);
  }

  // ───────── 일시정지 ─────────
  private pause(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.downs.clear();
    void engine.pause();
    const c = this.add.container(0, 0).setDepth(200);
    c.add(this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.65));
    c.add(text(this, GAME_W / 2, 280, '일시정지', 32));
    c.add(
      button(this, GAME_W / 2, 400, 240, 64, '계속하기', () => {
        c.destroy(true);
        void engine.resumeFromPause();
        this.state = 'playing';
      }, { fill: COLORS.accent }),
    );
    c.add(button(this, GAME_W / 2, 480, 240, 56, '처음부터', () => void engine.resumeFromPause().then(() => this.restart()), { size: 16 }));
    c.add(button(this, GAME_W / 2, 550, 240, 56, this.returnTo === 'Editor' ? '편집으로' : '메뉴로', () => void engine.resumeFromPause().then(() => this.leave()), { size: 16 }));
  }

  // ───────── 끝 → 결과 화면 ─────────
  private finish(): void {
    this.state = 'ending';
    // 남은 판정 정리 (끝났는데 누르고 있던 홀드 등)
    for (const e of this.judge.update(Infinity)) if (e.kind === 'press') this.view.onMiss(e.index);
    this.view.onFinish();
    this.time.delayedCall(900, () => {
      this.state = 'result';
      this.player.stop();
      if (this.data0.practiceOf) this.practiceDone(this.data0.practiceOf);
      else this.scene.start('Result', { chart: this.chart, stats: this.judge.stats(), returnTo: this.returnTo, difficulty: this.difficulty } satisfies ResultData);
    });
  }

  /** 연습 끝: 결과 화면 대신 간단한 패널 (기록은 저장하지 않음) */
  private practiceDone(real: Chart): void {
    const s = this.judge.stats();
    const cx = GAME_W / 2;
    const c = this.add.container(0, 0).setDepth(200);
    c.add(this.add.rectangle(cx, GAME_H / 2, GAME_W, GAME_H, 0x10141f, 0.75).setInteractive());
    const g = this.add.graphics();
    g.fillStyle(COLORS.paper, 1).fillRoundedRect(30, 230, GAME_W - 60, 380, 18);
    c.add(g);
    c.add(text(this, cx, 272, '연습 끝!', 28, { color: COLORS.ink }));
    const rows: [string, number, string][] = [
      ['Perfect', s.perfect, '#c98a00'],
      ['Good', s.good, '#3b7fc4'],
      ['Miss', s.miss, '#c0392b'],
    ];
    rows.forEach(([label, n, color], i) => {
      c.add(text(this, cx - 80, 322 + i * 32, label, 18, { color, origin: [0, 0.5] }));
      c.add(text(this, cx + 80, 322 + i * 32, String(n), 20, { color: COLORS.ink, origin: [1, 0.5] }));
    });
    const tip = s.miss === 0 ? (s.good === 0 ? '완벽해요! 바로 본게임 가시죠.' : '좋아요! 이 감으로 본게임 가 볼까요?') : s.meanDelta > 0.03 ? '조금씩 늦어요. 신호를 듣고 한 박 앞을 예상해 보세요.' : s.meanDelta < -0.03 ? '조금씩 빨라요. 서두르지 말고 박자에 맞춰서!' : '놓친 곳이 있어요. 한 번 더 해 볼까요?';
    c.add(text(this, cx, 438, tip, 14, { color: '#3d4766', wrap: 290, bold: false }));
    const goReal = () => this.scene.restart({ chart: real, returnTo: this.returnTo, skipCard: true } satisfies StageData);
    c.add(button(this, cx - 76, 520, 136, 56, '한 번 더', () => this.restart(), { size: 16 }));
    c.add(button(this, cx + 76, 520, 136, 56, '본게임 ▶', goReal, { fill: COLORS.accent, size: 17 }));
    const back = text(this, cx, 640, '메뉴로', 14, { color: COLORS.sub, bold: false });
    back.setInteractive({ useHandCursor: true }).on('pointerup', () => this.leave());
    c.add(back);
    const ob = (window as unknown as { __ob?: Record<string, unknown> }).__ob;
    if (ob) ob.practiceDone = { stats: s, again: { x: cx - 76, y: 520 }, real: { x: cx + 76, y: 520 } };
  }
}
