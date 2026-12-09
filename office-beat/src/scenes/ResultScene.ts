// 결과 화면: 평가 도장(S/A/B/C) 쾅 + 판정 개수 + 부장님 한마디 + (필요하면) 보정값 추천.

import Phaser from 'phaser';
import { fanfare, stampHit } from '../audio/synth';
import { COLORS, DEBUG, GAME_W } from '../config';
import { haptics } from '../platform/haptics';
import type { Chart } from '../rhythm/chart';
import { gradeFor, type JudgeStats, type StageGrade } from '../rhythm/Judge';
import { clock, engine, saveCalibration } from '../services';
import { Boss } from '../stage/art';
import { viewDef } from '../stage/views';
import { button, fmtMs, setupCamera, text } from '../ui/ui';
import type { StageData } from './RhythmStageScene';

export interface ResultData {
  chart: Chart;
  stats: JudgeStats;
  returnTo: string;
}

const GRADE_COLOR: Record<StageGrade, number> = { S: 0xffb400, A: COLORS.accent, B: 0x4f8fe0, C: 0x7d8597 };
const GRADE_MOOD: Record<StageGrade, number> = { S: 1, A: 0.5, B: -0.25, C: -1 };

export class ResultScene extends Phaser.Scene {
  private data0!: ResultData;

  constructor() {
    super('Result');
  }

  init(data: ResultData): void {
    this.data0 = data;
  }

  create(): void {
    setupCamera(this);
    const { chart, stats: s, returnTo } = this.data0;
    const def = viewDef(chart.view);
    const grade = gradeFor(s.accuracy);
    const cx = GAME_W / 2;

    this.add.rectangle(cx, 0, GAME_W, 330, 0x26304a).setOrigin(0.5, 0);
    text(this, cx, 70, def.resultTitle, 30);
    text(this, cx, 106, chart.title, 15, { color: COLORS.sub, bold: false });

    // 결재 서류 + 평가 도장
    const paper = this.add.graphics();
    paper.fillStyle(0x000000, 0.25).fillRoundedRect(cx - 150, 140, 300, 250, 10);
    paper.fillStyle(COLORS.paper, 1).fillRoundedRect(cx - 150, 134, 300, 250, 10);
    text(this, cx - 130, 160, '업무 평가서', 16, { color: COLORS.ink, origin: [0, 0.5] });
    const rows: [string, number, string][] = [
      ['Perfect', s.perfect, '#c98a00'],
      ['Good', s.good, '#3b7fc4'],
      ['Miss', s.miss, '#c0392b'],
    ];
    rows.forEach(([label, n, color], i) => {
      text(this, cx - 130, 205 + i * 34, label, 18, { color, origin: [0, 0.5] });
      text(this, cx - 10, 205 + i * 34, String(n), 20, { color: COLORS.ink, origin: [1, 0.5] });
    });
    text(this, cx - 130, 315, `정확도 ${(s.accuracy * 100).toFixed(1)}%`, 17, { color: COLORS.ink, origin: [0, 0.5] });
    text(this, cx - 130, 345, s.empty ? `헛손질 ${s.empty}번` : '헛손질 없음', 13, { color: '#7a7365', origin: [0, 0.5], bold: false });

    // 도장: 0.5초 뒤 쾅
    const col = GRADE_COLOR[grade];
    const seal = this.add.container(cx + 82, 250).setAngle(-12).setAlpha(0).setScale(2.4);
    const ring = this.add.graphics();
    ring.lineStyle(7, col, 1).strokeCircle(0, 0, 58).lineStyle(2, col, 1).strokeCircle(0, 0, 48);
    const letter = text(this, 0, -4, grade, 64, { color: '#' + col.toString(16).padStart(6, '0') });
    const sub = text(this, 0, 36, { S: '특급', A: '우수', B: '보통', C: '재검토' }[grade], 12, { color: '#' + col.toString(16).padStart(6, '0') });
    seal.add([ring, letter, sub]);
    this.time.delayedCall(500, () => {
      this.tweens.add({
        targets: seal,
        alpha: 1,
        scale: 1,
        duration: 140,
        ease: 'Quad.In',
        onComplete: () => {
          const now = engine.ctx.currentTime;
          stampHit(engine.ctx, engine.sfx, now, true);
          fanfare(engine.ctx, engine.sfx, now + 0.15, grade === 'S' || grade === 'A');
          haptics.impact('heavy');
          this.cameras.main.shake(120, 0.006);
        },
      });
    });

    // 부장님 한마디
    const boss = new Boss(this, 80, 500, 0.62, 1);
    boss.mood = GRADE_MOOD[grade];
    boss.update();
    const lines = def.comments[grade];
    const comment = lines[Math.floor(Math.random() * lines.length)];
    const bubble = this.add.graphics();
    bubble.fillStyle(0xffffff, 1).fillRoundedRect(140, 440, 232, 96, 16).fillTriangle(140, 486, 140, 506, 122, 500);
    const said = text(this, 256, 488, '', 16, { color: COLORS.ink, wrap: 210 });
    this.time.delayedCall(900, () => {
      // 한 글자씩 타이핑
      let k = 0;
      this.time.addEvent({ delay: 35, repeat: comment.length - 1, callback: () => said.setText(comment.slice(0, ++k)) });
    });
    this.tweens.add({ targets: boss.root, y: 496, duration: 400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // 보정값 추천: 누름이 충분하고 한쪽으로 쏠렸을 때
    const hits = s.perfect + s.good;
    const mean = s.meanDelta;
    let y = 600;
    if (hits >= 10 || DEBUG) {
      const tendency = Math.abs(mean) < 0.012 ? '딱 맞음' : mean > 0 ? '늦게 치는 편' : '빨리 치는 편';
      text(this, cx, y - 20, `평균 오차 ${fmtMs(mean)} (${tendency}) · 흔들림 ±${Math.round(s.stdDelta * 1000)}ms`, 13, { color: COLORS.sub, bold: false });
    }
    if (hits >= 10 && Math.abs(mean) > 0.015) {
      const newMs = Math.round((clock.offsetSec + mean) * 1000);
      button(this, cx, y + 14, 320, 44, `싱크 보정값에 반영 (${fmtMs(clock.offsetSec)} → ${fmtMs(newMs / 1000)})`, () => {
        void saveCalibration(newMs).then(() => this.retry());
      }, { size: 13 });
      y += 40;
    }
    button(this, cx - 78, y + 80, 140, 60, '다시', () => this.retry(), { fill: COLORS.accent });
    button(this, cx + 78, y + 80, 140, 60, returnTo === 'Editor' ? '편집으로' : '메뉴', () => this.scene.start(returnTo));

    const ob = (window as unknown as { __ob?: Record<string, unknown> }).__ob;
    if (ob) ob.result = { grade, ...s };
  }

  private retry(): void {
    const { chart, returnTo } = this.data0;
    this.scene.start('Stage', { chart, returnTo } satisfies StageData);
  }
}
