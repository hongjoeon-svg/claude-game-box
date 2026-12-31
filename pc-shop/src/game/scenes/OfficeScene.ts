// 영업 외 화면: 아침(입고·특가) / 마감 정산 / 도매 주문
import Phaser from 'phaser';
import {
  CATEGORIES, MAX_SHOP_LEVEL, SHOP, TIER_UNLOCK_REP, formatWon, levelDef, nextUnlock, restockSoldPlan, stockOf, totalUnits,
  type Catalog, type Category, type DaySummary, type Inventory, type MorningReport, type Part, type ShopSession,
} from '../../core';
import { COLOR, H, W, ZOOM, measureSafeArea, type SafeArea } from '../config';
import { decorImage, partIcon } from '../assets';
import { SHORT_LABEL, keySpec } from '../format';
import { Button, dimmer, roundRect, text } from '../ui';
import { toast } from '../views/Popups';
import { audio, sfx } from '../audio';
import { tutorial } from '../views/Coach';
import { settingsButton } from '../views/SettingsPanel';
import { buzzLabel } from '../../core';

export type OfficeMode =
  | { mode: 'morning' }
  | { mode: 'settlement'; summary: DaySummary }
  | { mode: 'wholesale'; summary?: DaySummary };

const PAD = 16;
const ROW_H = 66;

export class OfficeScene extends Phaser.Scene {
  private cat!: Catalog;
  private session!: ShopSession;
  private safe: SafeArea = { top: 0, bottom: 0 };
  private layer!: Phaser.GameObjects.Container;
  private cleanup: (() => void)[] = [];
  /** 오늘 밤 도매 장바구니 (탭을 오가도 유지) */
  private cart: Inventory = {};

  constructor() { super('office'); }

  create(data: OfficeMode) {
    this.cameras.main.setZoom(ZOOM).centerOn(W / 2, H / 2);
    this.cat = this.registry.get('catalog');
    this.session = this.registry.get('session');
    this.safe = measureSafeArea(this.game.canvas);
    this.add.rectangle(0, 0, W, H, COLOR.bg).setOrigin(0);
    this.layer = this.add.container(0, 0);
    this.events.once('shutdown', () => this.clear());
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__office = this;

    this.cart = {};
    audio.playBgm('office');
    const m = data?.mode ?? 'morning';
    if (m === 'settlement') this.showSettlement((data as { summary: DaySummary }).summary);
    else if (m === 'wholesale') this.showWholesale();
    else this.showMorning();
    this.cameras.main.fadeIn(220, 243, 235, 221);
  }

  private clear() {
    for (const f of this.cleanup) f();
    this.cleanup = [];
    this.tweens.killTweensOf(this.layer.list);
    this.layer.removeAll(true);
  }

  private go(next: () => void) {
    this.cameras.main.fadeOut(160, 243, 235, 221);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.clear();
      next();
      this.cameras.main.fadeIn(200, 243, 235, 221);
    });
  }

  private card(x: number, y: number, w: number, h: number, fill: number = 0xffffff) {
    const g = this.add.graphics();
    roundRect(g, x, y + 2, w, h, 16, 0x000000, undefined, 1, 0.06);
    roundRect(g, x, y, w, h, 16, fill, COLOR.panelLine, 1);
    this.layer.add(g);
    return g;
  }

  private t(x: number, y: number, s: string, o: Parameters<typeof text>[4] = {}) {
    const obj = text(this, x, y, s, o);
    this.layer.add(obj);
    return obj;
  }

  // ── 아침 ────────────────────────────────────────────────────

  private showMorning() {
    const report: MorningReport = this.session.startDay();
    const s = this.session.state;
    let y = this.safe.top + 36;
    sfx('morning');
    this.layer.add(settingsButton(this, W - PAD - 20, this.safe.top + 30));

    this.t(W / 2, y, report.day === 1 ? '🎉 개업 첫날' : `☀️ ${report.day}일차 아침`, { size: 24, bold: true }).setOrigin(0.5, 0);
    y += 40;
    this.t(W / 2, y, `10:00 오픈 · 18:30 이후엔 손님이 안 와요`, { size: 13, color: COLOR.sub }).setOrigin(0.5, 0);
    y += 34;

    // 입고 내역
    const delivered = Object.entries(report.delivered).filter(([, n]) => n > 0);
    const listH = Math.min(6, delivered.length) * 26 + (delivered.length > 6 ? 24 : 0);
    const boxH = 50 + (delivered.length ? listH : 22);
    const deliveredR = { x: PAD, y, w: W - PAD * 2, h: boxH };
    this.card(PAD, y, W - PAD * 2, boxH);
    this.t(PAD + 16, y + 14, report.day === 1 ? '📦 개업 축하 기본 부품 입고' : '📦 오늘 아침 입고', { size: 15, bold: true });
    if (delivered.length) {
      this.t(W - PAD - 16, y + 16, `${totalUnits(report.delivered)}개`, { size: 13, bold: true, color: COLOR.accentDark }).setOrigin(1, 0);
      delivered.slice(0, 6).forEach(([id, n], i) => {
        const p = this.cat.byId.get(id)!;
        const ry = y + 46 + i * 26;
        this.layer.add(partIcon(this, PAD + 28, ry + 9, p.icon, p.color, 20));
        this.t(PAD + 46, ry, p.name, { size: 13 });
        this.t(W - PAD - 16, ry, `+${n}`, { size: 13, bold: true, color: COLOR.ok }).setOrigin(1, 0);
      });
      if (delivered.length > 6) this.t(PAD + 46, y + 46 + 6 * 26, `외 ${delivered.length - 6}종`, { size: 12, color: COLOR.sub });
    } else {
      this.t(PAD + 16, y + 44, '어젯밤 주문한 부품이 없어요', { size: 13, color: COLOR.sub });
    }
    y += boxH + 14;

    // 오늘의 특가
    let dealR: { x: number; y: number; w: number; h: number } | undefined;
    if (report.deal) {
      dealR = { x: PAD, y, w: W - PAD * 2, h: 84 };
      const p = this.cat.byId.get(report.deal.partId)!;
      this.card(PAD, y, W - PAD * 2, 84, 0xfff1d6);
      this.t(PAD + 16, y + 12, `🏷️ 오늘의 도매 특가  -${Math.round(report.deal.discount * 100)}%`, { size: 14, bold: true, color: 0xb5651d });
      this.layer.add(partIcon(this, PAD + 34, y + 54, p.icon, p.color, 30));
      this.t(PAD + 60, y + 40, p.name, { size: 14, bold: true });
      this.t(PAD + 60, y + 60, `${formatWon(p.cost)} → ${formatWon(this.session.unitWholesale(p))}  (마감 후 주문 때 적용)`, { size: 11.5, color: COLOR.sub });
      y += 98;
    }

    // 가게 현황
    this.card(PAD, y, W - PAD * 2, 130);
    const row = (ry: number, a: string, b: string, color: number = COLOR.ink) => {
      this.t(PAD + 16, ry, a, { size: 13, color: COLOR.sub });
      this.t(W - PAD - 16, ry, b, { size: 14, bold: true, color }).setOrigin(1, 0);
    };
    row(y + 14, '보유 현금', formatWon(s.money), s.money < 0 ? COLOR.bad : COLOR.ink);
    row(y + 40, '평판', `⭐ ${s.reputation}`);
    const nu = nextUnlock(this.cat, s.reputation);
    row(y + 66, '입소문', `${buzzLabel(s.buzz)} (★${s.buzz.toFixed(1)})`, s.buzz >= 4.2 ? COLOR.ok : s.buzz < 3.6 ? COLOR.bad : COLOR.ink);
    row(y + 92, '다음 해금', nu ? `${nu.label} (평판 ${nu.rep})` : '모두 해금!', COLOR.accentDark);
    y += 144;

    this.t(W / 2, y, `오늘 임대료 ${formatWon(this.session.rent)}는 마감 때 나가요`, { size: 12, color: COLOR.sub }).setOrigin(0.5, 0);

    const btnY = H - this.safe.bottom - 44;
    this.layer.add(new Button(this, W / 2, btnY, { w: W - PAD * 2, h: 56, label: '🔑 가게 문 열기', size: 18 }, () => {
      this.cameras.main.fadeOut(200, 243, 235, 221);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('shop'));
    }));
    const openR = { x: PAD, y: btnY - 28, w: W - PAD * 2, h: 56 };
    if (report.day === 1) {
      tutorial(this, 'welcome', [
        { title: '어서 오세요, 사장님! 👋', text: '용산 전자상가에 작은 PC 가게를 열었어요.\n손님이 원하는 PC를 조립해서 팔고, 평판을 쌓아 가게를 키워 봐요!' },
        { rect: deliveredR, title: '📦 재고', text: '부품은 가게에 재고가 있어야 팔 수 있어요. 오늘은 개업 축하로 기본 부품이 2개씩 들어왔어요.\n모자라면 영업 중에 퀵으로 시킬 수도 있어요 (조금 비싸요).' },
        { rect: openR, text: '준비됐으면 가게 문을 열어요! 하루는 10:00에 시작해요.' },
      ]);
    } else if (dealR) {
      tutorial(this, 'morning2', [
        { rect: dealR, title: '🏷️ 오늘의 특가', text: '매일 도매 부품 하나가 할인돼요. 마감 후 도매 주문 때 싸게 들여올 수 있어요.' },
      ]);
    }
  }

  // ── 마감 정산 ────────────────────────────────────────────────

  private showSettlement(sum: DaySummary) {
    let y = this.safe.top + 30;
    this.t(W / 2, y, `🌙 ${sum.day}일차 마감`, { size: 24, bold: true }).setOrigin(0.5, 0);
    y += 38;
    const avg = sum.sold ? `평균 ★${sum.avgStars.toFixed(1)}` : '판매 없음';
    this.t(W / 2, y, `손님 ${sum.served}명 · 판매 ${sum.sold}건 · ${avg}${sum.bootFails ? ` · 부팅 실패 ${sum.bootFails}회` : ''}`, { size: 13, color: COLOR.sub }).setOrigin(0.5, 0);
    y += 32;

    // 손익
    const lines: [string, number, boolean?][] = [
      ['매출', sum.revenue],
      ['판매한 부품 원가', -sum.cogs],
      ['퀵 주문 추가비', -sum.quickExtra],
      ['임대료', -sum.rent],
    ];
    const boxH = 44 + lines.length * 30 + 46;
    const ledgerR = { x: PAD, y, w: W - PAD * 2, h: boxH };
    this.card(PAD, y, W - PAD * 2, boxH);
    this.t(PAD + 16, y + 14, '📒 오늘 장부', { size: 15, bold: true });
    this.layer.add(settingsButton(this, W - PAD - 20, this.safe.top + 26));
    lines.forEach(([label, v], i) => {
      const ry = y + 46 + i * 30;
      this.t(PAD + 16, ry, label, { size: 14, color: COLOR.sub });
      const val = this.t(W - PAD - 16, ry, `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatWon(Math.abs(v))}`, { size: 15, bold: true, color: v < 0 ? COLOR.bad : COLOR.ink }).setOrigin(1, 0);
      val.setAlpha(0);
      this.tweens.add({ targets: val, alpha: 1, x: { from: val.x + 12, to: val.x }, delay: 150 + i * 160, duration: 200, onStart: () => sfx('tap') });
    });
    const ly = y + 46 + lines.length * 30;
    const g = this.add.graphics();
    g.lineStyle(1, COLOR.panelLine, 1).lineBetween(PAD + 16, ly - 4, W - PAD - 16, ly - 4);
    this.layer.add(g);
    this.t(PAD + 16, ly + 6, '순이익', { size: 16, bold: true });
    const net = this.t(W - PAD - 16, ly + 4, `${sum.netProfit >= 0 ? '+' : '−'}${formatWon(Math.abs(sum.netProfit))}`, { size: 20, bold: true, color: sum.netProfit >= 0 ? COLOR.ok : COLOR.bad }).setOrigin(1, 0);
    net.setAlpha(0);
    this.tweens.add({
      targets: net, alpha: 1, scale: { from: 1.3, to: 1 }, delay: 150 + lines.length * 160, duration: 260, ease: 'Back.Out',
      onStart: () => sfx(sum.netProfit >= 0 ? 'cash' : 'sad'),
    });
    y += boxH + 12;

    // 평판·현금·입소문
    this.card(PAD, y, W - PAD * 2, 104);
    const repD = sum.repAfter - sum.repBefore;
    this.t(PAD + 16, y + 14, '평판', { size: 14, color: COLOR.sub });
    this.t(W - PAD - 16, y + 12, `⭐ ${sum.repBefore} → ${sum.repAfter} (${repD >= 0 ? '+' : ''}${repD})`, { size: 15, bold: true, color: repD > 0 ? COLOR.ok : repD < 0 ? COLOR.bad : COLOR.ink }).setOrigin(1, 0);
    this.t(PAD + 16, y + 44, '보유 현금', { size: 14, color: COLOR.sub });
    this.t(W - PAD - 16, y + 42, formatWon(sum.moneyAfter), { size: 15, bold: true, color: sum.moneyAfter < 0 ? COLOR.bad : COLOR.ink }).setOrigin(1, 0);
    this.t(PAD + 16, y + 74, '입소문', { size: 14, color: COLOR.sub });
    this.t(W - PAD - 16, y + 72, `${buzzLabel(sum.buzz)} (★${sum.buzz.toFixed(1)})`, { size: 15, bold: true, color: sum.buzz >= 4.2 ? COLOR.ok : sum.buzz < 3.6 ? COLOR.bad : COLOR.ink }).setOrigin(1, 0);
    const repR = { x: PAD, y, w: W - PAD * 2, h: 104 };
    y += 116;

    // 해금
    const u = sum.unlocks;
    if (u.tiers.length || u.archetypes.length) {
      const items = [
        ...u.tiers.map((t) => `${'★'.repeat(t)} ${t}티어 부품 ${u.parts.filter((p) => p.tier === t).length}종 — 도매로 들여올 수 있어요`),
        ...u.archetypes.map((a) => `새 손님이 찾아와요: ${a.name}`),
      ];
      const h = 44 + items.length * 24;
      this.card(PAD, y, W - PAD * 2, h, 0xe9f1ff);
      this.t(PAD + 16, y + 12, '🔓 새로 해금!', { size: 15, bold: true, color: COLOR.accentDark });
      this.time.delayedCall(1100, () => sfx('unlock'));
      items.forEach((s, i) => this.t(PAD + 16, y + 40 + i * 24, s, { size: 12.5, wrap: W - PAD * 2 - 32 }));
      y += h + 12;
    }
    if (sum.moneyAfter < 0) {
      this.t(W / 2, y, '⚠️ 적자예요! 재고를 아껴 쓰고 마진을 챙겨보세요', { size: 13, bold: true, color: COLOR.bad }).setOrigin(0.5, 0);
    }

    const btnY = H - this.safe.bottom - 44;
    this.layer.add(new Button(this, W / 2, btnY, { w: W - PAD * 2, h: 56, label: '도매 주문 · 가게 관리 →', size: 17 }, () => this.go(() => this.showWholesale())));
    this.time.delayedCall(1200, () => tutorial(this, 'settlement', [
      { rect: ledgerR, title: '📒 하루 장부', text: '매출에서 판매한 부품 원가, 퀵 주문 추가비, 임대료를 빼면 순이익이에요.' },
      { rect: repR, text: '별점이 좋으면 평판이 올라 새 부품과 손님이 해금돼요.\n입소문은 최근 손님 별점 평균이에요. 좋으면 손님이 더 자주 와요!' },
    ]));
  }

  /** 밤 화면 상단 탭: 도매 주문 / 가게 관리 */
  private nightTabs(active: 'order' | 'manage') {
    const y = this.safe.top + 10, h = 38;
    const w = (W - PAD * 2 - 6) / 2;
    const g = this.add.graphics();
    roundRect(g, PAD - 3, y - 3, W - PAD * 2 + 6, h + 6, 14, 0xe4d7c2);
    this.layer.add(g);
    (['order', 'manage'] as const).forEach((k, i) => {
      const x = PAD + i * (w + 6);
      const on = k === active;
      roundRect(g, x, y, w, h, 11, on ? 0xffffff : 0xe4d7c2, on ? COLOR.panelLine : undefined);
      this.t(x + w / 2, y + h / 2, k === 'order' ? '🚚 도매 주문' : '🏪 가게 관리', { size: 14, bold: true, color: on ? COLOR.ink : COLOR.sub }).setOrigin(0.5);
      if (!on) {
        const z = this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
        z.on('pointerup', () => sfx('tap'));
        z.on('pointerup', () => this.go(() => (k === 'order' ? this.showWholesale() : this.showManage())));
        this.layer.add(z);
      }
    });
  }

  /** 장바구니가 있으면 주문하고 다음 날로 */
  private commitNight() {
    const s = this.session;
    const units = totalUnits(this.cart);
    if (units && !s.state.orderedTonight) {
      const r = s.placeOrder(this.cart);
      if (!r.ok) {
        toast(this, r.reason === 'money' ? '돈이 모자라요. 장바구니를 줄여주세요' : '주문할 수 없어요', H / 2, COLOR.bad);
        return;
      }
      sfx('buy');
      toast(this, `${formatWon(r.total)} 주문 완료! 내일 아침에 도착해요`, H / 2, COLOR.ok);
      this.time.delayedCall(700, () => this.finishNight());
      return;
    }
    this.finishNight();
  }

  // ── 도매 주문 ────────────────────────────────────────────────

  private showWholesale() {
    const s = this.session;
    const cart = this.cart;
    let active: Category = 'cpu';
    this.nightTabs('order');
    const top = this.safe.top + 60;
    const bottom = H - this.safe.bottom;
    const ordered = s.state.orderedTonight;

    const moneyT = this.t(PAD, top, '', { size: 13, bold: true });
    const deal = s.deal;
    if (deal) {
      const dp = this.cat.byId.get(deal.partId)!;
      this.t(W - PAD, top + 1, `🏷️ 특가: ${dp.name.replace(/^\S+\s/, '')} -${Math.round(deal.discount * 100)}%`, { size: 11.5, bold: true, color: 0xb5651d }).setOrigin(1, 0);
    }

    // 카테고리 탭
    const tabY = top + 26, tabH = 32;
    const tabW = (W - PAD * 2 - 7 * 4) / 8;
    const tabG = this.add.graphics();
    this.layer.add(tabG);
    const tabLabels = CATEGORIES.map((c, i) => {
      const tx = PAD + i * (tabW + 4);
      const label = this.t(tx + tabW / 2, tabY + tabH / 2, SHORT_LABEL[c], { size: 12, bold: true }).setOrigin(0.5);
      const z = this.add.zone(tx, tabY, tabW, tabH).setOrigin(0).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => { active = c; scroll = 0; render(); });
      this.layer.add(z);
      return { c, tx, label };
    });

    // 목록 영역
    const listY = tabY + tabH + 10;
    const footerH = 132;
    const listH = bottom - footerH - listY;
    const listBg = this.add.graphics();
    roundRect(listBg, PAD - 4, listY - 4, W - PAD * 2 + 8, listH + 8, 14, 0xe9dfcd);
    this.layer.add(listBg);
    const list = this.add.container(0, 0);
    this.layer.add(list);
    const maskG = this.make.graphics({}, false);
    maskG.fillStyle(0xffffff).fillRect(PAD - 4, listY - 4, W - PAD * 2 + 8, listH + 8);
    list.setMask(maskG.createGeometryMask());
    this.cleanup.push(() => maskG.destroy());

    let rows: { part: Part; y: number; locked: boolean }[] = [];
    let scroll = 0, maxScroll = 0;

    // 하단: 합계·버튼
    const fy = bottom - footerH + 8;
    const totalT = this.t(PAD, fy, '', { size: 15, bold: true });
    const afterT = this.t(W - PAD, fy + 2, '', { size: 12, color: COLOR.sub }).setOrigin(1, 0);
    const half = (W - PAD * 2 - 8) / 2;
    const restockBtn = new Button(this, PAD + half / 2, fy + 46, { w: half, h: 40, label: '오늘 팔린 만큼 채우기', fill: 0xe3ecff, color: COLOR.accentDark, size: 13 }, () => {
      const plan = restockSoldPlan(s.state.today.soldParts, (id) => s.isAvailable(this.cat.byId.get(id)!));
      if (!Object.keys(plan).length) { toast(this, '오늘 팔린 부품이 없어요', H / 2); return; }
      for (const [id, n] of Object.entries(plan)) cart[id] = (cart[id] ?? 0) + n;
      render();
      toast(this, `${Object.keys(plan).length}종을 장바구니에 담았어요`, H / 2);
    });
    const clearBtn = new Button(this, W - PAD - half / 2, fy + 46, { w: half, h: 40, label: '장바구니 비우기', fill: 0xece6da, color: COLOR.ink, size: 13 }, () => {
      for (const k of Object.keys(cart)) delete cart[k];
      render();
    });
    const confirmBtn = new Button(this, W / 2, fy + 98, { w: W - PAD * 2, h: 50, label: '', size: 16 }, () => this.commitNight());
    this.layer.add([restockBtn, clearBtn, confirmBtn]);
    if (ordered) { restockBtn.setEnabled(false); clearBtn.setEnabled(false); }

    const render = () => {
      // 탭
      tabG.clear();
      for (const { c, tx, label } of tabLabels) {
        const on = c === active;
        roundRect(tabG, tx, tabY, tabW, tabH, 9, on ? COLOR.ink : 0xffffff, on ? undefined : COLOR.panelLine);
        label.setColor(on ? '#ffffff' : '#2b2a28');
        if (this.cat.byCategory[c].some((p) => (cart[p.id] ?? 0) > 0)) {
          tabG.fillStyle(COLOR.accent, 1).fillCircle(tx + tabW - 6, tabY + 6, 4);
        }
      }
      // 목록
      list.removeAll(true);
      const parts = (this.cat.byCategory[active] as Part[]).filter((p) => !p.pack || s.entitlements.has(p.pack));
      const open = parts.filter((p) => s.isAvailable(p));
      // 잠긴 부품은 바로 다음 티어만 미리 보여줌
      const lockedAll = parts.filter((p) => !s.isAvailable(p));
      const nextTier = Math.min(...lockedAll.map((p) => p.tier));
      const locked = lockedAll.filter((p) => p.tier === nextTier);
      rows = [...open.map((p) => ({ part: p, locked: false })), ...locked.map((p) => ({ part: p, locked: true }))]
        .map((r, i) => ({ ...r, y: listY + i * (ROW_H + 6) }));
      for (const r of rows) list.add(this.makeRow(r.part, r.y, r.locked, cart[r.part.id] ?? 0));
      maxScroll = Math.max(0, rows.length * (ROW_H + 6) - 6 - listH);
      scroll = Phaser.Math.Clamp(scroll, 0, maxScroll);
      list.y = -scroll;
      // 합계
      const total = s.orderTotal(cart);
      const units = totalUnits(cart);
      moneyT.setText(`💰 보유 ${formatWon(s.state.money)}`).setColor(s.state.money < 0 ? '#d4483b' : '#2b2a28');
      if (ordered) {
        totalT.setText('✅ 오늘 밤 주문 완료');
        afterT.setText('내일 아침 10시 입고');
        confirmBtn.setLabel('내일 아침으로 →');
        return;
      }
      totalT.setText(units ? `🛒 ${units}개 · ${formatWon(total)}` : '🛒 장바구니가 비었어요');
      const after = s.state.money - total;
      afterT.setText(units ? `주문 후 ${formatWon(after)}` : '').setColor(after < 0 ? '#d4483b' : '#857e72');
      confirmBtn.setLabel(units ? '주문 확정 → 내일로' : '주문 없이 내일로 →');
      confirmBtn.setEnabled(!units || after >= 0);
    };

    // 스크롤 + 탭(± 버튼)을 한 영역에서 처리
    const hit = this.add.zone(PAD - 4, listY - 4, W - PAD * 2 + 8, listH + 8).setOrigin(0).setInteractive();
    this.layer.add(hit);
    let press: { x: number; y: number; scroll: number; moved: boolean } | null = null;
    hit.on('pointerdown', (p: Phaser.Input.Pointer) => { press = { x: p.worldX, y: p.worldY, scroll, moved: false }; });
    const onMove = (p: Phaser.Input.Pointer) => {
      if (!press || !p.isDown) return;
      const dy = p.worldY - press.y;
      if (Math.abs(dy) > 8) press.moved = true;
      if (press.moved) {
        scroll = Phaser.Math.Clamp(press.scroll - dy, 0, maxScroll);
        list.y = -scroll;
      }
    };
    const onUp = (p: Phaser.Input.Pointer) => {
      const pr = press;
      press = null;
      if (!pr || pr.moved) return;
      const ly = p.worldY + scroll;
      const row = rows.find((r) => ly >= r.y && ly <= r.y + ROW_H);
      if (!row) return;
      if (row.locked) { toast(this, `평판 ${TIER_UNLOCK_REP[row.part.tier]}이 되면 들여올 수 있어요`, H / 2); return; }
      if (ordered) { toast(this, '오늘 밤 주문은 이미 넣었어요', H / 2); return; }
      const x = p.worldX;
      const plusX = W - PAD - 22, minusX = W - PAD - 98;
      if (Math.abs(x - plusX) <= 20) { cart[row.part.id] = (cart[row.part.id] ?? 0) + 1; sfx('pop'); }
      else if (Math.abs(x - minusX) <= 20) { cart[row.part.id] = Math.max(0, (cart[row.part.id] ?? 0) - 1); sfx('tap'); }
      else return;
      if (!cart[row.part.id]) delete cart[row.part.id];
      render();
    };
    this.input.on('pointermove', onMove);
    this.input.on('pointerup', onUp);
    this.cleanup.push(() => { this.input.off('pointermove', onMove); this.input.off('pointerup', onUp); });

    render();
    tutorial(this, 'wholesale', [
      { rect: { x: PAD, y: listY, w: W - PAD * 2, h: Math.min(listH, ROW_H * 2 + 6) }, title: '🚚 도매 주문', text: '내일 팔 부품을 도매가로 주문해요. +/− 로 수량을 정하고, 위 탭으로 부품 종류를 바꿔요.\n주문한 부품은 내일 아침에 도착해요.' },
      { rect: { x: PAD, y: fy + 26, w: W - PAD * 2, h: 40 }, text: '"오늘 팔린 만큼 채우기"를 누르면 오늘 판 부품을 한 번에 담아요. 하룻밤에 주문은 한 번만!' },
      { rect: { x: W / 2, y: this.safe.top + 10, w: W / 2 - PAD, h: 38 }, text: '돈이 모이면 "가게 관리"에서 가게를 넓히고 장비·꾸미기를 살 수 있어요.' },
    ]);
  }

  private makeRow(p: Part, y: number, locked: boolean, qty: number) {
    const s = this.session;
    const x = PAD, w = W - PAD * 2;
    const items: Phaser.GameObjects.GameObject[] = [];
    const g = this.add.graphics();
    roundRect(g, x, y, w, ROW_H, 12, locked ? 0xf1ece3 : 0xffffff, qty > 0 ? COLOR.accent : COLOR.panelLine, qty > 0 ? 2 : 1);
    items.push(g);
    const icon = partIcon(this, x + 28, y + ROW_H / 2, p.icon, p.color, 34);
    items.push(icon);
    items.push(text(this, x + 52, y + 9, p.name, { size: 12.5, bold: true, color: locked ? COLOR.sub : COLOR.ink }));
    items.push(text(this, x + 52, y + 27, `${'★'.repeat(p.tier)} ${keySpec(p)}`, { size: 10.5, color: COLOR.sub }));
    if (locked) {
      items.push(text(this, x + 52, y + 44, `🔒 평판 ${TIER_UNLOCK_REP[p.tier]} 필요`, { size: 11, bold: true, color: COLOR.sub }));
      icon.setAlpha(0.4);
    } else {
      const price = s.unitWholesale(p);
      const isDeal = price < p.cost;
      const stock = stockOf(s.state.inventory, p.id);
      items.push(text(this, x + 52, y + 44, `${formatWon(price)}${isDeal ? ' 🏷️' : ''}  ·  재고 ${stock}${s.state.pending[p.id] ? ` (+${s.state.pending[p.id]})` : ''}`, { size: 11, bold: true, color: isDeal ? 0xb5651d : stock === 0 ? COLOR.bad : COLOR.accentDark }));
      // − qty +
      const plusX = W - PAD - 22, minusX = W - PAD - 98;
      const sg = this.add.graphics();
      roundRect(sg, minusX - 16, y + ROW_H / 2 - 16, 32, 32, 10, qty > 0 ? 0xece6da : 0xf5f1ea);
      roundRect(sg, plusX - 16, y + ROW_H / 2 - 16, 32, 32, 10, COLOR.accent);
      items.push(sg);
      items.push(text(this, minusX, y + ROW_H / 2, '−', { size: 18, bold: true, color: qty > 0 ? COLOR.ink : 0xc0b8aa }).setOrigin(0.5));
      items.push(text(this, plusX, y + ROW_H / 2, '+', { size: 18, bold: true, color: 0xffffff }).setOrigin(0.5));
      items.push(text(this, (plusX + minusX) / 2, y + ROW_H / 2, String(qty), { size: 16, bold: true, color: qty > 0 ? COLOR.accentDark : COLOR.sub }).setOrigin(0.5));
    }
    return this.add.container(0, 0, items);
  }

  // ── 가게 관리: 확장·장비·꾸미기 ─────────────────────────────

  private showManage() {
    const s = this.session;
    this.nightTabs('manage');
    const top = this.safe.top + 60;
    const bottom = H - this.safe.bottom;
    const moneyT = this.t(PAD, top, '', { size: 13, bold: true });
    const appealT = this.t(W - PAD, top + 1, '', { size: 12, bold: true, color: COLOR.accentDark }).setOrigin(1, 0);

    const listY = top + 28;
    const footerH = 78;
    const listH = bottom - footerH - listY;
    const listBg = this.add.graphics();
    roundRect(listBg, PAD - 4, listY - 4, W - PAD * 2 + 8, listH + 8, 14, 0xe9dfcd);
    this.layer.add(listBg);
    const list = this.add.container(0, 0);
    this.layer.add(list);
    const maskG = this.make.graphics({}, false);
    maskG.fillStyle(0xffffff).fillRect(PAD - 4, listY - 4, W - PAD * 2 + 8, listH + 8);
    list.setMask(maskG.createGeometryMask());
    this.cleanup.push(() => maskG.destroy());

    type Row = { y: number; h: number; onTap?: () => void };
    let rows: Row[] = [];
    let scroll = 0, maxScroll = 0;
    const x = PAD, w = W - PAD * 2;

    const footBtn = new Button(this, W / 2, bottom - footerH / 2, { w, h: 52, label: '', size: 16 }, () => this.commitNight());
    this.layer.add(footBtn);

    const buy = (name: string, cost: number, act: () => ReturnType<ShopSession['buyUpgrade']>) => {
      this.confirm(`${name}`, `${formatWon(cost)}을 쓸까요?\n(남는 돈 ${formatWon(s.state.money - cost)})`, '구매', () => {
        const r = act();
        if (r.ok) { sfx('buy'); this.time.delayedCall(150, () => sfx('cash')); toast(this, `🎉 ${name} 완료!`, H / 2, COLOR.ok); }
        else toast(this, { money: '돈이 모자라요', rep: '평판이 부족해요', owned: '이미 있어요', max: '더 확장할 수 없어요', phase: '지금은 살 수 없어요', slots: '칸이 부족해요', locked: '확장 팩이 필요해요', unknown: '오류' }[r.reason], H / 2, COLOR.bad);
        render();
      });
    };

    const render = () => {
      list.removeAll(true);
      rows = [];
      let y = listY;
      const st = s.state;
      const add = (h: number, draw: (y: number) => Phaser.GameObjects.GameObject[], onTap?: () => void) => {
        list.add(draw(y));
        rows.push({ y, h, onTap });
        y += h + 6;
      };
      const header = (label: string) => add(24, (yy) => [text(this, x + 4, yy + 4, label, { size: 14, bold: true })]);
      const card = (yy: number, h: number, fill = 0xffffff, stroke: number = COLOR.panelLine) => {
        const g = this.add.graphics();
        roundRect(g, x, yy, w, h, 12, fill, stroke, 1);
        return g;
      };
      const priceTag = (yy: number, label: string, color: number) => text(this, x + w - 12, yy, label, { size: 12.5, bold: true, color }).setOrigin(1, 0);

      // 가게 규모
      header('🏪 가게 규모');
      const lv = s.level;
      const next = st.shopLevel < MAX_SHOP_LEVEL ? levelDef(st.shopLevel + 1) : null;
      add(next ? 112 : 64, (yy) => {
        const items: Phaser.GameObjects.GameObject[] = [card(yy, next ? 112 : 64)];
        items.push(text(this, x + 14, yy + 10, `지금: ${lv.name}`, { size: 14, bold: true }));
        items.push(text(this, x + 14, yy + 32, `임대료 ${formatWon(lv.rent)}/일 · 꾸미기 ${lv.decorSlots}칸`, { size: 11.5, color: COLOR.sub }));
        if (next) {
          const canRep = st.reputation >= next.minRep;
          items.push(text(this, x + 14, yy + 56, `다음: ${next.name}`, { size: 14, bold: true, color: COLOR.accentDark }));
          items.push(text(this, x + 14, yy + 78, `손님 ${Math.round((1 / next.arrivalMul - 1) * 100)}%↑ · 임대료 ${formatWon(next.rent)} · 꾸미기 ${next.decorSlots}칸`, { size: 11.5, color: COLOR.sub }));
          items.push(priceTag(yy + 58, canRep ? formatWon(next.cost) : `🔒 평판 ${next.minRep}`, canRep ? (st.money >= next.cost ? COLOR.accentDark : COLOR.bad) : COLOR.sub));
        } else items.push(priceTag(yy + 12, '최대 규모!', COLOR.ok));
        return items;
      }, next ? () => {
        if (st.reputation < next.minRep) { toast(this, `평판 ${next.minRep}이 필요해요`, H / 2); return; }
        buy(`${next.name}(으)로 확장`, next.cost, () => s.buyExpansion());
      } : undefined);

      // 장비
      header('🔧 장비');
      for (const u of SHOP.upgrades) {
        const owned = s.has(u.id);
        const canRep = st.reputation >= u.minRep;
        add(66, (yy) => [
          card(yy, 66, owned ? 0xeef7f1 : 0xffffff, owned ? 0xbfe5cf : COLOR.panelLine),
          text(this, x + 12, yy + 14, u.icon, { size: 24 }),
          text(this, x + 50, yy + 10, u.name, { size: 13.5, bold: true, color: canRep || owned ? COLOR.ink : COLOR.sub }),
          text(this, x + 50, yy + 30, u.desc, { size: 11, color: COLOR.sub, wrap: w - 140 }),
          priceTag(yy + 12, owned ? '보유 중' : canRep ? formatWon(u.cost) : `🔒 평판 ${u.minRep}`, owned ? COLOR.ok : canRep ? (st.money >= u.cost ? COLOR.accentDark : COLOR.bad) : COLOR.sub),
        ], () => {
          if (owned) return;
          if (!canRep) { toast(this, `평판 ${u.minRep}이 필요해요`, H / 2); return; }
          buy(u.name, u.cost, () => s.buyUpgrade(u.id));
        });
      }

      // 꾸미기
      header('🪴 꾸미기  (탭해서 사기 / 놓기·치우기)');
      for (const d of SHOP.decor) {
        if (d.pack && !s.decorAvailable(d.id)) continue;
        const owned = st.ownedDecor.includes(d.id);
        const placed = st.placedDecor.includes(d.id);
        const canRep = st.reputation >= (d.minRep ?? 0);
        add(56, (yy) => [
          card(yy, 56, placed ? 0xfff4dc : 0xffffff, placed ? 0xf0d48a : COLOR.panelLine),
          decorImage(this, x + 28, yy + 50, d.id, 40),
          text(this, x + 54, yy + 10, d.name + (d.pack ? '  ✨팩' : ''), { size: 13.5, bold: true, color: canRep || owned ? COLOR.ink : COLOR.sub }),
          text(this, x + 54, yy + 31, `분위기 +${d.appeal}`, { size: 11.5, color: COLOR.sub }),
          priceTag(yy + 18, placed ? '놓음 ✓' : owned ? '창고에 있음' : canRep ? formatWon(d.cost) : `🔒 평판 ${d.minRep}`, placed ? 0xb5651d : owned ? COLOR.sub : canRep ? (st.money >= d.cost ? COLOR.accentDark : COLOR.bad) : COLOR.sub),
        ], () => {
          if (owned) {
            const r = s.toggleDecor(d.id);
            sfx(r.ok ? (placed ? 'remove' : 'place') : 'error');
            if (!r.ok) toast(this, `꾸미기 칸이 꽉 찼어요 (${s.level.decorSlots}칸). 다른 걸 치우거나 가게를 넓혀보세요`, H / 2, COLOR.bad);
            render();
            return;
          }
          if (!canRep) { toast(this, `평판 ${d.minRep}이 필요해요`, H / 2); return; }
          buy(d.name, d.cost, () => s.buyDecor(d.id));
        });
      }

      maxScroll = Math.max(0, y - listY - 6 - listH);
      scroll = Phaser.Math.Clamp(scroll, 0, maxScroll);
      list.y = -scroll;
      moneyT.setText(`💰 보유 ${formatWon(st.money)}`).setColor(st.money < 0 ? '#d4483b' : '#2b2a28');
      appealT.setText(`분위기 ${s.appeal} · 별점 +${s.starBonus.toFixed(2)} · 칸 ${st.placedDecor.length}/${s.level.decorSlots}`);
      const units = totalUnits(this.cart);
      footBtn.setLabel(units && !st.orderedTonight ? `🛒 ${units}개 주문하고 내일로 →` : '내일 아침으로 →');
    };

    // 스크롤 + 탭
    const hit = this.add.zone(PAD - 4, listY - 4, W - PAD * 2 + 8, listH + 8).setOrigin(0).setInteractive();
    this.layer.add(hit);
    let press: { y: number; scroll: number; moved: boolean } | null = null;
    hit.on('pointerdown', (p: Phaser.Input.Pointer) => { press = { y: p.worldY, scroll, moved: false }; });
    const onMove = (p: Phaser.Input.Pointer) => {
      if (!press || !p.isDown) return;
      const dy = p.worldY - press.y;
      if (Math.abs(dy) > 8) press.moved = true;
      if (press.moved) { scroll = Phaser.Math.Clamp(press.scroll - dy, 0, maxScroll); list.y = -scroll; }
    };
    const onUp = (p: Phaser.Input.Pointer) => {
      const pr = press;
      press = null;
      if (!pr || pr.moved || this.children.getByName('confirm')) return;
      const ly = p.worldY + scroll;
      rows.find((r) => ly >= r.y && ly <= r.y + r.h)?.onTap?.();
    };
    this.input.on('pointermove', onMove);
    this.input.on('pointerup', onUp);
    this.cleanup.push(() => { this.input.off('pointermove', onMove); this.input.off('pointerup', onUp); });
    render();
    tutorial(this, 'manage', [
      { title: '🏪 가게 관리', text: '가게 확장: 손님이 더 자주 오고 꾸미기 칸이 늘어요 (임대료도 올라요).\n장비: 시간을 아껴 줘요. 하루에 더 많은 손님을 받을 수 있어요.\n꾸미기: 분위기가 좋아져 별점에 보너스가 붙어요.' },
    ]);
  }

  private confirm(title: string, body: string, yes: string, onYes: () => void) {
    const root = this.add.container(0, 0).setDepth(600).setName('confirm');
    const dim = dimmer(this, 0.5);
    dim.on('pointerup', () => root.destroy());
    const g = this.add.graphics();
    roundRect(g, 30, H / 2 - 105, W - 60, 210, 18, 0xffffff);
    root.add([dim, g,
      text(this, W / 2, H / 2 - 80, title, { size: 17, bold: true, align: 'center', wrap: W - 100 }).setOrigin(0.5, 0),
      text(this, W / 2, H / 2 - 36, body, { size: 13, color: COLOR.sub, align: 'center' }).setOrigin(0.5, 0),
      new Button(this, W / 2 - 66, H / 2 + 56, { w: 118, h: 48, label: '취소', fill: 0xece6da, color: COLOR.ink, size: 14 }, () => root.destroy()),
      new Button(this, W / 2 + 66, H / 2 + 56, { w: 118, h: 48, label: yes, size: 14 }, () => { root.destroy(); onYes(); }),
    ]);
  }

  private finishNight() {
    this.go(() => this.showMorning());
  }
}
