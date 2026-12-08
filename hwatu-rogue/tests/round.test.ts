import { describe, expect, it } from 'vitest';
import { RELICS } from '../src/core/relics';
import {
  createRound,
  finishRound,
  isRoundOver,
  playCard,
  stopRound,
  type RoundState,
} from '../src/core/round';
import { cards } from './helpers';

/** 손패·바닥·더미를 직접 정해서 판 상태를 만듦 */
function setup(hand: string[], floor: string[], draw: string[], extra: Partial<RoundState> = {}): RoundState {
  return {
    target: 100,
    turnsTotal: 5,
    turnsLeft: 5,
    hand: cards(...hand),
    floor: cards(...floor),
    drawPile: cards(...draw),
    captured: [],
    stats: { jjok: 0, ppeok: 0, ttadak: 0 },
    stopped: false,
    modifiers: [],
    yakuLevels: {},
    money: 0,
    ...extra,
  };
}
const ids = (list: { uid: string }[]) => list.map((c) => c.uid).sort();

describe('판 시작', () => {
  it('손패 8, 바닥 8, 더미 32, 5턴', () => {
    const s = createRound({ seed: 1, target: 100 });
    expect([s.hand.length, s.floor.length, s.drawPile.length, s.turnsLeft]).toEqual([8, 8, 32, 5]);
    expect(new Set([...s.hand, ...s.floor, ...s.drawPile].map((c) => c.uid)).size).toBe(48);
  });

  it('같은 시드면 같은 배분', () => {
    expect(ids(createRound({ seed: 9, target: 1 }).hand)).toEqual(ids(createRound({ seed: 9, target: 1 }).hand));
  });

  it('턴 수는 손패 장수를 넘지 않음', () => {
    expect(createRound({ seed: 1, target: 1, handSize: 4, turns: 5 }).turnsLeft).toBe(4);
  });
});

describe('한 턴', () => {
  it('짝이 있으면 먹고, 뒤집은 패도 짝이 있으면 먹음', () => {
    const { state, events } = playCard(setup(['m01_gwang'], ['m01_pi1', 'm05_pi1'], ['m05_pi2']), 'm01_gwang');
    expect(ids(state.captured)).toEqual(['m01_gwang', 'm01_pi1', 'm05_pi1', 'm05_pi2']);
    expect(state.floor).toEqual([]);
    expect(events.map((e) => e.type)).toEqual(['play', 'capture', 'flip', 'capture']);
    expect(state.turnsLeft).toBe(4);
  });

  it('짝이 없으면 바닥에 놓임', () => {
    const { state } = playCard(setup(['m01_gwang'], ['m02_pi1'], ['m03_pi1']), 'm01_gwang');
    expect(ids(state.floor)).toEqual(['m01_gwang', 'm02_pi1', 'm03_pi1']);
    expect(state.captured).toEqual([]);
  });

  it('바닥에 같은 월 2장이면 고른 카드를 먹음', () => {
    const s = setup(['m01_pi1'], ['m01_gwang', 'm01_tti'], ['m05_pi1']);
    expect(ids(playCard(s, 'm01_pi1', 'm01_tti').state.captured)).toEqual(['m01_pi1', 'm01_tti']);
  });

  it('고르지 않으면 점수가 높은 쪽(광)을 자동 선택', () => {
    const s = setup(['m01_pi1'], ['m01_tti', 'm01_gwang'], ['m05_pi1']);
    expect(ids(playCard(s, 'm01_pi1').state.captured)).toEqual(['m01_gwang', 'm01_pi1']);
  });

  it('바닥에 같은 월 3장이면 4장 다 먹음', () => {
    const s = setup(['m01_pi2'], ['m01_gwang', 'm01_tti', 'm01_pi1'], ['m05_pi1']);
    expect(playCard(s, 'm01_pi2').state.captured).toHaveLength(4);
  });

  it('쪽: 짝 없이 놓은 패와 뒤집은 패가 같은 월', () => {
    const { state, events } = playCard(setup(['m01_gwang'], ['m02_pi1'], ['m01_pi1']), 'm01_gwang');
    expect(ids(state.captured)).toEqual(['m01_gwang', 'm01_pi1']);
    expect(state.stats.jjok).toBe(1);
    expect(events.some((e) => e.type === 'jjok')).toBe(true);
  });

  it('뻑: 짝을 지었는데 뒤집은 패도 같은 월이면 3장 모두 바닥에 남음', () => {
    const { state } = playCard(setup(['m01_gwang'], ['m01_pi1'], ['m01_pi2']), 'm01_gwang');
    expect(state.captured).toEqual([]);
    expect(ids(state.floor)).toEqual(['m01_gwang', 'm01_pi1', 'm01_pi2']);
    expect(state.stats.ppeok).toBe(1);
  });

  it('뻑 더미는 4번째 패로 한꺼번에 먹음', () => {
    const s = setup(['m01_tti'], ['m01_gwang', 'm01_pi1', 'm01_pi2'], ['m05_pi1']);
    expect(playCard(s, 'm01_tti').state.captured).toHaveLength(4);
  });

  it('따닥: 바닥 2장 중 하나와 짝 + 뒤집은 패도 같은 월 → 4장 모두', () => {
    const { state } = playCard(setup(['m01_gwang'], ['m01_pi1', 'm01_pi2'], ['m01_tti']), 'm01_gwang');
    expect(state.captured).toHaveLength(4);
    expect(state.stats.ttadak).toBe(1);
  });

  it('뒤집은 패가 바닥 2장과 맞으면 자동으로 좋은 쪽을 먹음', () => {
    const { state } = playCard(setup(['m05_pi1'], ['m03_pi1', 'm03_gwang'], ['m03_tti']), 'm05_pi1');
    expect(ids(state.captured)).toEqual(['m03_gwang', 'm03_tti']);
  });

  it('더미가 비어 있으면 뒤집기 없이 진행', () => {
    const { state, events } = playCard(setup(['m01_gwang'], ['m01_pi1'], []), 'm01_gwang');
    expect(state.captured).toHaveLength(2);
    expect(events.some((e) => e.type === 'flip')).toBe(false);
  });

  it('원래 상태는 바뀌지 않음', () => {
    const s = setup(['m01_gwang'], ['m01_pi1'], ['m05_pi1']);
    playCard(s, 'm01_gwang');
    expect(s.hand).toHaveLength(1);
    expect(s.captured).toHaveLength(0);
  });
});

describe('판 끝', () => {
  it('마지막 턴을 쓰면 끝나고, 끝난 판에서는 더 낼 수 없음', () => {
    const s = setup(['m01_gwang', 'm02_pi1'], ['m03_pi1'], ['m04_pi1', 'm06_pi1'], { turnsLeft: 1 });
    const { state } = playCard(s, 'm01_gwang');
    expect(isRoundOver(state)).toBe(true);
    expect(() => playCard(state, 'm02_pi1')).toThrow();
  });

  it('목표 점수 이상이면 클리어', () => {
    const s = setup([], [], [], { captured: cards('m01_gwang', 'm03_gwang', 'm08_gwang'), target: 240 });
    expect(finishRound(s)).toMatchObject({ cleared: true, score: { total: 240 } });
    expect(finishRound({ ...s, target: 241 }).cleared).toBe(false);
  });

  it('스톱하면 남은 턴이 부적(모래시계)에 반영됨', () => {
    const s = setup(['m02_pi1'], [], [], {
      captured: cards('m01_gwang', 'm03_gwang', 'm08_gwang'),
      turnsLeft: 3,
      modifiers: [RELICS.turns_left_chips10],
    });
    const stopped = stopRound(s);
    expect(isRoundOver(stopped)).toBe(true);
    expect(finishRound(stopped).score.total).toBe((60 + 30) * 4);
  });
});
