// 게임 진행 상태 (코인·해금·앨범 등). 바뀔 때마다 save 모듈로 저장한다.
import { loadGame, saveGame, ALBUM_MAX, type SaveData } from '../save/storage';
import { sfx } from '../audio/sfx';
import { haptics } from '../haptics/haptics';
import type { Design } from './design';
import { pickOrder, type Order } from './judge';
import { randomCustomer } from '../ui/customers';

class GameState {
  data: SaveData = loadGame();
  /** 현재 가게에 와 있는 손님과 주문 (저장하지 않음) */
  order: Order | null = null;
  customer = 'bunny';
  private lastOrderId = '';

  load() {
    this.data = loadGame();
    this.applySettings();
  }
  save(immediate = false) {
    saveGame(this.data, immediate);
  }
  applySettings() {
    sfx.setEnabled(this.data.settings.sound);
    haptics.setEnabled(this.data.settings.haptics);
  }

  get coins() { return this.data.coins; }
  addCoins(n: number) {
    this.data.coins += n;
    this.save();
  }
  spend(n: number) {
    if (this.data.coins < n) return false;
    this.data.coins -= n;
    this.save();
    return true;
  }

  /** 다음 손님 + 주문 */
  nextOrder() {
    const o = pickOrder(this.data.ownedSheets, this.data.ownedCases, this.lastOrderId, this.data.deliveries);
    this.order = o;
    this.lastOrderId = o.id;
    this.customer = o.customer ?? randomCustomer();
    return o;
  }

  /** 납품 기록 + 앨범 저장 */
  recordDelivery(d: Design, stars: number) {
    this.data.deliveries++;
    this.data.totalStars += stars;
    this.data.lastCase = d.caseId;
    this.data.album.push({ ...d, stars, date: Date.now(), customer: this.customer });
    if (this.data.album.length > ALBUM_MAX) this.data.album.shift();
    this.order = null;
    this.save(true);
  }

  /** 인테리어 소품 개수만큼 팁 보너스 (소품 하나당 +5%) */
  get tipRate() {
    return this.data.equipped.props.length * 0.05;
  }
}

export const game = new GameState();
