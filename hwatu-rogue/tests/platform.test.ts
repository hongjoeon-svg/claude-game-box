import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { JsonStore, MemoryStore } from '../src/platform/storage';

describe('시드 난수', () => {
  it('같은 시드면 같은 수열', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });

  it('상태 저장 후 복원하면 이어서 같은 수열', () => {
    const a = new Rng(7);
    a.next();
    const b = Rng.fromState(a.state);
    expect(b.next()).toBe(a.next());
  });

  it('섞기는 원본을 바꾸지 않고 같은 원소를 유지', () => {
    const src = Array.from({ length: 48 }, (_, i) => i);
    const out = new Rng(1).shuffle(src);
    expect(out).not.toEqual(src);
    expect([...out].sort((x, y) => x - y)).toEqual(src);
    expect(src[0]).toBe(0);
  });

  it('int 범위', () => {
    const r = new Rng(3);
    for (let i = 0; i < 200; i++) {
      const v = r.int(1, 6);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
    }
  });
});

describe('저장소', () => {
  it('JSON 저장·불러오기, 버전이 다르면 무시', async () => {
    const s = new JsonStore(new MemoryStore());
    await s.save('run', 1, { stage: 3 });
    expect(await s.load('run', 1)).toEqual({ stage: 3 });
    expect(await s.load('run', 2)).toBeNull();
    await s.remove('run');
    expect(await s.load('run', 1)).toBeNull();
  });
});
