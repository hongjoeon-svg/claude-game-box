// =====================================================================
//  업그레이드 상점 (아래에서 올라오는 시트)
// =====================================================================
import { CONFIG } from '../config';
import { UPGRADE_IDS, UpgradeId, UpgradeLevels, upgradeCost, upgradeEffectText } from '../game/progress';
import { format } from './Hud';

/** 3단계에서 열릴 항목 (미리보기용 잠금 카드) */
const LOCKED = [
  { icon: '🎰', name: '기계 추가', note: '뽑기방에 기계를 한 대 더!' },
  { icon: '🧑‍🔧', name: '자동 뽑기 알바', note: '내가 안 해도 알아서 뽑아요' },
];

export class Shop {
  onBuy: (id: UpgradeId) => boolean = () => false;
  onOpenChange: (open: boolean) => void = () => {};
  onReset: () => void = () => {};

  private sheet = document.getElementById('shopSheet')!;
  private list = document.getElementById('shopList')!;
  private coinsEl = document.getElementById('shopCoins')!;
  private badge = document.querySelector('#shopBtn .badge') as HTMLElement;
  private coins = 0;
  private levels: UpgradeLevels = { clawPower: 0, clawSize: 0, dollQuality: 0 };
  isOpen = false;

  constructor() {
    document.getElementById('shopBtn')!.addEventListener('click', () => this.open());
    document.getElementById('shopClose')!.addEventListener('click', () => this.close());
    this.sheet.querySelector('.sheet-backdrop')!.addEventListener('click', () => this.close());
    document.getElementById('resetBtn')!.addEventListener('click', () => {
      if (confirm('정말 처음부터 다시 할까요?\n코인과 업그레이드가 모두 사라져요.')) this.onReset();
    });
    // 구매 버튼 (이벤트 위임)
    this.list.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button[data-buy]') as HTMLButtonElement | null;
      if (!btn || btn.disabled) return;
      const id = btn.dataset.buy as UpgradeId;
      if (this.onBuy(id)) {
        const card = btn.closest('.up-card');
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
    this.render();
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
  update(coins: number, levels: UpgradeLevels): void {
    const changed = coins !== this.coins || UPGRADE_IDS.some((id) => levels[id] !== this.levels[id]);
    this.coins = coins;
    this.levels = { ...levels };
    // 살 수 있는 게 있으면 상점 버튼에 ! 표시
    const affordable = UPGRADE_IDS.some((id) => {
      const c = upgradeCost(id, levels[id]);
      return c !== null && c <= coins;
    });
    this.badge.hidden = !affordable;
    if (this.isOpen && changed) this.render();
  }

  private render(): void {
    this.coinsEl.textContent = format(this.coins);
    let html = '';
    for (const id of UPGRADE_IDS) {
      const u = CONFIG.upgrades[id];
      const lv = this.levels[id];
      const cost = upgradeCost(id, lv);
      const fx = upgradeEffectText(id, lv);
      const can = cost !== null && cost <= this.coins;
      const pct = (lv / u.max) * 100;
      html += `
        <div class="up-card">
          <div class="up-icon">${u.icon}</div>
          <div class="up-body">
            <div class="up-title">${u.name} <span class="up-lv">Lv.${lv}/${u.max}</span></div>
            <div class="up-bar"><i style="width:${pct}%"></i></div>
            <div class="up-fx">${fx.now}${fx.next ? ` → <b>${fx.next}</b>` : ''}</div>
            ${fx.note ? `<div class="up-note">${fx.note}</div>` : ''}
          </div>
          <button class="up-buy" data-buy="${id}" ${can ? '' : 'disabled'}>
            ${cost === null ? 'MAX' : `<span class="coin-icon sm"></span>${format(cost)}`}
          </button>
        </div>`;
    }
    for (const l of LOCKED) {
      html += `
        <div class="up-card locked">
          <div class="up-icon">${l.icon}</div>
          <div class="up-body">
            <div class="up-title">${l.name}</div>
            <div class="up-note">${l.note}</div>
          </div>
          <button class="up-buy" disabled>🔒 곧 오픈</button>
        </div>`;
    }
    this.list.innerHTML = html;
  }
}
