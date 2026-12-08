import { describe, expect, it } from 'vitest';
import { newChart } from '../rhythm/chart';
import { EditorModel, snapBeat } from './EditorModel';

const model = () => {
  const c = newChart();
  c.lengthBeats = 32;
  c.notes = [
    { beat: 4, type: 'tap' },
    { beat: 8, type: 'tap' },
    { beat: 12, type: 'tap' },
  ];
  return new EditorModel(c);
};

describe('snapBeat', () => {
  it('그리드에 맞춤', () => {
    expect(snapBeat(4.13, 4)).toBe(4.25);
    expect(snapBeat(4.13, 2)).toBe(4);
    expect(snapBeat(4.3, 3)).toBeCloseTo(4.3333, 4);
    expect(snapBeat(4.1234567, 0)).toBe(4.123);
  });
});

describe('EditorModel', () => {
  it('추가 · 중복 방지 · 정렬 · 되돌리기', () => {
    const m = model();
    expect(m.addNote(6)).not.toBeNull();
    expect(m.addNote(6)).toBeNull();
    expect(m.notes.map((n) => n.beat)).toEqual([4, 6, 8, 12]);
    m.undo();
    expect(m.notes.map((n) => n.beat)).toEqual([4, 8, 12]);
    expect(m.addNote(40)).toBeNull(); // 곡 밖
  });

  it('종류 순환과 길이 순환', () => {
    const m = model();
    const n = m.notes[0];
    m.cycleType(n);
    expect(n).toEqual({ beat: 4, type: 'double', gap: 0.5 });
    m.cycleLength(n);
    expect(n.gap).toBe(0.75);
    m.cycleType(n);
    expect(n).toEqual({ beat: 4, type: 'hold', len: 1 });
    m.cycleLength(n);
    expect(n.len).toBe(1.5);
    m.cycleType(n);
    expect(n).toEqual({ beat: 4, type: 'tap' });
  });

  it('nudge는 다른 노트와 겹치지 않음', () => {
    const m = model();
    const n = m.notes[0];
    m.nudge(n, 4);
    expect(n.beat).toBe(4);
    m.nudge(n, 0.25);
    expect(n.beat).toBe(4.25);
  });

  it('녹음: 덮어쓰기는 구간 안의 예전 노트만 지움', () => {
    const m = model();
    m.beginPass(6);
    m.recordDown(7);
    const held = m.recordDown(9)!;
    m.recordUp(held, 1.6, 2);
    m.recordDown(12); // 기존 노트와 같은 칸 → 유지
    const removed = m.endPass(14, true);
    expect(removed).toBe(1); // beat 8
    expect(m.notes).toEqual([
      { beat: 4, type: 'tap' },
      { beat: 7, type: 'tap' },
      { beat: 9, type: 'hold', len: 1.5 },
      { beat: 12, type: 'tap' },
    ]);
    m.undo(); // 녹음 한 번 통째로 되돌리기
    expect(m.notes.map((n) => n.beat)).toEqual([4, 8, 12]);
  });

  it('녹음: 추가 모드는 아무것도 안 지움, 짧게 누르면 tap', () => {
    const m = model();
    m.beginPass(0);
    const n = m.recordDown(5)!;
    m.recordUp(n, 0.3, 4);
    expect(m.endPass(32, false)).toBe(0);
    expect(m.notes.map((x) => [x.beat, x.type])).toEqual([[4, 'tap'], [5, 'tap'], [8, 'tap'], [12, 'tap']]);
  });

  it('곡 길이를 줄이면 밖의 노트 삭제', () => {
    const m = model();
    m.setMeta({ lengthBeats: 10 });
    expect(m.notes.map((n) => n.beat)).toEqual([4, 8]);
  });
});
