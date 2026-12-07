// 가게 진행 상태 (2단계: 메모리에만 보관. 4단계에서 저장소 래퍼로 영속화)
import type { Catalog } from './catalog';
import type { Entitlements } from './entitlements';
import { createEntitlements } from './entitlements';
import { generateRequest } from './request';
import type { SaleResult } from './satisfaction';
import { Visit } from './visit';

export const STARTING_MONEY = 1_000_000;

export interface SessionState {
  money: number;
  reputation: number;
  /** 다음 손님 시드 */
  seed: number;
  served: number;
  sold: number;
}

export class ShopSession {
  state: SessionState;
  readonly entitlements: Entitlements;

  constructor(private readonly cat: Catalog, init?: Partial<SessionState>, entitlements?: Entitlements) {
    this.state = { money: STARTING_MONEY, reputation: 0, seed: 1, served: 0, sold: 0, ...init };
    this.entitlements = entitlements ?? createEntitlements('paid');
  }

  nextVisit(archetypeId?: string): Visit {
    const request = generateRequest(this.cat, {
      seed: this.state.seed++,
      reputation: this.state.reputation,
      archetypeId,
      entitlements: this.entitlements,
    });
    return new Visit(this.cat, request, { reputation: this.state.reputation, entitlements: this.entitlements });
  }

  /** 판매 결과 반영. 2단계에선 부품 재고 없이 도매가를 즉시 지불한 것으로 계산 */
  apply(result: SaleResult): { money: number; reputation: number } {
    this.state.served++;
    if (result.outcome === 'sold') {
      this.state.sold++;
      this.state.money += result.profit;
    }
    this.state.reputation = Math.max(0, this.state.reputation + result.repDelta);
    return { money: this.state.money, reputation: this.state.reputation };
  }
}
