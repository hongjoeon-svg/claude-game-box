// 테스트 스테이지 "결재 도장": 서류가 컨베이어를 타고 도장 밑에 오는 순간 탭.
// 화면 위치는 매 프레임 clock.now()(오디오 시간)로 다시 계산한다. dt 누적 없음.

import Phaser from 'phaser';
import { SongPlayer } from '../audio/SongPlayer';
import { paperCue, stampHit, thud } from '../audio/synth';
import { COLORS, DEBUG, GAME_H, GAME_W, JUDGE_WINDOWS } from '../config';
import { haptics } from '../platform/haptics';
import { safeInsets, type Insets } from '../platform/safeArea';
import { beatToSec, judgePoints, secPerBeat, type Chart } from '../rhythm/chart';
import { getChart } from '../rhythm/charts';
import { Judge, type TapResult } from '../rhythm/Judge';
import { clock, debugInfo, engine, saveCalibration, taps } from '../services';
import { button, fmtMs, setupCamera, text, toDesign } from '../ui/ui';

type State = 'loading' | 'playing' | 'paused' | 'result';

export interface StageData {
  /** 지정하면 이 채보로 플레이 (편집기 테스트 플레이) */
  chart?: Chart;
  /** 결과 화면에서 돌아갈 씬 */
  returnTo?: string;
}

const HIT_X = GAME_W / 2;
const BELT_Y = 600;
const STAMP_IDLE_Y = 470;
const STAMP_DOWN_Y = BELT_Y - 22;
const PAPER_W = 52;
const PAPER_H = 66;

const BOSS_MISS = ['어허…', '이거 누가 올렸어?', '집중 안 하나?', '다시 해 와!'];
const BOSS_GOOD = ['좋아 좋아', '일 잘하네?', '오~ 속도 봐라', '역시 우리 막내'];

export class StageStampScene extends Phaser.Scene {
  private chart!: Chart;
  private judge!: Judge;
  private times: number[] = [];
  private player!: SongPlayer;
  private state: State = 'loading';
  private returnTo = 'Menu';
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private speed = 0;
  private endTime = 0;

  private papers = new Map<number, Phaser.GameObjects.Container>();
  private nextSpawn = 0;
  private belt!: Phaser.GameObjects.TileSprite;
  private stamp!: Phaser.GameObjects.Container;
  private stampAt = -1e9;
  private popup!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private progress!: Phaser.GameObjects.Rectangle;
  private boss!: Phaser.GameObjects.Graphics;
  private bossBody!: Phaser.GameObjects.Container;
  private bubble!: Phaser.GameObjects.Container;
  private bubbleText!: Phaser.GameObjects.Text;
  private bubbleUntil = 0;
  private mood = 0;
  private drawnMood = NaN;
  private combo = 0;

  constructor() {
    super('StageStamp');
  }

  init(data: StageData): void {
    this.chart = data?.chart ?? getChart('stamp');
    this.returnTo = data?.returnTo ?? 'Menu';
  }

  create(): void {
    setupCamera(this);
    this.state = 'loading';
    this.papers.clear();
    this.nextSpawn = 0;
    this.combo = 0;
    this.mood = 0;
    this.drawnMood = NaN;
    this.stampAt = -1e9;

    // double은 탭 2개, hold는 누르는 순간만 판정 (놓는 판정은 3단계)
    this.times = judgePoints(this.chart).map((p) => p.time);
    this.judge = new Judge(this.times, JUDGE_WINDOWS);
    const approachSec = this.chart.approachBeats * secPerBeat(this.chart);
    this.speed = (GAME_W + 60 - HIT_X) / approachSec;
    this.endTime = beatToSec(this.chart, this.chart.lengthBeats);
    this.insets = safeInsets(this.game.canvas);
    debugInfo.scene = 'StageStamp';
    debugInfo.bpm = this.chart.bpm;

    this.buildScene();

    // 음악 + 신호음(노트 approachBeats 박 앞에서 "슉")
    this.player = new SongPlayer(engine, clock);
    this.player.setExtraEvents(this.times.map((t) => ({ t: t - approachSec, play: (w, o) => paperCue(engine.ctx, o, w) })));
    const loading = text(this, GAME_W / 2, 690, '음악 불러오는 중…', 18, { color: COLORS.sub }).setDepth(50);
    this.player
      .load(this.chart)
      .then(() => {
        if (!this.scene.isActive()) return;
        loading.destroy();
        this.player.play(0, 1, 0.6);
        this.state = 'playing';
      })
      .catch((e: Error) => {
        loading.setText(`${e.message}`).setColor(COLORS.accentCss).setWordWrapWidth(340);
        button(this, GAME_W / 2, 780, 200, 52, '돌아가기', () => this.leave(), { size: 16 }).setDepth(50);
      });

    const offTap = taps().on((perf, x, y) => this.onTap(perf, x, y));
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
      offState();
      document.removeEventListener('visibilitychange', onVis);
      this.player.stop();
      engine.userPaused = false;
    });

    if (DEBUG || new URLSearchParams(location.search).has('test')) {
      const ob = (window as unknown as { __ob?: Record<string, unknown> }).__ob;
      if (ob) Object.assign(ob, { judge: this.judge, times: this.times, stage: this });
    }
  }

  // ───────── 화면 구성 (도형 플레이스홀더) ─────────
  private buildScene(): void {
    const top = this.insets.top;

    // 사무실 벽
    this.add.rectangle(GAME_W / 2, 0, GAME_W, 420, 0x26304a).setOrigin(0.5, 0);
    const win = this.add.graphics();
    win.fillStyle(0x3b4a6e, 1).fillRect(30, top + 90, 110, 80).fillRect(250, top + 90, 110, 80);
    win.lineStyle(3, 0x26304a).lineBetween(85, top + 90, 85, top + 170).lineBetween(305, top + 90, 305, top + 170);

    // 부장님
    this.bossBody = this.add.container(HIT_X, top + 260);
    const body = this.add.graphics();
    body.fillStyle(0x3d4766, 1).fillRoundedRect(-70, 40, 140, 120, 30);
    body.fillStyle(0xffffff, 1).fillTriangle(-16, 40, 16, 40, 0, 70);
    body.fillStyle(COLORS.accent, 1).fillTriangle(-6, 44, 6, 44, 0, 90);
    body.fillStyle(0xf2c9a0, 1).fillCircle(0, -10, 58);
    body.fillStyle(0x2b2b2b, 1).fillEllipse(-46, -40, 22, 40).fillEllipse(46, -40, 22, 40);
    this.boss = this.add.graphics();
    this.bossBody.add([body, this.boss]);

    // 책상
    this.add.rectangle(GAME_W / 2, 420, GAME_W, 26, 0x8a5a3b).setOrigin(0.5, 0);

    // 말풍선
    const bg = this.add.graphics();
    bg.fillStyle(0xffffff, 1).fillRoundedRect(-90, -26, 180, 52, 16).fillTriangle(-10, 24, 10, 24, -20, 42);
    this.bubbleText = text(this, 0, 0, '', 16, { color: COLORS.ink });
    this.bubble = this.add.container(HIT_X + 95, top + 150, [bg, this.bubbleText]).setVisible(false);

    // 컨베이어
    const tex = this.textures.exists('belt') ? null : this.textures.createCanvas('belt', 40, 80);
    if (tex) {
      const c = tex.getContext();
      c.fillStyle = '#3a3f4b';
      c.fillRect(0, 0, 40, 80);
      c.fillStyle = '#2c303a';
      c.fillRect(0, 0, 6, 80);
      tex.refresh();
    }
    this.add.rectangle(GAME_W / 2, BELT_Y, GAME_W, 96, 0x22262f);
    this.belt = this.add.tileSprite(GAME_W / 2, BELT_Y, GAME_W, 80, 'belt');
    this.add.rectangle(GAME_W / 2, BELT_Y + 52, GAME_W, 10, 0x15181e);
    // 판정 위치 표시
    const mark = this.add.graphics();
    mark.lineStyle(3, 0xffd23f, 0.7).strokeRoundedRect(HIT_X - PAPER_W / 2 - 6, BELT_Y - PAPER_H / 2 - 6, PAPER_W + 12, PAPER_H + 12, 8);

    // 도장 (손잡이 + 인면)
    const s = this.add.graphics();
    s.fillStyle(0x6b4a2f, 1).fillRoundedRect(-13, -90, 26, 70, 10);
    s.fillStyle(0x4a3220, 1).fillRoundedRect(-30, -24, 60, 24, 6);
    s.fillStyle(COLORS.accent, 1).fillRect(-30, -4, 60, 6);
    this.stamp = this.add.container(HIT_X, STAMP_IDLE_Y, [s]).setDepth(10);

    // HUD
    const hudY = top + 18;
    this.add.rectangle(20, hudY, GAME_W - 110, 8, 0xffffff, 0.12).setOrigin(0, 0.5);
    this.progress = this.add.rectangle(20, hudY, 1, 8, 0xffd23f).setOrigin(0, 0.5);
    text(this, 20, hudY + 22, this.chart.title, 15, { origin: [0, 0.5] });
    const pause = this.add.graphics();
    pause.fillStyle(0xffffff, 0.15).fillRoundedRect(GAME_W - 66, hudY - 14, 48, 40, 10);
    pause.fillStyle(0xffffff, 0.9).fillRect(GAME_W - 49, hudY - 4, 5, 20).fillRect(GAME_W - 39, hudY - 4, 5, 20);

    this.popup = text(this, HIT_X, 690, '', 34).setDepth(20).setAlpha(0);
    this.comboText = text(this, HIT_X, 745, '', 18, { color: COLORS.sub });
    text(this, HIT_X, GAME_H - this.insets.bottom - 30, '서류가 노란 칸에 오면 탭!', 14, { color: '#6f7a94', bold: false });
    this.drawBoss();
  }

  private drawBoss(): void {
    const m = Math.round(this.mood * 4) / 4;
    if (m === this.drawnMood) return;
    this.drawnMood = m;
    const g = this.boss;
    g.clear();
    // 안경
    g.lineStyle(4, 0x1b1f2a, 1);
    g.strokeRoundedRect(-44, -26, 36, 26, 6).strokeRoundedRect(8, -26, 36, 26, 6).lineBetween(-8, -14, 8, -14);
    g.fillStyle(0x1b1f2a, 1).fillCircle(-26, -13, 4).fillCircle(26, -13, 4);
    // 눈썹
    const tilt = -m * 8;
    g.lineStyle(5, 0x2b2b2b, 1).lineBetween(-44, -38 + tilt, -10, -38 - tilt).lineBetween(10, -38 - tilt, 44, -38 + tilt);
    // 입: m>0 웃음, m<0 찡그림
    g.lineStyle(5, 0x7a3b2e, 1);
    g.beginPath();
    const curve = m * 14;
    g.moveTo(-20, 22);
    for (let i = 1; i <= 10; i++) {
      const x = -20 + i * 4;
      const y = 22 + curve * Math.sin((i / 10) * Math.PI);
      g.lineTo(x, y);
    }
    g.strokePath();
  }

  private say(lines: string[]): void {
    this.bubbleText.setText(lines[Math.floor(Math.random() * lines.length)]);
    this.bubble.setVisible(true).setScale(0.6);
    this.tweens.add({ targets: this.bubble, scale: 1, duration: 120, ease: 'Back.Out' });
    this.bubbleUntil = performance.now() + 1100;
  }

  // ───────── 입력 / 판정 ─────────
  private onTap(perf: number, cx: number, cy: number): void {
    if (this.state !== 'playing') return;
    const p = toDesign(this, cx, cy);
    if (p.x > GAME_W - 80 && p.y < this.insets.top + 60) {
      this.pause();
      return;
    }
    clock.sample();
    const t = clock.songTimeAt(perf);
    this.stampAt = performance.now();
    const r = this.judge.tap(t);
    this.applyTap(r);
  }

  private applyTap(r: TapResult): void {
    const now = engine.ctx.currentTime;
    if (r.kind === 'empty') {
      thud(engine.ctx, engine.sfx, now);
      haptics.impact('light');
      return;
    }
    const perfect = r.grade === 'perfect';
    stampHit(engine.ctx, engine.sfx, now, perfect);
    haptics.impact(perfect ? 'medium' : 'light');
    debugInfo.lastDeltaMs = r.delta * 1000;
    this.combo++;
    this.mood = Math.min(1, this.mood + (perfect ? 0.25 : 0.1));
    if (this.combo > 0 && this.combo % 10 === 0) this.say(BOSS_GOOD);

    const paper = this.papers.get(r.index);
    if (r.revived) (paper?.getAt(0) as Phaser.GameObjects.Rectangle | undefined)?.setFillStyle(COLORS.paper);
    if (paper) {
      const rel = Phaser.Math.Clamp(r.delta * this.speed, -22, 22);
      const ink = this.add.graphics();
      const col = perfect ? COLORS.accent : 0xd9776f;
      ink.lineStyle(3, col, 1).strokeCircle(0, 0, 18);
      const label = text(this, 0, 0, '결재', 11, { color: perfect ? COLORS.accentCss : '#d9776f' });
      const seal = this.add.container(rel, 6, [ink, label]);
      seal.setAngle(perfect ? Phaser.Math.Between(-6, 6) : Phaser.Math.Between(18, 30) * (Math.random() < 0.5 ? -1 : 1));
      paper.add(seal);
      paper.setData('stamped', true);
    }
    if (perfect) this.cameras.main.shake(70, 0.004);
    this.showPopup(perfect ? 'Perfect!' : 'Good', perfect ? COLORS.gold : COLORS.good, r.delta);
  }

  private onMiss(index: number): void {
    this.combo = 0;
    this.mood = Math.max(-1, this.mood - 0.45);
    const paper = this.papers.get(index);
    const rect = paper?.getAt(0) as Phaser.GameObjects.Rectangle | undefined;
    rect?.setFillStyle(0xc9c2b0);
    this.showPopup('Miss', COLORS.miss, null);
    if (Math.random() < 0.5 && performance.now() > this.bubbleUntil) this.say(BOSS_MISS);
  }

  private showPopup(label: string, color: string, delta: number | null): void {
    this.popup.setText(DEBUG && delta !== null ? `${label}\n${fmtMs(delta)}` : label).setColor(color);
    this.popup.setAlpha(1).setScale(1.25).setY(690);
    this.tweens.killTweensOf(this.popup);
    this.tweens.add({ targets: this.popup, scale: 1, duration: 90 });
    this.tweens.add({ targets: this.popup, alpha: 0, y: 670, delay: 350, duration: 250 });
  }

  // ───────── 프레임 ─────────
  update(): void {
    clock.sample();
    if (this.state !== 'playing') return;
    this.player.tick();
    const t = clock.now();

    // 입력 이벤트는 최대 1~2프레임 늦게 도착할 수 있다 → miss 선언을 그만큼 미룬다
    const dt = this.game.loop.delta / 1000;
    const grace = Phaser.Math.Clamp(dt * 2, 0.03, 0.15);
    for (const i of this.judge.update(t - grace)) this.onMiss(i);

    // 서류 생성/이동/제거
    while (this.nextSpawn < this.times.length && this.paperX(this.nextSpawn, t) < GAME_W + PAPER_W) {
      this.papers.set(this.nextSpawn, this.makePaper());
      this.nextSpawn++;
    }
    for (const [i, p] of this.papers) {
      const x = this.paperX(i, t);
      if (x < -PAPER_W) {
        p.destroy();
        this.papers.delete(i);
      } else p.setX(x);
    }
    this.belt.tilePositionX = t * this.speed;

    // 도장 내려찍기 (탭 후 0~45ms 하강, 45~160ms 복귀)
    const e = performance.now() - this.stampAt;
    const f = e < 45 ? e / 45 : e < 160 ? 1 - (e - 45) / 115 : 0;
    this.stamp.setY(STAMP_IDLE_Y + (STAMP_DOWN_Y - STAMP_IDLE_Y) * f);

    // HUD
    this.progress.width = Math.max(1, Phaser.Math.Clamp(t / this.endTime, 0, 1) * (GAME_W - 110));
    this.comboText.setText(this.combo >= 2 ? `${this.combo} 연속 결재` : '');
    this.mood *= 0.995;
    this.drawBoss();
    if (this.bubble.visible && performance.now() > this.bubbleUntil) this.bubble.setVisible(false);
    // 박자에 맞춰 부장님 고개 까딱
    const beatPhase = ((t / secPerBeat(this.chart)) % 1 + 1) % 1;
    this.bossBody.setY(this.insets.top + 260 + (beatPhase < 0.15 ? 3 : 0));

    if (t > this.endTime) this.finish();
  }

  private restart(): void {
    this.scene.restart({ chart: this.chart, returnTo: this.returnTo } satisfies StageData);
  }

  private leave(): void {
    this.scene.start(this.returnTo);
  }

  private paperX(i: number, t: number): number {
    return HIT_X + (this.times[i] - t) * this.speed;
  }

  private makePaper(): Phaser.GameObjects.Container {
    const rect = this.add.rectangle(0, 0, PAPER_W, PAPER_H, COLORS.paper).setStrokeStyle(2, 0xd8d1bf);
    const lines = this.add.graphics();
    lines.fillStyle(0xbfb8a6, 1);
    for (let k = 0; k < 4; k++) lines.fillRect(-18, -22 + k * 10, k === 3 ? 20 : 36, 3);
    return this.add.container(GAME_W + PAPER_W * 2, BELT_Y, [rect, lines]).setDepth(5);
  }

  // ───────── 일시정지 ─────────
  private pause(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    void engine.pause();
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.65));
    c.add(text(this, GAME_W / 2, 300, '일시정지', 32));
    c.add(
      button(this, GAME_W / 2, 420, 240, 64, '계속하기', () => {
        c.destroy(true);
        void engine.resumeFromPause();
        this.state = 'playing';
      }, { fill: COLORS.accent }),
    );
    c.add(
      button(this, GAME_W / 2, 510, 240, 56, '메뉴로', () => {
        void engine.resumeFromPause().then(() => this.leave());
      }, { size: 16 }),
    );
  }

  // ───────── 결과 ─────────
  private finish(): void {
    this.state = 'result';
    this.player.stop();
    const s = this.judge.stats();
    const cx = GAME_W / 2;
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(cx, GAME_H / 2, GAME_W, GAME_H, 0x0d111a, 0.85));
    c.add(text(this, cx, 140, '결재 완료', 34));
    c.add(text(this, cx, 230, `Perfect ${s.perfect}\nGood ${s.good}\nMiss ${s.miss}`, 24, { lineSpacing: 10 }));
    c.add(text(this, cx, 320, `빈 탭 ${s.empty}`, 14, { color: COLORS.sub, bold: false }));
    c.add(text(this, cx, 370, `정확도 ${(s.accuracy * 100).toFixed(1)}%`, 26, { color: COLORS.gold }));
    const hits = s.perfect + s.good;
    const mean = s.meanDelta;
    const tendency = Math.abs(mean) < 0.012 ? '딱 맞음' : mean > 0 ? '늦게 치는 편' : '빨리 치는 편';
    c.add(
      text(this, cx, 425, hits ? `평균 오차 ${fmtMs(mean)} (${tendency})\n흔들림 ±${Math.round(s.stdDelta * 1000)}ms` : '', 15, {
        color: COLORS.sub,
        bold: false,
      }),
    );
    if (hits >= 10 && Math.abs(mean) > 0.015) {
      const newMs = Math.round((clock.offsetSec + mean) * 1000);
      c.add(
        button(this, cx, 510, 300, 52, `보정값에 반영 (${fmtMs(clock.offsetSec)} → ${fmtMs(newMs / 1000)})`, () => {
          void saveCalibration(newMs).then(() => this.restart());
        }, { size: 14 }),
      );
    }
    c.add(button(this, cx - 75, 620, 130, 60, '다시', () => this.restart(), { fill: COLORS.accent }));
    c.add(button(this, cx + 75, 620, 130, 60, this.returnTo === 'Editor' ? '편집으로' : '메뉴', () => this.leave()));
  }
}
