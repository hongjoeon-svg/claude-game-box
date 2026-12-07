// 오디오 지연 보정. 메트로놈 클릭에 맞춰 탭 → (탭 시각 - 박자) 중앙값을 오프셋으로 저장.
// 측정 중에는 박자에 맞춰 깜빡이는 시각 신호를 일부러 보여주지 않는다(귀로만 맞추게).

import Phaser from 'phaser';
import { click } from '../audio/synth';
import { COLORS, GAME_W } from '../config';
import { haptics } from '../platform/haptics';
import { computeCalibration } from '../rhythm/calibrate';
import { clock, debugInfo, engine, saveCalibration, taps } from '../services';
import { button, fmtMs, setupCamera, text } from '../ui/ui';

const BPM = 100;
const SPB = 60 / BPM;
const LEAD = 4; // 버리는 준비 박
const COUNT = 16; // 측정 박
const LAST = LEAD + COUNT - 1;

type Phase = 'intro' | 'running' | 'result';

export class CalibrationScene extends Phaser.Scene {
  private phase: Phase = 'intro';
  private first = false;
  private layer!: Phaser.GameObjects.Container;
  private deltas = new Map<number, number>();
  private nextBeat = 0;
  private candidateMs = 0;
  // running UI
  private ring?: Phaser.GameObjects.Arc;
  private counter?: Phaser.GameObjects.Text;
  private dots: Phaser.GameObjects.Arc[] = [];
  // result UI
  private valueText?: Phaser.GameObjects.Text;
  private lamp?: Phaser.GameObjects.Arc;
  private offsetMarker?: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Calibration');
  }

  init(data: { first?: boolean }): void {
    this.first = !!data?.first;
  }

  create(): void {
    setupCamera(this);
    debugInfo.scene = 'Calibration';
    debugInfo.bpm = BPM;
    const off = taps().on((perf) => this.onTap(perf));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    this.showIntro();
  }

  private reset(phase: Phase): void {
    this.phase = phase;
    this.layer?.destroy(true);
    this.layer = this.add.container(0, 0);
    this.dots = [];
    this.ring = this.counter = this.valueText = this.lamp = this.offsetMarker = undefined;
  }

  private add2<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.layer.add(o);
    return o;
  }

  // ───────── 안내 ─────────
  private showIntro(): void {
    this.reset('intro');
    const cx = GAME_W / 2;
    this.add2(text(this, cx, 130, '오디오 싱크 보정', 30));
    this.add2(
      text(
        this,
        cx,
        280,
        '"딱" 소리에 맞춰\n화면 아무 데나 탭하세요.\n\n처음 4번은 준비,\n그다음 16번을 잽니다.\n\n화면 말고 소리에 집중!',
        18,
        { bold: false, lineSpacing: 8 },
      ),
    );
    this.add2(
      text(this, cx, 470, '이어폰을 바꾸면 다시 해 주세요.\n(블루투스 이어폰은 지연이 큽니다)', 14, {
        color: COLORS.sub,
        bold: false,
      }),
    );
    this.add2(button(this, cx, 600, 260, 70, '시작', () => this.startRun(), { fill: COLORS.accent, size: 22 }));
    if (!this.first) this.add2(button(this, cx, 700, 200, 52, '뒤로', () => this.scene.start('Menu'), { size: 16 }));
  }

  // ───────── 측정 ─────────
  private startRun(): void {
    void engine.unlock();
    this.reset('running');
    this.deltas.clear();
    const cx = GAME_W / 2;
    this.add2(text(this, cx, 130, '소리에 맞춰 탭!', 26));
    this.ring = this.add2(this.add.circle(cx, 380, 90, 0xffffff, 0.06).setStrokeStyle(4, 0xffffff, 0.5));
    this.counter = this.add2(text(this, cx, 380, '', 34));
    for (let i = 0; i < COUNT; i++) {
      this.dots.push(this.add2(this.add.circle(cx - 150 + i * 20, 560, 6, 0xffffff, 0.15)));
    }
    clock.sample();
    clock.startSong(0.8);
    this.nextBeat = 0;
  }

  private onTap(perf: number): void {
    if (this.phase !== 'running') return;
    clock.sample();
    const raw = clock.rawSongTimeAt(perf);
    if (this.ring) {
      this.ring.setScale(0.9);
      this.tweens.add({ targets: this.ring, scale: 1, duration: 120 });
    }
    haptics.impact('light');
    const k = Math.round(raw / SPB);
    if (k < LEAD || k > LAST || this.deltas.has(k)) return;
    const d = raw - k * SPB;
    if (Math.abs(d) > SPB * 0.35) return;
    this.deltas.set(k, d);
    debugInfo.lastDeltaMs = d * 1000;
    this.dots[k - LEAD]?.setFillStyle(0xffd23f, 1);
  }

  /** 클릭 소리 예약 (lookahead) */
  private scheduleClicks(untilBeat: number): void {
    const ctx = engine.ctx;
    if (ctx.state !== 'running') return;
    while (this.nextBeat <= untilBeat) {
      const when = clock.ctxTimeForSong(this.nextBeat * SPB);
      if (when > ctx.currentTime + 0.15) break;
      if (when >= ctx.currentTime - 0.02) click(ctx, engine.sfx, Math.max(when, ctx.currentTime), this.nextBeat % 4 === 0);
      this.nextBeat++;
    }
  }

  update(): void {
    clock.sample();
    if (this.phase === 'running') {
      this.scheduleClicks(LAST);
      const raw = clock.rawSongTimeAt(performance.now());
      const beat = Math.floor(raw / SPB + 0.02);
      if (this.counter) {
        if (beat < 0) this.counter.setText('');
        else if (beat < LEAD) this.counter.setText(`준비 ${LEAD - beat}`);
        else if (beat <= LAST) this.counter.setText(`${beat - LEAD + 1} / ${COUNT}`);
      }
      if (raw > (LAST + 1.3) * SPB) this.showResult();
    } else if (this.phase === 'result') {
      // 미리듣기: 계속 클릭하면서, 보정값을 적용한 시각에 램프를 깜빡인다
      this.scheduleClicks(Number.MAX_SAFE_INTEGER);
      const t = clock.rawSongTimeAt(performance.now()) - this.candidateMs / 1000;
      const phase = ((t / SPB) % 1 + 1) % 1;
      this.lamp?.setAlpha(phase < 0.12 ? 1 : 0.12);
    }
  }

  // ───────── 결과 ─────────
  private showResult(): void {
    this.reset('result');
    const cx = GAME_W / 2;
    const deltas = [...this.deltas.values()];
    const r = computeCalibration(deltas);

    if (!r.ok) {
      this.add2(text(this, cx, 200, '탭이 부족했어요', 28));
      this.add2(text(this, cx, 260, `인식된 탭 ${deltas.length} / ${COUNT}\n소리에 맞춰 끝까지 탭해 주세요.`, 16, { bold: false, color: COLORS.sub }));
      this.add2(button(this, cx, 420, 240, 64, '다시 측정', () => this.startRun(), { fill: COLORS.accent }));
      if (!this.first) this.add2(button(this, cx, 510, 200, 52, '취소', () => this.scene.start('Menu'), { size: 16 }));
      return;
    }

    this.candidateMs = Math.round(r.offset * 1000);
    this.add2(text(this, cx, 90, '측정 결과', 22, { color: COLORS.sub }));
    this.valueText = this.add2(text(this, cx, 145, '', 44, { color: COLORS.gold }));
    const desc = this.add2(text(this, cx, 200, '', 14, { color: COLORS.sub, bold: false }));
    const updateValue = () => {
      this.valueText?.setText(fmtMs(this.candidateMs / 1000));
      desc.setText(
        this.candidateMs > 5 ? '소리가 늦게 들리는 기기예요 → 판정을 그만큼 당깁니다' : this.candidateMs < -5 ? '먼저 치는 습관이 있어요 → 판정을 그만큼 늦춥니다' : '거의 지연이 없어요',
      );
      this.offsetMarker?.setX(axisX(this.candidateMs / 1000));
    };

    // 탭 분포 그래프 (-150ms ~ +150ms)
    const axisY = 280;
    const axisX = (d: number) => cx + Phaser.Math.Clamp(d / 0.15, -1, 1) * 150;
    this.add2(this.add.rectangle(cx, axisY, 300, 2, 0xffffff, 0.3));
    this.add2(this.add.rectangle(cx, axisY, 2, 18, 0xffffff, 0.6));
    this.add2(text(this, cx - 150, axisY + 22, '-150', 11, { color: COLORS.sub, bold: false }));
    this.add2(text(this, cx, axisY + 22, '0', 11, { color: COLORS.sub, bold: false }));
    this.add2(text(this, cx + 150, axisY + 22, '+150ms', 11, { color: COLORS.sub, bold: false }));
    deltas.forEach((d, i) => this.add2(this.add.circle(axisX(d), axisY - 12 - (i % 3) * 7, 4, 0x7cc6ff, 0.85)));
    this.offsetMarker = this.add2(this.add.rectangle(axisX(r.offset), axisY, 3, 34, 0xffd23f));

    const spreadMs = Math.round(r.spread * 1000);
    this.add2(
      text(this, cx, 335, `흔들림 ±${spreadMs}ms${spreadMs > 40 ? '  · 다시 재는 걸 추천해요' : ''}`, 13, {
        color: spreadMs > 40 ? COLORS.accentCss : COLORS.sub,
        bold: false,
      }),
    );

    // 미리듣기 램프 + 미세 조정
    this.lamp = this.add2(this.add.circle(cx, 420, 30, 0xffd23f, 1));
    this.add2(text(this, cx, 470, '불빛과 "딱" 소리가 같이 오면 OK\n어긋나면 아래 버튼으로 조정', 13, { color: COLORS.sub, bold: false }));
    const adj = [-10, -1, +1, +10];
    adj.forEach((v, i) =>
      this.add2(
        button(this, cx - 135 + i * 90, 545, 78, 48, `${v > 0 ? '+' : ''}${v}`, () => {
          this.candidateMs = Phaser.Math.Clamp(this.candidateMs + v, -400, 400);
          updateValue();
        }, { size: 16 }),
      ),
    );

    this.add2(button(this, cx - 75, 650, 130, 60, '다시 측정', () => this.startRun(), { size: 17 }));
    this.add2(
      button(this, cx + 75, 650, 130, 60, '저장', () => {
        void saveCalibration(this.candidateMs).then(() => this.scene.start('Menu'));
      }, { fill: COLORS.accent, size: 18 }),
    );
    updateValue();
  }
}
