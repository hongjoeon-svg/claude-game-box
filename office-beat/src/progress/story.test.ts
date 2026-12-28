import { describe, expect, it } from 'vitest';
import { CHART_ENTRIES } from '../rhythm/charts';
import {
  DEPARTMENTS,
  chaptersCleared,
  currentRank,
  emptyProgress,
  isUnlocked,
  markSeen,
  pendingCutscene,
  recordPlay,
  sanitizeProgress,
  storyStages,
  type Progress,
} from './story';
import { CUTSCENES } from './cutscenes';

const play = (p: Progress, id: string, g: 'S' | 'A' | 'B' | 'C', acc = 0.9) => recordPlay(p, id, g, acc).progress;

describe('승진 스토리', () => {
  it('스토리 스테이지·컷씬이 실제로 존재', () => {
    for (const id of storyStages()) expect(CHART_ENTRIES.some((e) => e.chart?.id === id), id).toBe(true);
    for (const d of DEPARTMENTS) {
      if (d.intro) expect(CUTSCENES[d.intro], d.intro).toBeTruthy();
      for (const c of d.chapters) expect(CUTSCENES[c.cutscene], c.cutscene).toBeTruthy();
    }
  });

  it('처음엔 첫 스테이지만 열림 + 입사 컷씬', () => {
    const p = emptyProgress();
    expect(isUnlocked(p, 'stamp')).toBe(true);
    expect(isUnlocked(p, 'elevator')).toBe(false);
    expect(isUnlocked(p, 'sample-file')).toBe(true); // 스토리 밖
    expect(pendingCutscene(p)).toBe('intro');
    expect(currentRank(p)).toBe(0);
  });

  it('C는 클리어가 아님, B 이상이면 다음 스테이지 열림', () => {
    let p = markSeen(emptyProgress(), 'intro');
    p = play(p, 'stamp', 'C');
    expect(isUnlocked(p, 'elevator')).toBe(false);
    p = play(p, 'stamp', 'B');
    expect(isUnlocked(p, 'elevator')).toBe(true);
    expect(pendingCutscene(p)).toBe(null);
  });

  it('챕터를 다 깨면 승진 컷씬이 하나씩', () => {
    let p = markSeen(emptyProgress(), 'intro');
    p = play(play(p, 'stamp', 'A'), 'elevator', 'S');
    expect(chaptersCleared(p)).toBe(1);
    expect(currentRank(p)).toBe(1);
    expect(pendingCutscene(p)).toBe('promote1');
    p = markSeen(p, 'promote1');
    for (const id of ['toast', 'tabclose', 'typing', 'punchout']) p = play(p, id, 'B');
    expect(currentRank(p)).toBe(2); // 시험 전엔 과장
    expect(pendingCutscene(p)).toBe('promote2');
    p = markSeen(p, 'promote2');
    expect(pendingCutscene(p)).toBe('exam');
    p = markSeen(p, 'exam');
    expect(isUnlocked(p, 'remix')).toBe(true);
    p = play(p, 'remix', 'A');
    expect(currentRank(p)).toBe(3);
    expect(pendingCutscene(p)).toBe('ending');
  });

  it('최고 기록: 평가 우선, 같으면 정확도', () => {
    let r = recordPlay(emptyProgress(), 'stamp', 'B', 0.7);
    expect(r.newBest && r.firstClear).toBe(true);
    r = recordPlay(r.progress, 'stamp', 'C', 0.99);
    expect(r.newBest).toBe(false);
    expect(r.progress.best.stamp).toEqual({ grade: 'B', accuracy: 0.7, plays: 2, clears: 1, diff: 'normal' });
    r = recordPlay(r.progress, 'stamp', 'B', 0.75);
    expect(r.newBest).toBe(true);
    expect(r.firstClear).toBe(false);
  });

  it('깨진 저장 데이터', () => {
    expect(sanitizeProgress(null)).toEqual(emptyProgress());
    const p = sanitizeProgress({ best: { stamp: { grade: 'S', accuracy: 1, plays: 3, clears: 2 }, bad: { grade: 'Z' } }, seen: ['intro', 3] });
    expect(Object.keys(p.best)).toEqual(['stamp']);
    expect(p.seen).toEqual(['intro']);
  });
});
