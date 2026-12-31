// =====================================================================
//  업그레이드 상점 (아래에서 올라오는 시트)
//  구매 id:  "up:clawPower" 같은 집게 업그레이드 / "machine" / "alba:3"
// =====================================================================
import { CONFIG } from '../config';
import {
  UPGRADE_IDS, upgradeCost, upgradeEffectText, machineCost, albaCost, autoStats,
} from '../game/progress';
import type { GameState } from '../game/save';
import { albaName, fmtRate } from '../render/ArcadeRenderer';
import { format } from './Hud';

export class Shop {
  onBuy: (id: string) => boolean = () => false;
  onOpenChange: (open: boolean) => void = () => {};
  onReset: () => void = () => {};

  private sheet = document.getElementById('shopSheet')!;
  private list = document.getElementById('shopList')!;
  private coinsEl = document.getElementById('shopCoins')!;
  private badge = document.querySelector('#shopBtn .badge') as HTMLElement;
  private game: GameState | null = null;
  private structureKey = '';
  isOpen = false;

  constructor() {
    document.getElementById('shopBtn')!.addEventListener('click', () => this.open());
    document.getElementById('shopClose')!.addEventListener('click', () => this.close());
    this.sheet.querySelector('.sheet-backdrop')!.addEventListener('click', () => this.close());
    document.getElementById('resetBtn')!.addEventListener('click', () => {
      if (confirm('정말 처음부터 다시 할까요?\n코인, 업그레이드, 기계가 모두 사라져요.')) this.onReset();
    });
    // 구매 버튼 (이벤트 위임)
    this.list.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button[data-buy]') as HTMLButtonElement | null;
      if (!btn || btn.disabled) return;
      const id = btn.dataset.buy!;
      if (this.onBuy(id)) {
        // 다시 그려진 뒤의 같은 카드에 반짝 효과
        const card = this.list.querySelector(`button[data-buy="${id}"]`)?.closest('.up-card');
        card?.classList.remove('bought');
        void (card as HTMLElement | null)?.offsetWidth;
        card?.classList.add('bought');
      }
    });
  }

  open(): void {
    this.isOpen = true;
    this.sheet.hidden = false;
    requestAnimationFrame(() => this.sheet.classList.add('open'));
    this.structureKey = '';
    this.refresh();
    this.onOpenChange(true);
  }

  close(): void {
    this.isOpen = false;
    this.sheet.classList.remove('open');
    setTimeout(() => {
      if (!this.isOpen) this.sheet.hidden = true;
    }, 220);
    this.onOpenChange(false);
  }

  /** 코인/레벨이 바뀔 때마다 호출 */
  update(game: GameState): void {
    this.game = game;
    // 살 수 있는 집게 업그레이드가 있으면 상점 버튼에 ! 표시
    const affordable = UPGRADE_IDS.some((id) => {
      const c = upgradeCost(id, game.upgrades[id]);
      return c !== null && c <= game.coins;
    });
    this.badge.hidden = !affordable;
    if (this.isOpen) this.refresh();
  }

  /**
   * 레벨 구성이 바뀌었을 때만 목록을 새로 그리고, 코인만 바뀌면 버튼 활성화만 갱신
   * (자동 수익으로 코인이 자주 바뀌어도 누르던 버튼이 사라지지 않게)
   */
  private refresh(): void {
    const g = this.game;
    if (!g) return;
    this.coinsEl.textContent = format(g.coins);
    const key = `${UPGRADE_IDS.map((id) => g.upgrades[id]).join(',')}|${g.machines}|${g.alba.join(',')}`;
    if (key !== this.structureKey) {
      this.structureKey = key;
      this.render(g);
    }
    this.list.querySelectorAll<HTMLButtonElement>('button[data-cost]').forEach((b) => {
      b.disabled = Number(b.dataset.cost) > g.coins;
    });
  }

  private card(o: {
    icon: string; title: string; lv?: string; pct?: number; fx: string; note?: string; id: string; cost: number | null; buyLabel?: string;
  }): string {
    return `
      <div class="up-card">
        <div class="up-icon">${o.icon}</div>
        <div class="up-body">
          <div class="up-title">${o.title}${o.lv ? ` <span class="up-lv">${o.lv}</span>` : ''}</div>
          ${o.pct !== undefined ? `<div class="up-bar"><i style="width:${o.pct}%"></i></div>` : ''}
          <div class="up-fx">${o.fx}</div>
          ${o.note ? `<div class="up-note">${o.note}</div>` : ''}
        </div>
        ${o.cost === null
          ? '<button class="up-buy" disabled>MAX</button>'
          : `<button class="up-buy" data-buy="${o.id}" data-cost="${o.cost}">
              ${o.buyLabel ? `<small>${o.buyLabel}</small>` : ''}<span><span class="coin-icon sm"></span>${format(o.cost)}</span>
            </button>`}
      </div>`;
  }

  private render(g: GameState): void {
    const A = CONFIG.arcade;
    let html = '<div class="shop-sec">🪝 집게</div>';
    for (const id of UPGRADE_IDS) {
      const u = CONFIG.upgrades[id];
      const lv = g.upgrades[id];
      const fx = upgradeEffectText(id, lv);
      html += this.card({
        icon: u.icon, title: u.name, lv: `Lv.${lv}/${u.max}`, pct: (lv / u.max) * 100,
        fx: `${fx.now}${fx.next ? ` → <b>${fx.next}</b>` : ''}`, note: fx.note,
        id: `up:${id}`, cost: upgradeCost(id, lv),
      });
    }

    html += '<div class="shop-sec">🏢 뽑기방</div>';
    const nextK = g.machines + 1;
    html += this.card({
      icon: '🎰',
      title: nextK <= A.maxMachines ? `${nextK}호기 들이기` : '기계 만석!',
      lv: `${g.machines}/${A.maxMachines}대`, pct: (g.machines / A.maxMachines) * 100,
      fx: nextK <= A.maxMachines ? `인형 가치 <b>×${Math.pow(A.tierValueGrowth, nextK - 2).toFixed(1)}</b>` : '뽑기방이 꽉 찼어요',
      note: '알바를 고용하면 자동 뽑기',
      id: 'machine', cost: machineCost(nextK),
    });
    for (let k = 2; k <= g.machines; k++) {
      const lv = g.alba[k - 1];
      const now = autoStats(k, lv, g.upgrades.dollQuality);
      const next = autoStats(k, lv + 1, g.upgrades.dollQuality);
      const maxed = lv >= A.alba.maxLevel;
      const fx = lv === 0
        ? `고용하면 초당 <b>+${fmtRate(next.perSec)}</b>`
        : `초당 ${fmtRate(now.perSec)}${maxed ? '' : ` → <b>${fmtRate(next.perSec)}</b>`}`;
      const st = lv === 0 ? next : now;
      html += this.card({
        icon: '🧑‍🔧', title: `${k}호기 알바 ${albaName(k)}`, lv: lv > 0 ? `Lv.${lv}/${A.alba.maxLevel}` : '미고용',
        pct: (lv / A.alba.maxLevel) * 100, fx,
        note: `한 판 ${st.interval.toFixed(1)}초 · 성공 ${Math.round(st.success * 100)}%`,
        id: `alba:${k}`, cost: albaCost(k, lv), buyLabel: lv === 0 ? '고용' : undefined,
      });
    }
    this.list.innerHTML = html;
  }
}
