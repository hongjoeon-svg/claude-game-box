// 상점: 스티커 시트 / 케이스 / 인테리어 3탭. 코인으로 해금, 한정 팩은 인앱 구매(가짜)
import { app, W, H, type Pointer, type Scene } from '../core/app';
import { clamp, Spring } from '../core/math';
import { Particles } from '../core/particles';
import { drawSprite, sprite } from '../assets/assets';
import { sfx } from '../audio/sfx';
import { haptics } from '../haptics/haptics';
import { SHEETS, type SheetDef } from '../data/stickers';
import { CASES, type CaseDef } from '../data/cases';
import { INTERIOR, type InteriorDef } from '../data/interior';
import { drawCaseBody, drawCaseTop } from '../game/design';
import { game } from '../game/state';
import { productById, purchase } from '../monetization/iap';
import { C, card, coinIcon, rr, text } from '../ui/draw';
import { backArrow, coinPill } from '../ui/hud';
import { drawFloor, drawProp, drawWall } from '../ui/interiorArt';

type Tab = 'sheet' | 'case' | 'interior';
type Item =
  | { kind: 'sheet'; def: SheetDef }
  | { kind: 'case'; def: CaseDef }
  | { kind: 'interior'; def: InteriorDef };

const LIST_TOP = 124;
const CARD_W = 170, CARD_H = 196, GAP = 14, COL_X = [18, 18 + CARD_W + GAP];

type BtnState = { label: string; color: string; textColor: string; enabled: boolean; coin?: number };

export class StoreScene implements Scene {
  private tab: Tab = 'sheet';
  private scroll = 0;
  private vel = 0;
  private drag: { id: number; y0: number; s0: number; moved: boolean; lastY: number; lastT: number } | null = null;
  private time = 0;
  private bounce = new Map<string, Spring>();
  private shake = new Map<string, number>();
  private fx = new Particles();
  private toast: { msg: string; t: number } | null = null;
  private busy = false;
  private backPressed = false;

  enter(params?: unknown) {
    const p = (params ?? {}) as { tab?: Tab };
    if (p.tab) this.tab = p.tab;
    this.scroll = 0;
    this.vel = 0;
    this.fx.clear();
  }

  private items(): Item[] {
    if (this.tab === 'sheet') return SHEETS.filter((s) => s.id !== 'basic').map((def) => ({ kind: 'sheet', def }));
    if (this.tab === 'case') return CASES.map((def) => ({ kind: 'case', def }));
    return INTERIOR.map((def) => ({ kind: 'interior', def }));
  }

  private itemId(it: Item) { return it.kind + ':' + it.def.id; }

  private rect(i: number) {
    return { x: COL_X[i % 2], y: LIST_TOP + 10 + Math.floor(i / 2) * (CARD_H + GAP) - this.scroll, w: CARD_W, h: CARD_H };
  }

  private maxScroll() {
    const rows = Math.ceil(this.items().length / 2);
    return Math.max(0, rows * (CARD_H + GAP) + 30 - (H - LIST_TOP));
  }

  private state(it: Item): BtnState {
    const d = game.data;
    if (it.kind === 'sheet') {
      const owned = d.ownedSheets.includes(it.def.id);
      if (owned) return { label: '보유중', color: '#efe4ea', textColor: C.inkSoft, enabled: false };
      if (it.def.iap) return { label: productById(it.def.iap)?.price ?? '구매', color: C.pinkDeep, textColor: '#fff', enabled: true };
      return { label: String(it.def.price), coin: it.def.price, color: C.lemon, textColor: C.ink, enabled: true };
    }
    if (it.kind === 'case') {
      if (d.ownedCases.includes(it.def.id)) return { label: '보유중', color: '#efe4ea', textColor: C.inkSoft, enabled: false };
      return { label: String(it.def.price), coin: it.def.price, color: C.lemon, textColor: C.ink, enabled: true };
    }
    const def = it.def;
    const owned = d.ownedInterior.includes(def.id);
    if (!owned) return { label: String(def.price), coin: def.price, color: C.lemon, textColor: C.ink, enabled: true };
    if (def.kind === 'prop') {
      const on = d.equipped.props.includes(def.id);
      return on ? { label: '치우기', color: '#ffffff', textColor: C.ink, enabled: true } : { label: '배치하기', color: C.mint, textColor: '#fff', enabled: true };
    }
    const on = def.kind === 'wallpaper' ? d.equipped.wallpaper === def.id : d.equipped.floor === def.id;
    return on ? { label: '사용중', color: C.mintDeep, textColor: '#fff', enabled: false } : { label: '사용하기', color: C.mint, textColor: '#fff', enabled: true };
  }

  /** 구매/장착 처리 */
  private async act(it: Item, bx: number, by: number) {
    if (this.busy) return;
    const d = game.data;
    const id = this.itemId(it);
    const st = this.state(it);
    if (!st.enabled) return;

    // 이미 가진 인테리어: 장착/해제
    if (it.kind === 'interior' && d.ownedInterior.includes(it.def.id)) {
      const def = it.def;
      if (def.kind === 'prop') {
        const i = d.equipped.props.indexOf(def.id);
        if (i >= 0) d.equipped.props.splice(i, 1);
        else d.equipped.props.push(def.id);
      } else if (def.kind === 'wallpaper') d.equipped.wallpaper = def.id;
      else d.equipped.floor = def.id;
      game.save();
      sfx.play('place');
      haptics.light();
      this.pop(id);
      return;
    }

    // 인앱 결제 팩
    if (it.kind === 'sheet' && it.def.iap) {
      this.busy = true;
      const ok = await purchase(it.def.iap);
      this.busy = false;
      if (ok) {
        d.iapOwned.push(it.def.iap);
        d.ownedSheets.push(it.def.id);
        game.save(true);
        this.celebrate(id, bx, by, '한정 스티커 팩을 받았어요!');
      }
      return;
    }

    const price = st.coin ?? 0;
    if (!game.spend(price)) {
      this.shake.set(id, 0.4);
      sfx.play('meh');
      haptics.heavy();
      this.showToast(`코인이 ${price - game.coins}개 부족해요`);
      return;
    }
    if (it.kind === 'sheet') d.ownedSheets.push(it.def.id);
    else if (it.kind === 'case') d.ownedCases.push(it.def.id);
    else {
      d.ownedInterior.push(it.def.id);
      // 산 즉시 적용
      if (it.def.kind === 'prop') d.equipped.props.push(it.def.id);
      else if (it.def.kind === 'wallpaper') d.equipped.wallpaper = it.def.id;
      else d.equipped.floor = it.def.id;
    }
    game.save(true);
    this.celebrate(id, bx, by, it.kind === 'sheet' ? '새 스티커 시트 해금! 새 주문도 와요' : '해금 완료!');
  }

  private celebrate(id: string, x: number, y: number, msg: string) {
    sfx.play('unlock');
    haptics.success();
    this.pop(id);
    this.fx.burst('star', x, y, 12, 200, ['#ffd96b', '#ff8fb8', '#8fe0c4', '#ffffff'], 6, 0.7, 260);
    this.showToast(msg);
  }

  private pop(id: string) {
    let s = this.bounce.get(id);
    if (!s) { s = new Spring(1, 1, 500, 12); this.bounce.set(id, s); }
    s.kick(1.08, 0);
  }

  showToast(msg: string) { this.toast = { msg, t: 2.2 }; }

  update(dt: number) {
    this.time += dt;
    if (!this.drag) {
      this.scroll += this.vel * dt;
      this.vel *= Math.exp(-4 * dt);
      const max = this.maxScroll();
      if (this.scroll < 0) { this.scroll += (0 - this.scroll) * Math.min(1, dt * 12); this.vel = 0; }
      if (this.scroll > max) { this.scroll += (max - this.scroll) * Math.min(1, dt * 12); this.vel = 0; }
    }
    this.bounce.forEach((s) => s.update(dt));
    this.shake.forEach((v, k) => this.shake.set(k, Math.max(0, v - dt)));
    this.fx.update(dt);
    if (this.toast) {
      this.toast.t -= dt;
      if (this.toast.t <= 0) this.toast = null;
    }
  }

  render(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = '#fff3f8';
    ctx.fillRect(0, 0, W, H);

    // 목록
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, LIST_TOP, W, H - LIST_TOP);
    ctx.clip();
    this.items().forEach((it, i) => {
      const r = this.rect(i);
      if (r.y > H || r.y + r.h < LIST_TOP) return;
      this.drawCard(ctx, it, r.x, r.y);
    });
    ctx.restore();

    // 헤더
    ctx.fillStyle = '#fff3f8';
    ctx.fillRect(0, 0, W, LIST_TOP);
    const g = ctx.createLinearGradient(0, LIST_TOP, 0, LIST_TOP + 12);
    g.addColorStop(0, 'rgba(160,110,140,0.15)');
    g.addColorStop(1, 'rgba(160,110,140,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, LIST_TOP, W, 12);
    card(ctx, 14, 14, 44, 38, 16, '#ffffff', 'rgba(160,110,140,0.2)', this.backPressed ? 1 : 3);
    backArrow(ctx, 36, 33);
    text(ctx, '상점', W / 2, 34, 20);
    coinPill(ctx, W - 14, 15, game.coins, 0, 'right');
    const tabs: [Tab, string][] = [['sheet', '스티커 시트'], ['case', '케이스'], ['interior', '인테리어']];
    const tw = (W - 28 - 16) / 3;
    tabs.forEach(([t, name], i) => {
      const x = 14 + i * (tw + 8), on = t === this.tab;
      card(ctx, x, 68 + (on ? 0 : 3), tw, 40, 18, on ? C.pink : '#ffffff', 'rgba(160,110,140,0.2)', on ? 4 : 2);
      text(ctx, name, x + tw / 2, 89 + (on ? 0 : 3), 14.5, on ? '#fff' : C.inkSoft);
    });

    this.fx.render(ctx);
    if (this.toast) {
      ctx.globalAlpha = Math.min(1, this.toast.t * 3);
      card(ctx, W / 2 - 150, H - 70, 300, 36, 18, 'rgba(91,69,96,0.92)', 'rgba(0,0,0,0)', 0);
      text(ctx, this.toast.msg, W / 2, H - 52, 13.5, '#fff');
      ctx.globalAlpha = 1;
    }
  }

  private drawCard(ctx: CanvasRenderingContext2D, it: Item, x: number, y: number) {
    const id = this.itemId(it);
    const s = this.bounce.get(id)?.x ?? 1;
    const sh = this.shake.get(id) ?? 0;
    ctx.save();
    ctx.translate(x + CARD_W / 2 + Math.sin(sh * 60) * sh * 14, y + CARD_H / 2);
    ctx.scale(s, s);
    ctx.translate(-CARD_W / 2, -CARD_H / 2);
    card(ctx, 0, 0, CARD_W, CARD_H, 22, '#ffffff', 'rgba(160,110,140,0.18)', 4);
    const pr = app.pixelRatio;
    // 미리보기
    ctx.save();
    rr(ctx, 10, 10, CARD_W - 20, 104, 16);
    ctx.clip();
    if (it.kind === 'sheet') {
      ctx.fillStyle = it.def.color;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(10, 10, CARD_W - 20, 104);
      ctx.globalAlpha = 1;
      it.def.stickers.forEach((sid, i) => {
        drawSprite(ctx, sprite(sid).art, 37 + (i % 3) * 48, 38 + Math.floor(i / 3) * 48, 48, Math.sin(this.time * 2 + i) * 0.05);
      });
    } else if (it.kind === 'case') {
      ctx.fillStyle = '#fbeff5';
      ctx.fillRect(10, 10, CARD_W - 20, 104);
      drawCaseBody(ctx, it.def.id, CARD_W / 2, 62, 0.22, pr);
      drawCaseTop(ctx, it.def.id, CARD_W / 2, 62, 0.22, pr);
    } else {
      const def = it.def;
      if (def.kind === 'wallpaper') drawWall(ctx, def.id, 10, 10, CARD_W - 20, 104);
      else if (def.kind === 'floor') drawFloor(ctx, def.id, 10, 10, CARD_W - 20, 104);
      else {
        ctx.fillStyle = '#fbeff5';
        ctx.fillRect(10, 10, CARD_W - 20, 104);
        drawProp(ctx, def.id, CARD_W / 2, 98, 0.95, this.time);
      }
    }
    ctx.restore();
    // 이름
    const name = it.def.name + (it.kind === 'sheet' ? ' 시트' : '');
    text(ctx, name, CARD_W / 2, 130, 14.5);
    let sub = '';
    if (it.kind === 'sheet') sub = it.def.iap ? '한정 판매 · 6종' : '스티커 6종';
    else if (it.kind === 'interior') sub = it.def.desc ?? (it.def.kind === 'wallpaper' ? '벽지' : '바닥');
    else sub = it.def.pattern === 'none' ? '단색' : '무늬';
    text(ctx, sub, CARD_W / 2, 147, 11, C.inkSoft, 'center', 700);
    // 버튼
    const st = this.state(it);
    const bx = 14, by = CARD_H - 38, bw = CARD_W - 28, bh = 28;
    card(ctx, bx, by, bw, bh, 15, st.color, 'rgba(120,70,100,0.2)', st.enabled ? 3 : 0);
    if (st.coin !== undefined) {
      const affordable = game.coins >= st.coin;
      coinIcon(ctx, CARD_W / 2 - 22, by + bh / 2, 8);
      text(ctx, st.label, CARD_W / 2 + 6, by + bh / 2 + 1, 14, affordable ? C.ink : '#c46a8a');
    } else text(ctx, st.label, CARD_W / 2, by + bh / 2 + 1, 13.5, st.textColor);
    if (it.kind === 'sheet' && it.def.iap && st.enabled) {
      rr(ctx, CARD_W - 52, 4, 48, 20, 10);
      ctx.fillStyle = C.pinkDeep;
      ctx.fill();
      text(ctx, 'LIMITED', CARD_W - 28, 14.5, 9.5, '#fff');
    }
    ctx.restore();
  }

  pointerDown(p: Pointer) {
    if (p.y < LIST_TOP) {
      if (p.x < 70 && p.y < 60) { this.backPressed = true; return; }
      const tw = (W - 28 - 16) / 3;
      const tabs: Tab[] = ['sheet', 'case', 'interior'];
      tabs.forEach((t, i) => {
        const x = 14 + i * (tw + 8);
        if (p.x >= x && p.x <= x + tw && p.y >= 64 && p.y <= 112 && t !== this.tab) {
          this.tab = t;
          this.scroll = 0;
          this.vel = 0;
          sfx.play('tap');
          haptics.selection();
        }
      });
      return;
    }
    this.drag = { id: p.id, y0: p.y, s0: this.scroll, moved: false, lastY: p.y, lastT: performance.now() };
    this.vel = 0;
  }

  pointerMove(p: Pointer) {
    const d = this.drag;
    if (!d || d.id !== p.id) return;
    if (Math.abs(p.y - d.y0) > 8) d.moved = true;
    if (d.moved) {
      const max = this.maxScroll();
      let s = d.s0 - (p.y - d.y0);
      if (s < 0) s *= 0.4;
      if (s > max) s = max + (s - max) * 0.4;
      this.scroll = s;
      const now = performance.now();
      const dt = Math.max(1, now - d.lastT) / 1000;
      this.vel = clamp(-(p.y - d.lastY) / dt, -3000, 3000);
      d.lastY = p.y;
      d.lastT = now;
    }
  }

  pointerUp(p: Pointer) {
    if (this.backPressed) {
      this.backPressed = false;
      if (p.x < 80 && p.y < 70) {
        sfx.play('tap');
        app.go('shop');
      }
      return;
    }
    const d = this.drag;
    if (!d || d.id !== p.id) return;
    this.drag = null;
    if (d.moved) return;
    // 탭: 어느 카드의 버튼인지
    this.items().forEach((it, i) => {
      const r = this.rect(i);
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h && p.y > LIST_TOP) {
        sfx.play('tap');
        this.act(it, p.x, p.y);
      }
    });
  }
}
