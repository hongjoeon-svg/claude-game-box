// 공용 수학 유틸: 보간, 이징, 스프링, 난수

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay);
export const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
export const randInt = (lo: number, hi: number) => Math.floor(rand(lo, hi + 1));
export const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** 프레임레이트와 무관하게 부드럽게 따라가기 (지수 감쇠) */
export const damp = (cur: number, target: number, speed: number, dt: number) =>
  lerp(cur, target, 1 - Math.exp(-speed * dt));

export const easeOutBack = (t: number) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

/**
 * 감쇠 스프링. 값을 target 쪽으로 튕기듯 수렴시킨다.
 * 스티커를 붙일 때의 스케일 바운스, 압착 후 복원 등에 사용.
 */
export class Spring {
  v = 0;
  constructor(public x: number, public target = x, public k = 520, public c = 16) {}
  update(dt: number) {
    // 큰 dt에서도 폭주하지 않도록 잘게 나눠 적분
    const steps = Math.ceil(dt / (1 / 120));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const a = -this.k * (this.x - this.target) - this.c * this.v;
      this.v += a * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  /** 현재 값에서 순간적으로 튕김 */
  kick(x: number, v = 0) {
    this.x = x;
    this.v = v;
  }
  get settled() {
    return Math.abs(this.x - this.target) < 0.001 && Math.abs(this.v) < 0.01;
  }
}

/** 시드 고정 난수 (스티커별 기포 위치처럼 매번 같아야 하는 값) */
export function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
