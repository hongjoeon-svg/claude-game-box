// 메뉴 = 승진 스토리 화면. 직급 명함 + 챕터별 업무 목록(최고 평가, 잠금) + 하단 버튼.
// 아직 안 본 컷씬(입사·승진)이 있으면 먼저 그걸 보여 준다.

import Phaser from 'phaser';
import { COLORS, GAME_W } from '../config';
import { safeInsets } from '../platform/safeArea';
import { CUTSCENES } from '../progress/cutscenes';
import { UNLOCK_ALL, progress, resetProgress } from '../progress/save';
import {
  DEPARTMENTS,
  MAIN,
  RANKS,
  chapterCleared,
  chaptersCleared,
  currentRank,
  isUnlocked,
  pendingCutscene,
  type Chapter,
} from '../progress/story';
import type { StageGrade } from '../rhythm/Judge';
import { getChart } from '../rhythm/charts';
import { clock, engine } from '../services';
import { Person } from '../stage/art';
import { button, fmtMs, pressable, setupCamera, text, toast } from '../ui/ui';
import type { CutsceneData } from './CutsceneScene';
import type { StageData } from './RhythmStageScene';

const ROW = { w: 330, h: 46, step: 52, chapterH: 30 };
const FILLS = [0xe8473c, 0xd0613b, 0xb8743a, 0x7d8a3a, 0x3a8a6a, 0x3a6a8a];
export const GRADE_COLOR: Record<StageGrade, number> = { S: 0xffb400, A: COLORS.accent, B: 0x4f8fe0, C: 0x7d8597 };
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** 자동 테스트용 버튼 위치 (window.__ob.menu) */
interface MenuSpots {
  stages: Record<string, { x: number; y: number }>;
  editor: { x: number; y: number };
  calibration: { x: number; y: number };
}

export class MenuScene extends Phaser.Scene {
  private spots!: MenuSpots;

  constructor() {
    super('Menu');
  }

  create(): void {
    setupCamera(this);
    const p = progress();
    const cut = UNLOCK_ALL ? null : pendingCutscene(p);
    if (cut) {
      this.scene.start('Cutscene', { id: cut, next: 'Menu' } satisfies CutsceneData);
      return;
    }

    const cx = GAME_W / 2;
    const top = safeInsets(this.game.canvas).top;
    // 컷씬을 연타로 넘기다 메뉴가 바로 눌리지 않게 잠깐 입력을 막는다
    const guard = this.add.zone(cx, 422, GAME_W, 844).setInteractive().setDepth(1000);
    this.time.delayedCall(350, () => guard.destroy());
    this.spots = { stages: {}, editor: { x: 0, y: 0 }, calibration: { x: 0, y: 0 } };
    this.header(top);

    let y = top + 120;
    let n = 0;
    for (const ch of MAIN.chapters) {
      y = this.chapterHeader(ch, y);
      for (const id of ch.stages) {
        this.stageRow(id, n, y);
        y += ROW.step;
        n++;
      }
    }

    y += 8;
    const bw = 104;
    const b1 = { x: cx - bw - 6, y };
    const b2 = { x: cx, y };
    button(this, b1.x, y, bw, 46, '채보 편집', () => this.start('Editor'), { size: 15 });
    button(this, b2.x, y, bw, 46, '싱크 보정', () => this.start('Calibration'), { size: 15 });
    button(this, cx + bw + 6, y, bw, 46, '부서·설정', () => this.morePanel(), { size: 15 });
    this.spots.editor = b1;
    this.spots.calibration = b2;
    text(this, cx, y + 42, `싱크 보정값 ${fmtMs(clock.offsetSec)} · 블루투스 이어폰이면 보정을 다시`, 12, { color: '#6f7a94', bold: false });

    const ob = (window as unknown as { __ob?: Record<string, unknown> }).__ob;
    if (ob) {
      // 입력 막기가 풀린 뒤에 알려 준다 (프레임이 느리면 게임 시계도 느리게 간다)
      this.time.delayedCall(360, () => (ob.menu = this.spots));
      // 테스트: 메뉴에 없는 채보(예: 음원 파일 예제)도 바로 시작
      ob.play = (id: string) => this.start('Stage', { chart: getChart(id) } satisfies StageData);
    }
  }

  private header(top: number): void {
    const p = progress();
    const rank = currentRank(p);
    const done = chaptersCleared(p);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(20, top + 18, GAME_W - 40, 84, 14);
    g.fillStyle(COLORS.paper, 1).fillRoundedRect(20, top + 14, GAME_W - 40, 84, 14);
    g.fillStyle(COLORS.accent, 1).fillRoundedRect(20, top + 14, 10, 84, { tl: 14, bl: 14, tr: 0, br: 0 });
    const me = new Person(this, 74, top + 66, { shirt: 0x5b7bd5, scale: 0.72 });
    me.setFace(done >= MAIN.chapters.length ? 'happy' : 'normal');
    const name = text(this, 116, top + 40, `김${RANKS[rank]}`, 26, { color: COLORS.ink, origin: [0, 0.5] });
    text(this, 116 + name.width + 10, top + 42, MAIN.name, 13, { color: '#7a7365', origin: [0, 0.5], bold: false });

    let status: string;
    if (done >= MAIN.chapters.length) status = '전 업무 완료! 이제 정시 퇴근만 남았다';
    else {
      const ch = MAIN.chapters[done];
      const left = ch.stages.filter((id) => !['S', 'A', 'B'].includes(p.best[id]?.grade ?? '')).length;
      status = ch.stages.includes('remix') ? '팀장 승진 시험이 기다린다' : `다음 승진까지 업무 ${left}개 (B 이상)`;
    }
    text(this, 116, top + 74, status, 13, { color: '#3d4766', origin: [0, 0.5], bold: false });
  }

  private chapterHeader(ch: Chapter, y: number): number {
    const p = progress();
    const cleared = chapterCleared(p, ch);
    const unlocked = isUnlocked(p, ch.stages[0]);
    const hy = y + 10;
    text(this, 34, hy, `${cleared ? '✔ ' : ''}${ch.title}`, 14, { color: unlocked ? COLORS.sub : '#5d6884', origin: [0, 0.5] });
    if (p.seen.includes(ch.cutscene)) {
      const t = text(this, GAME_W - 34, hy, `▶ ${CUTSCENES[ch.cutscene].title} 다시 보기`, 12, { color: '#7c89a8', origin: [1, 0.5], bold: false });
      t.setInteractive({ useHandCursor: true }).on('pointerup', () => this.scene.start('Cutscene', { id: ch.cutscene, next: 'Menu' } satisfies CutsceneData));
    }
    return y + ROW.chapterH + ROW.h / 2 - 4;
  }

  private stageRow(id: string, n: number, y: number): void {
    const p = progress();
    const chart = getChart(id);
    const open = UNLOCK_ALL || isUnlocked(p, id);
    const best = p.best[id];
    const cx = GAME_W / 2;
    const w = ROW.w;
    const h = ROW.h;
    const remix = id === 'remix';
    const fill = remix ? 0x8a6a1f : FILLS[n % FILLS.length];

    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 12);
    g.fillStyle(open ? fill : 0x343c52, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    g.fillStyle(0x000000, 0.18).fillRoundedRect(-w / 2 + 6, -h / 2 + 6, 34, h - 12, 8);
    const parts: Phaser.GameObjects.GameObject[] = [g];
    parts.push(text(this, -w / 2 + 23, 0, remix ? '★' : String(n + 1), 16, { color: open ? '#ffffff' : '#6f7a94' }));
    parts.push(text(this, -w / 2 + 52, 0, chart.title, 18, { color: open ? '#ffffff' : '#6f7a94', origin: [0, 0.5] }));

    const rx = w / 2 - 28;
    if (!open) {
      parts.push(this.lock(rx, 0));
    } else if (best) {
      const col = GRADE_COLOR[best.grade];
      const seal = this.add.graphics();
      seal.fillStyle(0xffffff, 0.95).fillCircle(rx, 0, 17);
      seal.lineStyle(3, col, 1).strokeCircle(rx, 0, 15);
      parts.push(seal, text(this, rx, -1, best.grade, 18, { color: hex(col) }));
      parts.push(text(this, rx - 26, 0, `${Math.round(best.accuracy * 100)}%`, 12, { color: '#ffffffcc', origin: [1, 0.5], bold: false }));
    } else {
      const tag = this.add.graphics();
      tag.fillStyle(0xffd23f, 1).fillRoundedRect(rx - 22, -11, 44, 22, 11);
      parts.push(tag, text(this, rx, 0, 'NEW', 12, { color: COLORS.ink }));
    }
    const c = this.add.container(cx, y, parts);
    pressable(c, w, h, () => {
      if (open) this.start('Stage', { chart } satisfies StageData);
      else {
        this.tweens.add({ targets: c, x: cx + 6, duration: 40, yoyo: true, repeat: 2, onComplete: () => c.setX(cx) });
        toast(this, '앞 업무를 B 이상으로 끝내면 열려요', y - 40);
      }
    });
    this.spots.stages[id] = { x: cx, y };
  }

  private lock(x: number, y: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    g.lineStyle(3, 0x8a93a8, 1).beginPath().arc(x, y - 4, 6, Math.PI, 0).strokePath();
    g.fillStyle(0x8a93a8, 1).fillRoundedRect(x - 9, y - 4, 18, 14, 3);
    return g;
  }

  /** 부서 목록(추가 부서 팩 자리) + 기록 초기화 */
  private morePanel(): void {
    const cx = GAME_W / 2;
    const objs: Phaser.GameObjects.GameObject[] = [];
    const close = () => objs.forEach((o) => o.destroy());
    const dim = this.add.rectangle(cx, 422, GAME_W, 844, 0x000000, 0.6).setDepth(100).setInteractive();
    objs.push(dim);
    const g = this.add.graphics().setDepth(101);
    g.fillStyle(COLORS.panel, 1).fillRoundedRect(25, 200, GAME_W - 50, 420, 18);
    objs.push(g, text(this, cx, 236, '부서 이동', 22).setDepth(102));
    let y = 290;
    for (const d of DEPARTMENTS) {
      const cur = d.id === MAIN.id;
      const label = d.comingSoon ? `${d.name} · 추가 부서 (준비 중)` : `${d.name}${cur ? ' (현재 부서)' : ''}`;
      objs.push(
        button(this, cx, y, 300, 50, label, () => {
          if (d.comingSoon) toast(this, '추가 부서는 업데이트로 찾아올 예정이에요', 160);
          else close();
        }, { size: 15, fill: cur ? 0x3a6a8a : 0x343c52 }).setDepth(102),
      );
      y += 60;
    }
    objs.push(text(this, cx, y + 4, '부서마다 새로운 업무 6종 + 승진 스토리', 12, { color: COLORS.sub, bold: false }).setDepth(102));
    let armed = false;
    const reset = button(this, cx, 500, 300, 46, '진행 기록 초기화', () => {
      if (!armed) {
        armed = true;
        toast(this, '한 번 더 누르면 모든 평가·승진 기록이 지워집니다', 160, 2200);
        return;
      }
      void resetProgress().then(() => this.scene.restart());
    }, { size: 14, fill: 0x5a2f35 });
    objs.push(reset.setDepth(102));
    objs.push(button(this, cx, 572, 200, 50, '닫기', close, { size: 16 }).setDepth(102));
  }

  private start(key: string, data?: object): void {
    void engine.unlock().then(() => this.scene.start(key, data));
  }
}
