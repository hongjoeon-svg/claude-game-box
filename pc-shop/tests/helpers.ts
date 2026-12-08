import { loadDefaultCatalog, type Build, type Part } from '../src/core';

export const cat = loadDefaultCatalog();

/** 부품 id 목록으로 Build 만들기 */
export function b(...ids: string[]): Build {
  const out: Build = {};
  for (const id of ids) {
    const p = cat.byId.get(id);
    if (!p) throw new Error(`테스트: 부품 없음 ${id}`);
    (out as Record<string, Part>)[p.category] = p;
  }
  return out;
}

/** 내장그래픽·기본쿨러로 돌아가는 최소 정상 견적 */
export const BASIC = ['cpu_voltro_v3_120', 'mobo_cube_v17m4', 'ram_d4_16', 'ssd_nv_500', 'psu_400', 'case_mini_b'];

/** 배열에서 카테고리가 같은 부품을 교체 */
export function swap(ids: string[], ...replacements: string[]): string[] {
  const out = ids.slice();
  for (const r of replacements) {
    const cat_ = cat.byId.get(r)!.category;
    const i = out.findIndex((id) => cat.byId.get(id)!.category === cat_);
    if (i >= 0) out[i] = r; else out.push(r);
  }
  return out;
}

export function without(ids: string[], category: string): string[] {
  return ids.filter((id) => cat.byId.get(id)!.category !== category);
}
