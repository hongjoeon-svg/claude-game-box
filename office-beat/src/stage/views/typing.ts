// 키보드 타자: 사내 메신저. 부장님이 4박 동안 "타닥 타닥" 리듬으로 메시지를 치면,
// 다음 4박에 똑같은 리듬으로 답장을 친다 (8박 한 사이클, 노트는 사이클 뒤 4박에).
// hold = "ㅋㅋㅋㅋ" (꾹 누르고 있는 동안 ㅋ이 계속 입력됨)

import Phaser from 'phaser';
import type { ScheduledEvent } from '../../audio/Scheduler';
import { keyClick, pluck } from '../../audio/synth';
import { COLORS, GAME_W } from '../../config';
import type { Grade } from '../../rhythm/Judge';
import { text } from '../../ui/ui';
import { Boss, sweat } from '../art';
import { StageView, mirrorCues, type ViewDef } from '../StageView';

const CYCLE = 8;
const LEAD = 4;
const SCRIPT: [string, string][] = [
  ['내일 회의 몇 시?', '넵 10시입니다'],
  ['자료는 다 됐나?', '거의 다 했습니다'],
  ['점심 뭐 먹지?', '김치찌개 어떠세요'],
  ['주말에 등산 갈까?', '아 그날 선약이…'],
  ['ㅋㅋ', 'ㅋㅋ'],
  ['이번 주 야근 가능?', '넵… 가능합니다…'],
  ['농담이야 ㅋㅋ', 'ㅎㅎ 감사합니다'],
  ['오늘은 일찍 퇴근해~', '넵!! 내일 뵙겠습니다'],
];

interface Cycle {
  k: number;
  boss: string;
  reply: string;
  presses: number[];
  /** 부장님 메시지 글자를 드러낼 시각들 (누름 - 4박) */
  bossTimes: number[];
  /** 누름 인덱스 → 성공 여부 (판정된 것만) */
  marks: Map<number, boolean>;
  typos: number;
  extra: string;
  bossBubble?: Phaser.GameObjects.Container;
  replyBubble?: Phaser.GameObjects.Container;
}

/** 글자들을 n조각으로 나눈 누적 길이 */
function chunkEnds(s: string, n: number): number[] {
  const chars = [...s];
  return Array.from({ length: n }, (_, i) => Math.round((chars.length * (i + 1)) / n));
}

class TypingView extends StageView {
  readonly hint = '부장님이 친 리듬 그대로 따라 치기! ㅋㅋㅋ는 꾹~';
  popupY = 470;
  private cycles: Cycle[] = [];
  private status!: Phaser.GameObjects.Text;
  private keys: Phaser.GameObjects.Rectangle[] = [];
  private flash = new Map<Phaser.GameObjects.Rectangle, number>();
  private boss!: Boss;
  private holding: Cycle | null = null;
  private nextK = 0;
  private lastT = 0;
  private shown = -1;

  protected build(): void {
    const s = this.scene;
    const top = this.c.top;
    this.buildCycles();

    s.add.rectangle(GAME_W / 2, 0, GAME_W, 844, 0x2b3242).setOrigin(0.5, 0);
    // 메신저 창
    const win = s.add.graphics();
    win.fillStyle(0x000000, 0.3).fillRoundedRect(18, top + 66, 354, 500, 16);
    win.fillStyle(0xb2c7d9, 1).fillRoundedRect(14, top + 60, 354, 500, 16);
    win.fillStyle(0x3d4766, 1).fillRoundedRect(14, top + 60, 354, 46, { tl: 16, tr: 16, bl: 0, br: 0 });
    text(s, 70, top + 83, '김부장', 16, { origin: [0, 0.5] });
    text(s, 132, top + 84, '· 사내 메신저', 12, { color: '#c3cbe0', origin: [0, 0.5], bold: false });
    this.boss = new Boss(s, 42, top + 82, 0.18, 1);
    // 헤더 밖으로 나온 몸통은 가린다
    s.add.rectangle(42, top + 108, 40, 16, 0xb2c7d9);
    this.boss.moveBubble(260, top + 140);
    this.status = text(s, GAME_W / 2, top + 540, '', 13, { color: '#3d4766' });

    // 키보드
    const kb = s.add.graphics();
    kb.fillStyle(0x1e2330, 1).fillRoundedRect(10, 600, 370, 190, 14);
    const rows = [10, 9, 7];
    rows.forEach((n, r) => {
      const w = 32;
      const x0 = GAME_W / 2 - (n * (w + 4)) / 2 + w / 2;
      for (let i = 0; i < n; i++) this.keys.push(s.add.rectangle(x0 + i * (w + 4), 630 + r * 44, w, 38, 0x3a4152).setStrokeStyle(1, 0x535b70));
    });
    this.keys.push(s.add.rectangle(GAME_W / 2, 762, 180, 36, 0x3a4152).setStrokeStyle(1, 0x535b70)); // 스페이스
    const labels = 'ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔㅁㄴㅇㄹㅎㅗㅓㅏㅣㅋㅌㅊㅍㅠㅜㅡ';
    [...labels].forEach((ch, i) => {
      const k = this.keys[i];
      if (k) text(s, k.x, k.y, ch, 13, { color: '#c3cbe0', bold: false });
    });
  }

  private buildCycles(): void {
    const byK = new Map<number, number[]>();
    this.pressIndices().forEach((i) => {
      const k = Math.floor(this.c.points[i].beat / CYCLE);
      byK.set(k, [...(byK.get(k) ?? []), i]);
    });
    let n = 0;
    for (const [k, presses] of [...byK.entries()].sort((a, b) => a[0] - b[0])) {
      const hasHold = presses.some((i) => this.releaseFor(i) >= 0);
      let pair = SCRIPT[n % SCRIPT.length];
      if (hasHold && !pair[0].includes('ㅋ')) pair = [pair[0] + ' ㅋ', pair[1] + ' ㅋ'];
      n++;
      this.cycles.push({
        k,
        boss: pair[0],
        reply: pair[1],
        presses,
        bossTimes: presses.map((i) => this.c.points[i].time - LEAD * this.c.spb),
        marks: new Map(),
        typos: 0,
        extra: '',
      });
    }
  }

  cues(): ScheduledEvent[] {
    const ctx = this.c.audio;
    const ev = mirrorCues(this.c, LEAD, (p, w, o) => {
      if (p.kind === 'press') keyClick(ctx, o, w, 0.45);
    });
    // 부장님 홀드: 뗄 때까지 "ㅋㅋㅋ" 연타
    this.c.points.forEach((p, r) => {
      const press = this.c.releaseOf[r];
      if (press < 0) return;
      const from = this.c.points[press].time - LEAD * this.c.spb;
      const to = p.time - LEAD * this.c.spb;
      for (let t = from + this.c.spb / 4; t < to - 0.02; t += this.c.spb / 4) ev.push({ t, play: (w, o) => keyClick(ctx, o, w, 0.25) });
    });
    // 부장님 메시지 전송 "띵"
    for (const c of this.cycles) ev.push({ t: this.sec(c.k * CYCLE + LEAD - 0.5), play: (w, o) => pluck(ctx, o, w, 1568, 0.05, 0.12) });
    return ev;
  }

  private bubble(x: number, y: number, mine: boolean): Phaser.GameObjects.Container {
    const s = this.scene;
    const g = s.add.graphics();
    const t = text(s, 0, 0, '', 16, { color: COLORS.ink, wrap: 220 });
    return s.add.container(x, y, [g, t]).setData('mine', mine);
  }

  private setBubble(b: Phaser.GameObjects.Container, str: string, red = false): void {
    const g = b.getAt(0) as Phaser.GameObjects.Graphics;
    const t = b.getAt(1) as Phaser.GameObjects.Text;
    const key = `${red ? 1 : 0}${str}`;
    if (b.getData('key') === key) return;
    b.setData('key', key);
    t.setText(str || ' ');
    const mine = b.getData('mine') as boolean;
    const w = Math.max(40, t.width + 24);
    const h = t.height + 16;
    t.setX(mine ? -w / 2 : w / 2);
    g.clear();
    g.fillStyle(mine ? 0xfee500 : 0xffffff, 1).fillRoundedRect(mine ? -w : 0, -h / 2, w, h, 12);
    if (red) g.lineStyle(2, COLORS.accent, 1).strokeRoundedRect(mine ? -w : 0, -h / 2, w, h, 12);
  }

  private cycleAt(t: number): Cycle | undefined {
    const b = (t - this.c.chart.offsetMs / 1000) / this.c.spb;
    const k = Math.floor(b / CYCLE);
    return this.cycles.find((c) => c.k === k);
  }

  update(t: number): void {
    this.lastT = t;
    const top = this.c.top;
    const cur = this.cycleAt(t);
    // 새 사이클 → 이전 대화는 위로 밀기
    if (cur && cur.k !== this.shown) {
      this.shown = cur.k;
      for (const c of this.cycles) {
        for (const b of [c.bossBubble, c.replyBubble]) {
          if (!b || c === cur) continue;
          if (b.y - 200 < top + 130) b.destroy();
          else this.scene.tweens.add({ targets: b, y: b.y - 200, alpha: 0.6, duration: 200 });
        }
      }
      cur.bossBubble = this.bubble(30, top + 330, false);
      cur.replyBubble = this.bubble(352, top + 420, true).setVisible(false);
    }
    if (cur?.bossBubble) {
      const shown = cur.bossTimes.filter((x) => x <= t).length;
      const ends = chunkEnds(cur.boss, cur.presses.length);
      const chars = [...cur.boss];
      this.setBubble(cur.bossBubble, chars.slice(0, shown ? ends[shown - 1] : 0).join(''));
      cur.bossBubble.setVisible(shown > 0);
      const b = (t - this.c.chart.offsetMs / 1000) / this.c.spb - cur.k * CYCLE;
      const mine = b >= LEAD;
      if (this.status.getData('mine') !== mine) {
        // setColor는 매번 글자 텍스처를 다시 그리므로 바뀔 때만
        this.status.setData('mine', mine);
        this.status.setText(mine ? '▶ 내 차례! 같은 리듬으로' : '김부장님이 입력 중…').setColor(mine ? '#c0392b' : '#3d4766');
      }
      if (b >= LEAD - 0.5) cur.replyBubble?.setVisible(true);
    } else if (this.status.text) {
      this.status.setText('');
      this.status.setData('mine', null);
    }
    if (cur?.replyBubble?.visible) this.renderReply(cur);

    if (this.holding && t >= this.nextK) {
      this.holding.extra += 'ㅋ';
      keyClick(this.c.audio, this.c.sfx, this.now, 0.2, true);
      this.flashKey(19);
      this.nextK = t + this.c.spb / 4;
      this.renderReply(this.holding);
    }
    const now = performance.now();
    for (const [k, at] of this.flash) {
      if (now - at > 90) {
        k.setFillStyle(0x3a4152);
        this.flash.delete(k);
      }
    }
    this.boss.update();
  }

  private renderReply(c: Cycle): void {
    if (!c.replyBubble) return;
    const ends = chunkEnds(c.reply, c.presses.length);
    const chars = [...c.reply];
    // 맞힌 누름은 자기 몫의 글자, 놓친 누름은 오타 "ㅁ"
    let body = '';
    c.presses.forEach((pi, j) => {
      const ok = c.marks.get(pi);
      if (ok === undefined) return;
      body += ok ? chars.slice(j ? ends[j - 1] : 0, ends[j]).join('') : 'ㅁ';
    });
    body += c.extra + 'ㅁ'.repeat(c.typos);
    const bad = c.typos > 0 || [...c.marks.values()].includes(false);
    this.setBubble(c.replyBubble, body + (c.marks.size < c.presses.length ? '|' : ''), bad);
  }

  private flashKey(i?: number): void {
    const k = this.keys[i ?? Phaser.Math.Between(0, this.keys.length - 2)];
    k.setFillStyle(0xffd23f);
    this.flash.set(k, performance.now());
  }

  private cycleOf(index: number): Cycle | undefined {
    return this.cycles.find((c) => c.presses.includes(index));
  }

  onHit(index: number, grade: 'perfect' | 'good'): void {
    keyClick(this.c.audio, this.c.sfx, this.now, grade === 'perfect' ? 0.5 : 0.35, true);
    this.flashKey();
    const c = this.cycleOf(index);
    if (!c) return;
    c.marks.set(index, true);
    this.renderReply(c);
    if (c.marks.size === c.presses.length && ![...c.marks.values()].includes(false)) this.boss.react(0.4);
  }

  onEmpty(): void {
    keyClick(this.c.audio, this.c.sfx, this.now, 0.25, true);
    this.flashKey(this.keys.length - 1);
  }

  onMiss(index: number): void {
    const c = this.cycleOf(index);
    if (!c) return;
    c.marks.set(index, false);
    this.renderReply(c);
    this.boss.react(-0.35);
    sweat(this.scene, 330, this.c.top + 380);
    if ([...c.marks.values()].filter((x) => !x).length === 1 && !this.boss.talking) this.boss.say(['오타 났네?', '뭐라는 건가?', '…?'], 900);
  }

  onHoldStart(press: number): void {
    this.holding = this.cycleOf(press) ?? null;
    this.nextK = this.lastT + this.c.spb / 4;
  }

  onHoldEnd(r: number, grade: Grade): void {
    const c = this.cycleOf(this.c.releaseOf[r]);
    this.holding = null;
    if (c && grade === 'miss') {
      c.typos++;
      this.renderReply(c);
    } else if (c) this.boss.react(0.3);
  }

  onFinish(): void {
    this.status.setText('김부장님이 퇴장했습니다').setColor('#3d4766');
  }
}

export const typingDef: ViewDef = {
  create: () => new TypingView(),
  resultTitle: '메신저 로그아웃',
  comments: {
    S: ['답장 속도 칼같네. 근데 퇴근 후엔 안 봐도 돼.', '자네 타자 소리가 음악 같더군.'],
    A: ['답장 빠르고 좋아. 오타 몇 개는 봐주지.', '\'넵\' 타이밍이 아주 훌륭해.'],
    B: ['자네 답장이 자꾸 반 박자 늦어.', '\'넴\'이 뭔가? \'넵\'이지.'],
    C: ['읽씹은 예의가 아니지 않나?', 'ㅁㅁㅁㅁ? 이게 무슨 뜻이지?'],
  },
};
