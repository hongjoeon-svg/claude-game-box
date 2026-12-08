import { describe, expect, it } from 'vitest';
import { bottleneck, computePerf, gameScore, gradeFor, targetRatio, computeWorkloads } from '../src/core';
import { b, BASIC, cat, swap } from './helpers';

const royale = cat.gamesById.get('royale')!;
const GAMER = ['cpu_voltro_v5_240f', 'mobo_cube_v17m4', 'ram_d4_16', 'gpu_ar660', 'ssd_nv_500', 'psu_500b', 'case_mini_b'];

describe('병목 공식', () => {
  it('둘 다 같으면 그 값', () => {
    expect(bottleneck(0.7, 50, 50)).toBeCloseTo(50);
  });
  it('한쪽이 0이면 0', () => {
    expect(bottleneck(0.5, 0, 80)).toBe(0);
  });
  it('약한 CPU에선 GPU를 올려도 상승폭이 작다', () => {
    const gainWeakCpu = bottleneck(0.65, 100, 45) - bottleneck(0.65, 50, 45);
    const gainStrongCpu = bottleneck(0.65, 100, 95) - bottleneck(0.65, 50, 95);
    expect(gainWeakCpu).toBeLessThan(gainStrongCpu);
  });
  it('결과는 항상 두 값 사이', () => {
    const s = bottleneck(0.65, 90, 40);
    expect(s).toBeGreaterThan(40);
    expect(s).toBeLessThan(90);
  });
});

describe('게임 성능', () => {
  it('등급 경계값', () => {
    const th = royale.thresholds; // [25, 38, 52, 68]
    expect(gradeFor(th[0] - 0.01, th)).toBe(0);
    expect(gradeFor(th[0], th)).toBe(1);
    expect(gradeFor(th[2], th)).toBe(3);
    expect(gradeFor(999, th)).toBe(4);
  });

  it('그래픽카드가 없으면 내장그래픽 점수를 쓴다', () => {
    const p = computePerf(b(...BASIC), cat.games);
    expect(p.gpu).toBe(12);
  });

  it('그래픽카드를 올리면 게임 등급이 오른다', () => {
    const low = gameScore(b(...GAMER), royale);
    const high = gameScore(b(...swap(GAMER, 'gpu_px460')), royale);
    expect(high).toBeGreaterThan(low);
    expect(gradeFor(high, royale.thresholds)).toBeGreaterThan(gradeFor(low, royale.thresholds));
  });

  it('RAM 8GB면 게임 성능이 떨어진다', () => {
    expect(gameScore(b(...swap(GAMER, 'ram_d4_8')), royale)).toBeLessThan(gameScore(b(...GAMER), royale));
  });

  it('CPU 의존 게임은 CPU 업그레이드 효과가 더 크다', () => {
    const blocks = cat.gamesById.get('blocks')!; // gpuWeight 0.3
    const cyber = cat.gamesById.get('cyber')!;   // gpuWeight 0.8
    const before = b(...GAMER);
    const after = b(...swap(GAMER, 'cpu_voltro_v7_270', 'cooler_air_dual'));
    const gain = (g: typeof blocks) => gameScore(after, g) / gameScore(before, g);
    expect(gain(blocks)).toBeGreaterThan(gain(cyber));
  });
});

describe('작업 성능', () => {
  it('영상편집은 RAM 32GB 미만이면 감점', () => {
    const ws16 = computeWorkloads(b(...GAMER)).editing;
    const ws32 = computeWorkloads(b(...swap(GAMER, 'ram_d4_32'))).editing;
    expect(ws32 / ws16).toBeGreaterThan(1.2);
  });

  it('AI 점수는 VRAM이 부족하면 깎인다', () => {
    const v8 = computeWorkloads(b(...swap(GAMER, 'gpu_px460'))).ai;   // 52점, 8GB
    const v12 = computeWorkloads(b(...swap(GAMER, 'gpu_ar770'))).ai;  // 62점, 12GB
    expect(v8).toBeCloseTo(52 * 0.5);
    expect(v12).toBeCloseTo(62 * 0.75);
  });

  it('내장그래픽만으론 AI 점수 0', () => {
    expect(computeWorkloads(b(...BASIC)).ai).toBe(0);
  });

  it('사무용은 싼 견적으로도 충분하다', () => {
    expect(computeWorkloads(b(...BASIC)).office).toBeGreaterThan(50);
  });
});

describe('목표 달성 비율', () => {
  const perf = computePerf(b(...GAMER), cat.games);
  it('게임 목표', () => {
    const r = targetRatio({ kind: 'game', gameId: 'royale', minGrade: 2 }, perf, cat.gamesById);
    expect(r).toBeCloseTo(perf.games.royale.score / royale.thresholds[1]);
  });
  it('스펙 목표', () => {
    expect(targetRatio({ kind: 'spec', spec: 'ramGB', min: 32 }, perf, cat.gamesById)).toBeCloseTo(0.5);
  });
  it('작업 목표', () => {
    expect(targetRatio({ kind: 'workload', workload: 'office', min: perf.workloads.office }, perf, cat.gamesById)).toBeCloseTo(1);
  });
});
