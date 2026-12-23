// =====================================================================
//  뽑기방 화면 아래 패널 — 누른 기계의 정보와 구매 버튼
//  (뽑기방 화면에서는 레버/뽑기 버튼 자리에 이 패널이 보임)
// =====================================================================
import { CONFIG } from '../config';
import { machineCost, albaCost, autoStats, offlineEarnings } from '../game/progress';
import type { GameState } from '../game/save';
import { albaName, fmtRate } from '../render/ArcadeRenderer';
import { format } from './Hud';

export class FloorPanel {
  /** 'machine' | 'alba:3' | 'play' */
  onAction: (act: string) => void = () => {};
  selected = -1;
  private el = document.getElementById('floorPanel')!;
  private lastHtml = '';

  constructor() {
    this.el.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button[data-act]') as HTMLButtonElement | null;
      if (!btn || btn.disabled) return;
      this.onAction(btn.dataset.act!);
    });
  }

  select(i: number): void {
    this.selected = i;
  }

  /** 자주 불려도 내용이 같으면 DOM 을 건드리지 않음 */
  update(g: GameState, perSec: number): void {
    const html = this.build(g, perSec);
    if (html !== this.lastHtml) {
      this.el.innerHTML = html;
      this.lastHtml = html;
    }
  }

  private btn(act: string, cost: number | null, label: string, coins: number): string {
    if (cost === null) return '<button class="fp-btn" disabled>MAX</button>';
    return `<button class="fp-btn" data-act="${act}" ${cost > coins ? 'disabled' : ''}>
      <small>${label}</small><span><span class="coin-icon sm"></span>${format(cost)}</span></button>`;
  }

  private build(g: GameState, perSec: number): string {
    const A = CONFIG.arcade;
    const i = this.selected;
    const k = i + 1;
    const q = g.upgrades.dollQuality;

    if (i < 0) {
      // 아무것도 안 눌렀을 때: 요약
      const off = offlineEarnings(CONFIG.offline.maxHours * 3600, perSec).coins;
      return `<div class="fp-info">
        <div class="fp-title">🏢 기계를 눌러 보세요</div>
        <div class="fp-line">알바 수익 <b>초당 ${fmtRate(perSec)}</b> · 알바 ${g.alba.filter((a) => a > 0).length}명</div>
        <div class="fp-line dim">앱을 꺼도 최대 ${CONFIG.offline.maxHours}시간 (${Math.round(CONFIG.offline.efficiency * 100)}%) 벌어 둬요${off > 0 ? ` · 최대 ${format(off)}` : ''}</div>
      </div>`;
    }
    if (k === 1) {
      return `<div class="fp-info">
        <div class="fp-title">👑 1호기 · 사장님 전용</div>
        <div class="fp-line">직접 뽑아야 돈이 되는 손맛 기계</div>
      </div><button class="fp-btn play" data-act="play"><span>🕹️ 하러 가기</span></button>`;
    }
    if (k <= g.machines) {
      const lv = g.alba[i];
      const now = autoStats(k, lv, q);
      const next = autoStats(k, lv + 1, q);
      const name = albaName(k);
      if (lv === 0) {
        return `<div class="fp-info">
          <div class="fp-title">${k}호기 · 알바 구함!</div>
          <div class="fp-line">${name} 고용 시 <b>초당 +${fmtRate(next.perSec)}</b></div>
          <div class="fp-line dim">한 판 ${next.interval.toFixed(1)}초 · 성공 ${Math.round(next.success * 100)}%</div>
        </div>${this.btn(`alba:${k}`, albaCost(k, 0), '고용', g.coins)}`;
      }
      const maxed = lv >= A.alba.maxLevel;
      return `<div class="fp-info">
        <div class="fp-title">${k}호기 · 🧑‍🔧 ${name} Lv.${lv}</div>
        <div class="fp-line">초당 ${fmtRate(now.perSec)}${maxed ? ' (최고 레벨)' : ` → <b>${fmtRate(next.perSec)}</b>`}</div>
        <div class="fp-line dim">한 판 ${now.interval.toFixed(1)}초 · 성공 ${Math.round(now.success * 100)}%</div>
      </div>${this.btn(`alba:${k}`, albaCost(k, lv), '레벨업', g.coins)}`;
    }
    if (k === g.machines + 1) {
      const mult = Math.pow(A.tierValueGrowth, k - 2);
      return `<div class="fp-info">
        <div class="fp-title">🎰 ${k}호기 들이기</div>
        <div class="fp-line">인형 가치 <b>×${mult.toFixed(1)}</b> 기계</div>
        <div class="fp-line dim">알바를 고용하면 자동 뽑기</div>
      </div>${this.btn('machine', machineCost(k), '구매', g.coins)}`;
    }
    return `<div class="fp-info">
      <div class="fp-title">빈 자리</div>
      <div class="fp-line dim">${g.machines + 1}호기부터 차례로 들일 수 있어요</div>
    </div>`;
  }
}
