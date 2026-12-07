import { describe, expect, it } from 'vitest';
import { checkBuild, powerDraw, BASE_POWER, type IssueCode } from '../src/core';
import { b, BASIC, swap, without } from './helpers';

const codes = (ids: string[]) => checkBuild(b(...ids)).issues.map((i) => i.code);
const fatalCodes = (ids: string[]) => checkBuild(b(...ids)).issues.filter((i) => i.severity === 'fatal').map((i) => i.code);

// NX5 플랫폼 기본 세트 (그래픽카드 + 별도 쿨러)
const NX5 = ['cpu_nexa_n7_580x', 'mobo_cube_n5m', 'ram_d5_16', 'gpu_px460', 'ssd_nv_1t', 'psu_600b', 'case_mid_b', 'cooler_air_dual'];

describe('호환성 검사 — 정상', () => {
  it('내장그래픽 + 기본쿨러 최소 견적은 문제없이 부팅된다', () => {
    const r = checkBuild(b(...BASIC));
    expect(r.ok).toBe(true);
    expect(r.issues).toEqual([]);
    expect(r.bootFail).toBeUndefined();
  });

  it('그래픽카드·별도 쿨러가 있는 견적도 정상', () => {
    expect(checkBuild(b(...NX5)).issues).toEqual([]);
  });

  it('소비 전력 = CPU TDP + GPU + 기본 전력', () => {
    expect(powerDraw(b(...NX5))).toBe(120 + 160 + BASE_POWER);
  });
});

describe('호환성 검사 — 치명적 오류', () => {
  const cases: [string, string[], IssueCode, string][] = [
    ['메인보드 누락', without(BASIC, 'mobo'), 'MISSING_PART', 'no_post'],
    ['파워 누락', without(BASIC, 'psu'), 'MISSING_PART', 'no_power'],
    ['SSD 누락', without(BASIC, 'ssd'), 'NO_BOOT_DEVICE', 'no_boot_device'],
    ['내장그래픽 없는 CPU + 그래픽카드 없음', swap(BASIC, 'cpu_voltro_v5_240f'), 'MISSING_PART', 'no_post'],
    ['기본쿨러 없는 CPU + 쿨러 없음', without(NX5, 'cooler'), 'THERMAL', 'thermal_shutdown'],
    ['CPU·보드 소켓 불일치', swap(NX5, 'mobo_cube_v17m4', 'ram_d4_16'), 'SOCKET_MISMATCH', 'wont_fit'],
    ['쿨러 소켓 미지원', swap(NX5, 'cooler_air_basic'), 'COOLER_SOCKET', 'wont_fit'],
    ['RAM 규격 불일치', swap(BASIC, 'ram_d5_16'), 'RAM_TYPE', 'no_post'],
    ['RAM 슬롯 초과', swap(NX5, 'ram_d5_128'), 'RAM_SLOTS', 'no_post'],
    ['ATX 보드 + 미니타워', swap(['cpu_nexa_n5_350g', 'ram_d4_16', 'ssd_nv_500', 'psu_400', 'case_mini_b'], 'mobo_main_n4a'), 'FORM_FACTOR', 'wont_fit'],
    ['그래픽카드가 케이스보다 김', swap(NX5, 'case_mini_b', 'gpu_px470', 'psu_750g', 'cooler_aio_240'), 'GPU_TOO_LONG', 'wont_fit'],
    ['공랭 쿨러가 너무 높음', swap(NX5, 'case_mini_b'), 'COOLER_TOO_TALL', 'wont_fit'],
    ['라디에이터 장착 불가', swap(NX5, 'case_mini_b', 'cooler_aio_360'), 'RADIATOR', 'wont_fit'],
    ['파워 용량 부족', ['cpu_voltro_v9_290k', 'mobo_main_v17a5', 'ram_d5_32', 'gpu_px490', 'ssd_nv_1t', 'psu_600b', 'case_big_b', 'cooler_aio_360'], 'PSU_INSUFFICIENT', 'no_power'],
    ['쿨러 용량 < CPU 발열', swap(NX5, 'cpu_nexa_n9_595x', 'cooler_air_white'), 'THERMAL', 'thermal_shutdown'],
  ];

  for (const [name, ids, code, boot] of cases) {
    it(name, () => {
      const r = checkBuild(b(...ids));
      expect(r.ok).toBe(false);
      expect(fatalCodes(ids)).toContain(code);
      expect(r.issues.find((i) => i.code === code)?.bootFail).toBe(boot);
      // 문제 메시지는 사람이 읽을 수 있는 한국어
      expect(r.issues.every((i) => i.message.length > 5)).toBe(true);
    });
  }

  it('여러 문제가 동시에 보고되고, 첫 치명 문제로 부팅 실패 연출이 정해진다', () => {
    const ids = swap(without(NX5, 'cooler'), 'ram_d4_16', 'case_mini_b');
    const r = checkBuild(b(...ids));
    const c = r.issues.map((i) => i.code);
    expect(c).toEqual(expect.arrayContaining(['THERMAL', 'RAM_TYPE']));
    expect(r.bootFail).toBe(r.issues.find((i) => i.severity === 'fatal')!.bootFail);
  });

  it('빈 조립대는 필수 부품 누락을 모두 알려준다', () => {
    const r = checkBuild({});
    expect(r.ok).toBe(false);
    expect(r.issues.length).toBeGreaterThanOrEqual(6);
  });
});

describe('호환성 검사 — 경고 (부팅은 됨)', () => {
  // V5-240(65W) + AR-770(245W) + 60W = 370W
  const tight = ['cpu_voltro_v5_240', 'mobo_cube_v17m4', 'ram_d4_16', 'gpu_ar770', 'ssd_nv_500', 'psu_400', 'case_mid_b'];

  it('파워 부하율 80% 초과면 경고', () => {
    const r = checkBuild(b(...tight));
    expect(r.ok).toBe(true);
    expect(codes(tight)).toContain('PSU_TIGHT');
    expect(r.psuLoad).toBeCloseTo(370 / 400);
  });

  it('여유 있는 파워면 경고 없음', () => {
    expect(codes(swap(tight, 'psu_600b'))).not.toContain('PSU_TIGHT');
  });

  it('케이스 통풍 부족이면 경고', () => {
    const hot = swap(tight, 'psu_600b', 'case_mini_b'); // 발열 310W > 미니타워 260W
    const r = checkBuild(b(...hot));
    expect(r.ok).toBe(true);
    expect(codes(hot)).toContain('THERMAL_CASE');
    expect(r.heat).toBe(310);
  });

  it('수랭은 케이스 배출 여유를 늘린다', () => {
    const r1 = checkBuild(b(...swap(NX5, 'cooler_air_dual')));
    const r2 = checkBuild(b(...swap(NX5, 'cooler_aio_240')));
    expect(r2.heatCapacity).toBeGreaterThan(r1.heatCapacity);
  });

  it('기본 쿨러는 시끄럽고 좋은 수랭은 조용하다', () => {
    const stock = checkBuild(b(...BASIC)).noise;
    const quiet = checkBuild(b(...swap(NX5, 'cooler_aio_240'))).noise;
    expect(stock).toBeGreaterThan(quiet);
  });
});
