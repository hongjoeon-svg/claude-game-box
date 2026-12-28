// 리믹스 (팀장 승진 시험): 한 곡 안에서 업무가 바뀐다.
// 채보 events의 "view:<화면>" 구간마다 원래 스테이지 화면을 그대로 띄우고, 판정·콜백을 그 화면에 넘겨 준다.
//
// 화면 6개를 처음에 다 만들어 두고, 각 화면이 만든 오브젝트를 기록해 지금 구간만 보이게 한다.
// (화면 코드는 리믹스를 몰라도 된다: 자기 구간 노트만 든 채보를 받는다)

import Phaser from 'phaser';
import type { ScheduledEvent } from '../../audio/Scheduler';
import { ding, swish } from '../../audio/synth';
import { COLORS, GAME_W } from '../../config';
import type { Grade } from '../../rhythm/Judge';
import { splitRemix, type SubStage } from '../../rhythm/remix';
import { text } from '../../ui/ui';
import { StageView, type ViewDef } from '../StageView';
import { elevatorDef } from './elevator';
import { punchoutDef } from './punchout';
import { stampDef } from './stamp';
import { tabcloseDef } from './tabclose';
import { toastDef } from './toast';
import { typingDef } from './typing';

const PARTS: Record<string, { def: ViewDef; label: string; icon: string }> = {
  stamp: { def: stampDef, label: '결재 도장', icon: '📄' },
  elevator: { def: elevatorDef, label: '엘리베이터', icon: '🛗' },
  toast: { def: toastDef, label: '회식 건배', icon: '🍻' },
  tabclose: { def: tabcloseDef, label: '몰래 탭 닫기', icon: '🛒' },
  typing: { def: typingDef, label: '키보드 타자', icon: '⌨️' },
  punchout: { def: punchoutDef, label: '퇴근 카드', icon: '🕕' },
};

type GO = Phaser.GameObjects.GameObject & { setVisible?: (v: boolean) => unknown; visible?: boolean };

interface Part {
  sub: SubStage;
  view: StageView;
  label: string;
  icon: string;
  startT: number;
  endT: number;
  objs: GO[];
  /** 숨기기 전 보임 상태 (처음 켤 때 되돌림) */
  saved: Map<GO, boolean>;
}

class RemixView extends StageView {
  hint = '';
  private parts: Part[] = [];
  private active = -1;
  /** 전체 시점 인덱스 → [구간, 로컬 인덱스] */
  private where: [number, number][] = [];
  private banner!: Phaser.GameObjects.Container;
  private bannerTitle!: Phaser.GameObjects.Text;
  private bannerSub!: Phaser.GameObjects.Text;
  private step!: Phaser.GameObjects.Text;
  private introShown = false;

  protected build(): void {
    const subs = splitRemix(this.c.chart, this.c.points);
    subs.forEach((sub, si) => {
      const info = PARTS[sub.seg.view] ?? PARTS.stamp;
      const part: Part = {
        sub,
        view: info.def.create(),
        label: info.label,
        icon: info.icon,
        startT: this.sec(sub.seg.start),
        endT: this.sec(sub.seg.end),
        objs: [],
        saved: new Map(),
      };
      this.parts.push(part);
      sub.global.forEach((g, li) => (this.where[g] = [si, li]));
      this.capture(si, () => part.view.init({ ...this.c, chart: sub.chart, points: sub.points, releaseOf: sub.releaseOf }));
      if (si > 0) {
        for (const o of part.objs) {
          part.saved.set(o, o.visible !== false);
          o.setVisible?.(false);
        }
      }
    });

    // 업무 전환 배너 (리믹스 전용, 화면들 위)
    const s = this.scene;
    const top = this.c.top;
    const bg = s.add.graphics();
    bg.fillStyle(0x1b1f2a, 0.92).fillRoundedRect(-170, -40, 340, 80, 16);
    bg.lineStyle(3, 0xffd23f, 1).strokeRoundedRect(-170, -40, 340, 80, 16);
    this.bannerTitle = text(s, 0, -12, '', 24, { color: COLORS.gold });
    this.bannerSub = text(s, 0, 20, '', 13, { color: '#ffffff', bold: false });
    this.banner = s.add.container(GAME_W / 2, top + 150, [bg, this.bannerTitle, this.bannerSub]).setDepth(88).setAlpha(0);
    this.step = text(s, GAME_W - 20, top + 62, '', 13, { color: '#ffffff', origin: [1, 0.5] }).setDepth(89).setStroke('#1b1f2a', 4);
    this.activate(0, true);
  }

  /** fn 안에서 만들어진 오브젝트를 구간 si의 것으로 기록. 꺼진 구간이면 바로 숨긴다 */
  private capture<T>(si: number, fn: () => T): T {
    const events = this.scene.sys.events;
    const fresh: GO[] = [];
    const onAdd = (o: GO) => fresh.push(o);
    events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, onAdd);
    try {
      return fn();
    } finally {
      events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, onAdd);
      const part = this.parts[si];
      part.objs.push(...fresh);
      if (this.active >= 0 && si !== this.active) for (const o of fresh) o.setVisible?.(false);
    }
  }

  private activate(si: number, first = false): void {
    if (si === this.active) return;
    const prev = this.parts[this.active];
    if (prev) for (const o of prev.objs) if (o.scene) o.setVisible?.(false);
    this.active = si;
    const p = this.parts[si];
    for (const [o, v] of p.saved) if (o.scene) o.setVisible?.(v);
    p.saved.clear();
    this.hint = p.view.hint;
    this.popupY = p.view.popupY;
    this.step.setText(`업무 ${si + 1}/${this.parts.length}`);
    // 첫 배너는 곡이 시작할 때 (시작 카드 뒤에서 미리 사라지지 않게)
    if (!first) this.showBanner(`${p.icon} ${p.label}`, p.view.hint);
    if (!first) this.scene.cameras.main.flash(120, 255, 255, 255);
  }

  private showBanner(title: string, sub: string): void {
    this.bannerTitle.setText(title);
    this.bannerSub.setText(sub);
    const s = this.scene;
    s.tweens.killTweensOf(this.banner);
    this.banner.setAlpha(1).setScale(0.6);
    s.tweens.add({ targets: this.banner, scale: 1, duration: 220, ease: 'Back.Out' });
    s.tweens.add({ targets: this.banner, alpha: 0, delay: 1700, duration: 300 });
  }

  cues(): ScheduledEvent[] {
    const ev: ScheduledEvent[] = [];
    const ctx = this.c.audio;
    this.parts.forEach((p, si) => {
      // 각 화면 신호음은 자기 구간 안에서만
      for (const e of p.view.cues()) if (e.t >= p.startT - 1e-3 && e.t < p.endT) ev.push(e);
      if (si > 0) {
        ev.push({ t: p.startT - 0.5 * this.c.spb, play: (w, o) => swish(ctx, o, w) });
        ev.push({ t: p.startT, play: (w, o) => ding(ctx, o, w) });
      }
    });
    return ev;
  }

  private partAt(t: number): number {
    for (let i = this.parts.length - 1; i > 0; i--) if (t >= this.parts[i].startT) return i;
    return 0;
  }

  update(t: number): void {
    if (!this.introShown) {
      this.introShown = true;
      this.showBanner('팀장 승진 시험', `첫 업무: ${this.parts[0].label}`);
    }
    this.activate(this.partAt(t));
    const si = this.active;
    this.capture(si, () => this.parts[si].view.update(t));
  }

  /** 전체 인덱스의 판정을 그 노트가 속한 화면에 넘긴다 (구간이 막 바뀐 직후의 늦은 판정 포함) */
  private forward(index: number, fn: (v: StageView, local: number) => void): void {
    const w = this.where[index];
    if (!w) return;
    this.capture(w[0], () => fn(this.parts[w[0]].view, w[1]));
  }

  onHit(index: number, grade: 'perfect' | 'good', delta: number): void {
    this.forward(index, (v, i) => v.onHit(i, grade, delta));
  }

  onMiss(index: number): void {
    this.forward(index, (v, i) => v.onMiss(i));
  }

  onEmpty(t: number): void {
    const si = this.active;
    this.capture(si, () => this.parts[si].view.onEmpty(t));
  }

  onHoldStart(press: number, release: number): void {
    const r = this.where[release];
    this.forward(press, (v, i) => v.onHoldStart(i, r ? r[1] : -1));
  }

  onHoldEnd(release: number, grade: Grade, auto: boolean): void {
    this.forward(release, (v, i) => v.onHoldEnd(i, grade, auto));
  }

  onUp(t: number): void {
    const si = this.active;
    this.capture(si, () => this.parts[si].view.onUp(t));
  }

  onFinish(): void {
    const si = this.active;
    this.capture(si, () => this.parts[si].view.onFinish());
  }
}

export const remixDef: ViewDef = {
  create: () => new RemixView(),
  resultTitle: '승진 심사 결과',
  comments: {
    S: ['완벽해. 내일부터 내 자리 써도 되겠어.', '이런 인재가 왜 아직 과장이었지?'],
    A: ['합격이야. 축하하네, 김팀장!', '업무 전환이 매끄럽군. 팀 맡겨도 되겠어.'],
    B: ['아슬아슬했지만… 합격은 합격이지.', '좀 허둥댔지만 팀장 자격은 있네.'],
    C: ['이 정도로는 팀을 못 맡기지. 재시험!', '업무가 바뀔 때마다 멘붕이던데?'],
  },
};
