// 도감: 부적 / 족보 / 보스 탭. 아직 못 본 것은 ???, 잠긴 부적은 🔒.
import Phaser from 'phaser';
import { BOSS_IDS, BOSSES, type BossDef } from '../core/bosses';
import { lockedRelics } from '../core/profile';
import { RARITY_LABEL, RELIC_IDS, RELICS } from '../core/relics';
import { YAKU_NAMES, YAKU_ORDER } from '../core/yaku';
import type { YakuId } from '../core/types';
import { session } from '../game/session';
import { H, W, safeInsets, setupCamera, textStyle } from '../layout';
import { Button } from '../ui/Button';
import { showModal } from '../ui/Modal';

const PAD = 14;
type Tab = 'relic' | 'yaku' | 'boss';

const YAKU_DESC: Record<YakuId, string> = {
  gwang: '광 3장: 삼광 3점 (비광 끼면 2점)\n광 4장: 사광 4점 · 광 5장: 오광 15점',
  godori: '2·4·8월 열끗(새 세 마리) 모으기: 5점',
  hongdan: '1·2·3월 홍단 띠 3장: 3점',
  cheongdan: '6·9·10월 청단 띠 3장: 3점',
  chodan: '4·5·7월 초단 띠 3장: 3점',
  yeol: '열끗 5장부터 1점, 한 장 더할 때마다 +1',
  tti: '띠 5장부터 1점, 한 장 더할 때마다 +1',
  pi: '피 10장부터 1점, 한 장 더할 때마다 +1 (쌍피는 2장)',
};

export class CollectionScene extends Phaser.Scene {
  private tab: Tab = 'relic';
  private layer!: Phaser.GameObjects.Container;
  private tabBtns = new Map<Tab, Button>();
  private top = 0;

  constructor() {
    super('Collection');
  }

  create() {
    setupCamera(this);
    this.cameras.main.fadeIn(200, 0, 0, 0);
    this.tabBtns.clear();
    const inset = safeInsets();
    this.add.rectangle(W / 2, H / 2, W, H, 0x1a2a33);
    let y = inset.top + 4;
    this.add.text(PAD, y + 18, '📖 도감', textStyle(22, '#ffffff', { fontStyle: 'bold' })).setOrigin(0, 0.5);
    new Button(this, W - PAD - 40, y + 18, 80, 36, '◀ 뒤로', () => this.scene.start('Title'));
    y += 44;

    const p = session.profile;
    const stats = `런 ${p.runs}회 · 엔딩 ${p.wins}회 · 최고 ${p.bestRound}판 · 최고 점수 ${p.bestScore.toLocaleString('ko-KR')}`;
    this.add.text(W / 2, y, stats, textStyle(12, '#90a4ae')).setOrigin(0.5);
    y += 24;

    const tabs: [Tab, string][] = [
      ['relic', `부적 ${p.seenRelics.length}/${RELIC_IDS.length}`],
      ['yaku', `족보 ${p.seenYaku.length}/${YAKU_ORDER.length}`],
      ['boss', `보스 ${p.bossesBeaten.length}/${BOSS_IDS.length}`],
    ];
    const tw = (W - PAD * 2 - 12) / 3;
    tabs.forEach(([t, label], i) => {
      const b = new Button(this, PAD + tw / 2 + i * (tw + 6), y + 18, tw, 36, label, () => this.show(t));
      this.tabBtns.set(t, b);
    });
    y += 46;
    this.top = y;
    this.layer = this.add.container(0, 0);
    this.show(this.tab);
  }

  private show(tab: Tab) {
    this.tab = tab;
    for (const [t, b] of this.tabBtns) b.setOn(t === tab);
    this.layer.removeAll(true);
    if (tab === 'relic') this.drawRelics();
    else if (tab === 'yaku') this.drawYaku();
    else this.drawBosses();
  }

  /** 정사각형 칸 격자 */
  private grid(n: number, cols: number, draw: (i: number, x: number, y: number, size: number) => void) {
    const gap = 8;
    const size = Math.floor((W - PAD * 2 - gap * (cols - 1)) / cols);
    for (let i = 0; i < n; i++) {
      const x = PAD + (i % cols) * (size + gap);
      const y = this.top + Math.floor(i / cols) * (size + gap);
      draw(i, x, y, size);
    }
  }

  private cell(x: number, y: number, size: number, icon: string, name: string, known: boolean, color: number, onTap: () => void) {
    const g = this.add.graphics();
    g.fillStyle(known ? 0x263238 : 0x1c262b).fillRoundedRect(x, y, size, size, 10);
    g.lineStyle(2, color, known ? 0.9 : 0.25).strokeRoundedRect(x, y, size, size, 10);
    const ic = this.add.text(x + size / 2, y + size * 0.4, icon, textStyle(Math.round(size * 0.36))).setOrigin(0.5);
    if (!known) ic.setAlpha(0.5);
    const nm = this.add
      .text(x + size / 2, y + size - 12, name, textStyle(10, known ? '#eceff1' : '#607d8b', { align: 'center' }))
      .setOrigin(0.5);
    if (nm.width > size - 6) nm.setScale((size - 6) / nm.width);
    const hit = this.add.rectangle(x + size / 2, y + size / 2, size, size, 0, 0).setInteractive({ useHandCursor: true });
    hit.on('pointerup', onTap);
    this.layer.add([g, ic, nm, hit]);
  }

  private drawRelics() {
    const p = session.profile;
    const locked = lockedRelics(p);
    const color = { common: 0x90a4ae, uncommon: 0x4fc3f7, rare: 0xffb300 } as const;
    this.grid(RELIC_IDS.length, 5, (i, x, y, size) => {
      const id = RELIC_IDS[i];
      const r = RELICS[id];
      const seen = p.seenRelics.includes(id);
      const isLocked = locked.includes(id);
      const icon = seen ? r.icon : isLocked ? '🔒' : '❔';
      const name = seen ? r.name : isLocked ? '잠김' : '???';
      this.cell(x, y, size, icon, name, seen, color[r.rarity], () =>
        showModal(this, {
          icon,
          title: seen ? r.name : isLocked ? '잠긴 부적' : '???',
          subtitle: `${RARITY_LABEL[r.rarity]} 부적`,
          body: seen ? r.description : isLocked ? '엔딩을 한 번 보면 상점에 나와요.' : '상점에서 사면 도감에 기록돼요.',
          buttons: [{ label: '닫기' }],
        }),
      );
    });
  }

  private drawYaku() {
    const p = session.profile;
    const rowH = 62;
    YAKU_ORDER.forEach((id, i) => {
      const y = this.top + i * (rowH + 6);
      const done = p.seenYaku.includes(id);
      const g = this.add.graphics();
      g.fillStyle(done ? 0x263238 : 0x1c262b).fillRoundedRect(PAD, y, W - PAD * 2, rowH, 10);
      g.lineStyle(2, done ? 0xffd54f : 0x455a64, done ? 0.8 : 0.4).strokeRoundedRect(PAD, y, W - PAD * 2, rowH, 10);
      const mark = this.add.text(PAD + 22, y + rowH / 2, done ? '✅' : '⬜', textStyle(18)).setOrigin(0.5);
      const name = this.add.text(PAD + 44, y + 8, YAKU_NAMES[id], textStyle(15, done ? '#ffe082' : '#90a4ae', { fontStyle: 'bold' }));
      const desc = this.add.text(PAD + 44, y + 28, YAKU_DESC[id], textStyle(11, '#b0bec5', { wordWrap: { width: W - PAD * 2 - 54 } }));
      this.layer.add([g, mark, name, desc]);
    });
  }

  private drawBosses() {
    const p = session.profile;
    this.grid(BOSS_IDS.length, 4, (i, x, y, size) => {
      const id = BOSS_IDS[i];
      const b = BOSSES[id] as BossDef;
      const beaten = p.bossesBeaten.includes(id);
      this.cell(x, y, size, beaten ? b.icon : '❔', beaten ? b.name : b.final ? '최종 ???' : '???', beaten, b.final ? 0xef5350 : 0xce93d8, () =>
        showModal(this, {
          icon: beaten ? b.icon : '❔',
          title: beaten ? b.name : '???',
          subtitle: b.final ? '최종 보스 (8판)' : '보스 (3·6판 …)',
          body: beaten ? b.description : '쓰러뜨리면 도감에 기록돼요.',
          buttons: [{ label: '닫기' }],
        }),
      );
    });
  }
}
