import { describe, expect, it } from 'vitest';
import { beatToSec, judgePoints, newChart, parseChart, secToBeat, serializeChart } from './chart';
import { CHART_ENTRIES } from './charts';
import { fitTempo } from './tempo';

describe('chart v1', () => {
  it('stages/*.json 전부 유효', () => {
    expect(CHART_ENTRIES.length).toBeGreaterThan(0);
    for (const e of CHART_ENTRIES) expect(e.error, e.file).toBeNull();
  });

  it('직렬화 → 파싱 왕복이 같음', () => {
    const c = newChart('x', '엑스');
    c.notes = [
      { beat: 4, type: 'tap' },
      { beat: 2, type: 'hold', len: 1.5 },
      { beat: 6, type: 'double', gap: 0.25 },
    ];
    const back = parseChart(JSON.parse(serializeChart(c)));
    expect(back.notes.map((n) => n.beat)).toEqual([2, 4, 6]);
    expect(back.notes[0]).toEqual({ beat: 2, type: 'hold', len: 1.5 });
    expect(back.notes[2]).toEqual({ beat: 6, type: 'double', gap: 0.25 });
    expect(serializeChart(back)).toBe(serializeChart(c));
  });

  it('view·events 왕복, 기본값', () => {
    const c = newChart('x', '엑스');
    c.view = 'tabclose';
    c.events = [{ beat: 9, type: 'fake' }, { beat: 3, type: 'fake' }];
    const back = parseChart(JSON.parse(serializeChart(c)));
    expect(back.view).toBe('tabclose');
    expect(back.events).toEqual([{ beat: 3, type: 'fake' }, { beat: 9, type: 'fake' }]);
    expect(serializeChart(back)).toBe(serializeChart(c));
    const plain = parseChart({ id: 'a', title: 'a', bpm: 120, lengthBeats: 8, music: { type: 'generated', preset: 'metronome' }, notes: [] });
    expect(plain.view).toBe('stamp');
    expect(plain.events).toEqual([]);
    expect(serializeChart(plain)).not.toContain('events');
  });

  it('노트 한 줄에 하나', () => {
    const c = newChart();
    c.notes = [{ beat: 1, type: 'tap' }];
    expect(serializeChart(c)).toContain('    { "beat": 1, "type": "tap" }');
  });

  it('오류 메시지', () => {
    const base = { id: 'a', title: 'a', bpm: 120, lengthBeats: 8, music: { type: 'generated', preset: 'metronome' } };
    expect(() => parseChart({ ...base, notes: [{ beat: 1, type: 'hold' }] })).toThrow(/len/);
    expect(() => parseChart({ ...base, notes: [{ beat: 9 }] })).toThrow(/lengthBeats/);
    expect(() => parseChart({ ...base, notes: [{ beat: 1, type: 'slide' }] })).toThrow(/slide/);
    expect(() => parseChart({ ...base, music: { type: 'file' }, notes: [] })).toThrow(/music/);
    expect(parseChart({ ...base, notes: [{ beat: 1 }] }).notes[0].type).toBe('tap');
  });

  it('double은 판정 시점 2개', () => {
    const c = newChart();
    c.notes = [{ beat: 2, type: 'double', gap: 0.5 }, { beat: 4, type: 'tap' }];
    expect(judgePoints(c).map((p) => [p.time, p.noteIndex, p.part])).toEqual([
      [1, 0, 0],
      [1.25, 0, 1],
      [2, 1, 0],
    ]);
  });

  it('박 ↔ 초 (오프셋 포함)', () => {
    const c = { bpm: 100, offsetMs: 250 };
    expect(beatToSec(c, 4)).toBeCloseTo(2.65, 9);
    expect(secToBeat(c, 2.65)).toBeCloseTo(4, 9);
  });
});

describe('fitTempo', () => {
  const make = (bpm: number, offset: number, firstBeat: number, n: number, jitter = 0.008) => {
    let seed = 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
    return Array.from({ length: n }, (_, i) => offset + (firstBeat + i) * (60 / bpm) + rnd() * jitter);
  };

  it('정수 BPM과 오프셋을 찾음', () => {
    const r = fitTempo(make(128, 0.31, 3, 20));
    expect(r.ok).toBe(true);
    expect(r.bpm).toBe(128);
    expect(r.offsetMs).toBeGreaterThan(300);
    expect(r.offsetMs).toBeLessThan(320);
  });

  it('탭을 빼먹어도 번호를 맞춤', () => {
    const taps = make(100, 0.1, 0, 20).filter((_, i) => i !== 5 && i !== 11);
    const r = fitTempo(taps);
    expect(r.bpm).toBe(100);
    expect(r.offsetMs).toBeCloseTo(100, -1);
  });

  it('소수 BPM 유지', () => {
    const r = fitTempo(make(97.5, 0.2, 0, 24, 0.002));
    expect(r.bpm).toBeCloseTo(97.5, 1);
  });

  it('탭이 적으면 실패', () => {
    expect(fitTempo([0, 0.5, 1]).ok).toBe(false);
  });
});
