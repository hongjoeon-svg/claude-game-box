import { describe, expect, it } from 'vitest';
import { BOSSES, FINAL_BOSSES, NORMAL_BOSSES } from '../src/core/bosses';
import {
  DEFAULT_PROFILE,
  lockedRelics,
  noteRelic,
  noteRound,
  noteRunStart,
  noteWin,
  UNLOCK_ON_WIN,
} from '../src/core/profile';
import { createRound, playCard } from '../src/core/round';
import type { RelicId } from '../src/core/relics';
import {
  activeRelics,
  ANTE_ROUNDS,
  applyClear,
  bossForRound,
  computeReward,
  createRun,
  isBossRound,
  justReachedEnding,
  nextRoundConfig,
} from '../src/core/run';
import { fromSavedRound, isValidSave, toSavedRound } from '../src/core/save';
import { openShop } from '../src/core/shop';
import { Session } from '../src/game/session';
import { JsonStore, MemoryStore } from '../src/platform/storage';

describe('보스 일정', () => {
  it('3, 6, 8판이 보스 (1부터 셈)', () => {
    const boss = Array.from({ length: ANTE_ROUNDS }, (_, i) => isBossRound(i));
    expect(boss).toEqual([false, false, true, false, false, true, false, true]);
  });

  it('8판은 최종 보스, 나머지는 일반 보스이고 한 런에서 겹치지 않음', () => {
    for (let seed = 1; seed < 30; seed++) {
      const run = createRun(seed);
      expect(FINAL_BOSSES).toContain(bossForRound(run, 7));
      const normals = [2, 5, 8, 11].map((i) => bossForRound(run, i));
      normals.forEach((b) => expect(NORMAL_BOSSES).toContain(b));
      expect(new Set(normals).size).toBe(4);
      expect(bossForRound(run, 0)).toBeNull();
    }
  });

  it('같은 시드면 같은 보스 (상점에서 미리 보기 가능)', () => {
    expect(bossForRound(createRun(7), 2)).toBe(bossForRound(createRun(7), 2));
  });

  it('nextRoundConfig 는 보스를 돌려주고 modifier 끝에 붙임', () => {
    const run = { ...createRun(3), roundIndex: 2 };
    const { boss, config } = nextRoundConfig(run);
    expect(boss).not.toBeNull();
    expect(config.modifiers!.slice(-1)[0].id).toBe(boss);
  });
});

describe('보스 효과', () => {
  it('손패 축소: 손패 6장', () => {
    const s = createRound({ seed: 1, target: 100, modifiers: [BOSSES.small_hand] });
    expect(s.hand).toHaveLength(6);
  });

  it('바닥 축소: 바닥 6장', () => {
    const s = createRound({ seed: 1, target: 100, modifiers: [BOSSES.narrow_floor] });
    expect(s.floor).toHaveLength(6);
  });

  it('턴 단축: 4턴', () => {
    const s = createRound({ seed: 1, target: 100, modifiers: [BOSSES.short_turns] });
    expect(s.turnsTotal).toBe(4);
  });

  it('봉인: 첫 번째 부적이 꺼짐', () => {
    const run = { ...createRun(1), relics: ['gwang_x2', 'pi_chips'] as RelicId[] };
    expect(activeRelics(run, 'seal_relic')).toEqual(['pi_chips']);
    expect(activeRelics(run, null)).toEqual(['gwang_x2', 'pi_chips']);
  });

  it('보스판 클리어 보상에 보스 격파 보너스', () => {
    const run = { ...createRun(1), roundIndex: 2, money: 0 };
    const round = { ...createRound({ seed: 1, target: 10 }), turnsLeft: 0 };
    const r = computeReward(run, round, 50);
    expect(r.lines.map((l) => l.label)).toContain('보스 격파');
  });
});

describe('엔딩·해금', () => {
  it('8판을 깨면 cleared, 처음 한 번만 엔딩', () => {
    const r7 = { ...createRun(1), roundIndex: 7 };
    const r8 = applyClear(r7, { lines: [], total: 0 });
    expect(r8.cleared).toBe(true);
    expect(justReachedEnding(r7, r8)).toBe(true);
    const r9 = applyClear(r8, { lines: [], total: 0 });
    expect(justReachedEnding(r8, r9)).toBe(false);
  });

  it('첫 엔딩 전에는 잠긴 부적이 상점에 안 나옴', () => {
    const locked = lockedRelics(DEFAULT_PROFILE);
    expect(locked).toEqual([...UNLOCK_ON_WIN]);
    let run = createRun(9, locked);
    for (let i = 0; i < 60; i++) {
      const { run: r, shop } = openShop(run);
      run = r;
      for (const it of shop.items) if (it.kind === 'relic') expect(locked).not.toContain(it.relic);
    }
  });

  it('첫 엔딩에서 해금', () => {
    const { profile, unlocked } = noteWin(DEFAULT_PROFILE);
    expect(unlocked).toEqual([...UNLOCK_ON_WIN]);
    expect(lockedRelics(profile)).toEqual([]);
    expect(noteWin(profile).unlocked).toEqual([]);
  });
});

describe('프로필', () => {
  it('기록 갱신과 도감', () => {
    let p = noteRunStart(DEFAULT_PROFILE);
    p = noteRelic(p, 'gwang_x2');
    p = noteRelic(p, 'gwang_x2');
    p = noteRound(p, { score: 300, yaku: ['gwang', 'pi'], roundsCleared: 2, bossBeaten: 'chip_tax' });
    p = noteRound(p, { score: 100, yaku: ['pi'], roundsCleared: 1 });
    expect(p).toMatchObject({
      runs: 1,
      bestScore: 300,
      bestRound: 2,
      seenRelics: ['gwang_x2'],
      seenYaku: ['gwang', 'pi'],
      bossesBeaten: ['chip_tax'],
    });
  });
});

describe('저장·이어하기', () => {
  it('판 저장 → 불러오기 하면 modifier 가 다시 붙고 계속 진행 가능', () => {
    const run = { ...createRun(4), roundIndex: 2, relics: ['pi_chips'] as RelicId[] };
    const { config, boss } = nextRoundConfig(run);
    let state = createRound(config);
    state = playCard(state, state.hand[0].uid).state;
    const saved = JSON.parse(JSON.stringify(toSavedRound(state, boss)));
    const loaded = fromSavedRound(saved, run);
    expect(loaded.boss).toBe(boss);
    expect(loaded.state.modifiers.map((m) => m.id)).toEqual(state.modifiers.map((m) => m.id));
    expect(loaded.state.hand).toEqual(state.hand);
    expect(() => playCard(loaded.state, loaded.state.hand[0].uid)).not.toThrow();
  });

  it('깨진 저장은 거부', () => {
    expect(isValidSave(null)).toBe(false);
    expect(isValidSave({ run: {}, phase: 'round' })).toBe(false);
    expect(isValidSave({ run: createRun(1), phase: 'shop' })).toBe(false);
  });

  it('Session: 상점 저장 → 새 세션에서 이어하기', async () => {
    const store = new JsonStore(new MemoryStore());
    const a = new Session(store);
    await a.init();
    a.newRun(11);
    const { run, shop } = openShop(a.run);
    a.run = run;
    await a.saveShop(shop);

    const b = new Session(store);
    await b.init();
    expect(b.hasSave).toBe(true);
    expect(b.profile.runs).toBe(1);
    expect(await b.continueRun()).toBe('shop');
    expect(b.run).toEqual(run);
    expect(b.resumeShop).toEqual(shop);

    await b.clearSave();
    const c = new Session(store);
    await c.init();
    expect(c.hasSave).toBe(false);
    expect(await c.continueRun()).toBeNull();
  });

  it('Session: 설정·튜토리얼 여부는 프로필과 같이 저장', async () => {
    const store = new JsonStore(new MemoryStore());
    const a = new Session(store);
    await a.init();
    expect(a.profile.settings).toEqual({ sfx: true, music: true, haptics: true });
    await a.updateSettings({ music: false });
    a.profile = { ...a.profile, tutorialSeen: true };
    await a.saveProfile();
    const b = new Session(store);
    await b.init();
    expect(b.profile.settings.music).toBe(false);
    expect(b.profile.tutorialSeen).toBe(true);
  });
});
