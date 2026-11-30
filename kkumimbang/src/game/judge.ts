// 주문 판정: 주문 규칙(JSON) + 보너스(꾸민 면적·겹침·마감)로 별점과 코인을 계산한다.
// 새 주문은 data/orders.json 에 규칙만 추가하면 된다.
import ordersJson from '../data/orders.json';
import { sprite } from '../assets/assets';
import { caseDef } from '../data/cases';
import { FAMILY_NAME, stickerDef, TAG_NAME, type ColorFamily } from '../data/stickers';
import { CASE_H, CASE_W, clipCase, STICKER_SIZE, type Design } from './design';

// ── 주문 규칙 타입 ────────────────────────────

export type Rule =
  | { type: 'color'; family: ColorFamily; min: number } // 해당 색 계열 비율 (스티커 면적 + 케이스 색)
  | { type: 'tag'; tag: string; min?: number; max?: number } // 종류별 개수
  | { type: 'sticker'; id: string; min?: number; max?: number } // 꼭 들어가야 할 스티커
  | { type: 'variety'; tag?: string; min: number } // 서로 다른 스티커 종류 수
  | { type: 'coverage'; min?: number; max?: number } // 케이스 면적 대비 꾸민 비율
  | { type: 'count'; min?: number; max?: number } // 전체 스티커 개수
  | { type: 'case'; family: ColorFamily } // 케이스 색 계열
  | { type: 'coated' }; // 코팅 여부

export interface Order {
  id: string;
  text: string;
  /** 필요한 스티커 시트 (모두 보유해야 등장) */
  need: string[];
  reward: number;
  rules: Rule[];
  customer?: string;
}

export const ORDERS = ordersJson as Order[];

export interface Check {
  label: string;
  ok: boolean;
  /** 진행 상황 (예: "2/3") */
  progress?: string;
}

export interface Judgement {
  checks: Check[];
  bonuses: Check[];
  coverage: number;
  overlap: number;
  pressedRatio: number;
  stars: number;
  coins: number;
}

// ── 규칙 → 문구 ─────────────────────────────

const pct = (v: number) => Math.round(v * 100) + '%';

export function ruleLabel(r: Rule): string {
  switch (r.type) {
    case 'color': return `${FAMILY_NAME[r.family]} 계열 ${pct(r.min)} 이상`;
    case 'tag': return countLabel(TAG_NAME[r.tag] ?? r.tag, r.min, r.max);
    case 'sticker': return countLabel(stickerDef(r.id).name, r.min ?? 1, r.max);
    case 'variety': return `${r.tag ? TAG_NAME[r.tag] + ' ' : ''}${r.min}종류 이상`;
    case 'coverage':
      if (r.max !== undefined && r.min === undefined) return `빈 공간 넉넉히 (꾸밈 ${pct(r.max)} 이하)`;
      if (r.min !== undefined && r.max === undefined) return `꽉 차게 (꾸밈 ${pct(r.min)} 이상)`;
      return `꾸민 면적 ${pct(r.min ?? 0)}~${pct(r.max ?? 1)}`;
    case 'count': return countLabel('스티커', r.min, r.max);
    case 'case': return `${FAMILY_NAME[r.family]} 케이스`;
    case 'coated': return '반짝 코팅';
  }
}

function countLabel(name: string, min?: number, max?: number) {
  if (max === 0) return `${name} 빼기`;
  if (min !== undefined && max !== undefined) return min === max ? `${name} 딱 ${min}개` : `${name} ${min}~${max}개`;
  if (max !== undefined) return `${name} ${max}개 이하`;
  return `${name} ${min ?? 1}개 이상`;
}

// ── 면적 계산 (작은 캔버스에 래스터화해서 픽셀 수로 셈) ─────

const COV_K = 0.4; // 판정용 축소 배율
let covCanvas: HTMLCanvasElement | null = null;
let caseArea = 0;
const maskArea = new Map<string, number>();

function stickerAreaFrac(id: string) {
  let a = maskArea.get(id);
  if (a === undefined) {
    const m = sprite(id).mask;
    let n = 0;
    for (let i = 0; i < m.length; i++) n += m[i];
    a = n / m.length;
    maskArea.set(id, a);
  }
  return a;
}

/** 꾸민 면적 비율과 겹침 비율 */
export function measure(d: Design) {
  const w = Math.ceil(CASE_W * COV_K), h = Math.ceil(CASE_H * COV_K);
  if (!covCanvas) {
    covCanvas = document.createElement('canvas');
    covCanvas.width = w;
    covCanvas.height = h;
  }
  const g = covCanvas.getContext('2d', { willReadFrequently: true })!;
  const count = () => {
    const data = g.getImageData(0, 0, w, h).data;
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 128) n++;
    return n;
  };
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (!caseArea) {
    g.clearRect(0, 0, w, h);
    g.save();
    clipCase(g, w / 2, h / 2, COV_K);
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.restore();
    caseArea = count();
  }
  g.clearRect(0, 0, w, h);
  g.save();
  clipCase(g, w / 2, h / 2, COV_K);
  let sum = 0;
  for (const s of d.stickers) {
    const size = STICKER_SIZE * s.scale * COV_K;
    g.save();
    g.translate(w / 2 + s.x * COV_K, h / 2 + s.y * COV_K);
    g.rotate(s.rot);
    g.drawImage(sprite(s.id).art, -size / 2, -size / 2, size, size);
    g.restore();
    sum += stickerAreaFrac(s.id) * size * size;
  }
  g.restore();
  const union = count();
  return {
    coverage: caseArea ? union / caseArea : 0,
    overlap: sum > 0 ? Math.max(0, (sum - union) / sum) : 0,
  };
}

// ── 판정 ───────────────────────────────────

function inRange(v: number, min?: number, max?: number) {
  return (min === undefined || v >= min) && (max === undefined || v <= max);
}

/** 색 계열 비율: 스티커는 면적(scale²) 가중, 케이스 색은 스티커 2개 분량으로 친다 */
function colorRatio(d: Design, family: ColorFamily) {
  let hit = 0, total = 0;
  for (const s of d.stickers) {
    const w = s.scale * s.scale;
    total += w;
    if (stickerDef(s.id).family === family) hit += w;
  }
  const cw = 2;
  total += cw;
  if (caseDef(d.caseId).family === family) hit += cw;
  return total ? hit / total : 0;
}

function checkRule(r: Rule, d: Design, coverage: number): Check {
  const label = ruleLabel(r);
  const defs = d.stickers.map((s) => stickerDef(s.id));
  switch (r.type) {
    case 'color': {
      const v = colorRatio(d, r.family);
      return { label, ok: d.stickers.length > 0 && v >= r.min, progress: pct(v) };
    }
    case 'tag': {
      const n = defs.filter((s) => s.tags.includes(r.tag)).length;
      const ok = inRange(n, r.min, r.max) && (r.max !== 0 || d.stickers.length > 0);
      return { label, ok, progress: r.max === 0 ? undefined : `${n}/${r.min ?? r.max}` };
    }
    case 'sticker': {
      const n = defs.filter((s) => s.id === r.id).length;
      return { label, ok: inRange(n, r.min ?? 1, r.max), progress: `${n}/${r.min ?? 1}` };
    }
    case 'variety': {
      const n = new Set(defs.filter((s) => !r.tag || s.tags.includes(r.tag)).map((s) => s.id)).size;
      return { label, ok: n >= r.min, progress: `${n}/${r.min}` };
    }
    case 'coverage':
      return { label, ok: d.stickers.length > 0 && inRange(coverage, r.min, r.max), progress: pct(coverage) };
    case 'count': {
      const n = d.stickers.length;
      return { label, ok: inRange(n, r.min, r.max), progress: `${n}개` };
    }
    case 'case':
      return { label, ok: caseDef(d.caseId).family === r.family };
    case 'coated':
      return { label, ok: d.coated };
  }
}

/**
 * 별점 계산
 *  - 기본: 주문 조건 전부 충족 3개 / 하나 빼고 충족 2개 / 그 외 1개
 *  - 보너스 +1: 풍성하게 (꾸민 면적 목표 이상 & 겹침 35% 이하)
 *  - 보너스 +1: 꼼꼼한 마감 (80% 이상 압착 & 코팅)
 *  - 조건을 많이 못 지키면 보너스를 받아도 최대 2개
 */
export function judge(d: Design, order: Order | null, tipRate = 0): Judgement {
  const { coverage, overlap } = measure(d);
  const checks = (order?.rules ?? []).map((r) => checkRule(r, d, coverage));
  const passed = checks.filter((c) => c.ok).length;
  const total = checks.length;
  const pressed = d.stickers.filter((s) => s.pressed).length;
  const pressedRatio = d.stickers.length ? pressed / d.stickers.length : 0;

  // 손님이 "빈 공간"을 원하면 풍성함 기준을 낮춰준다
  const wantsEmpty = order?.rules.some((r) => r.type === 'coverage' && r.max !== undefined);
  const covTarget = wantsEmpty ? 0.08 : 0.2;
  const bonuses: Check[] = [
    { label: '풍성한 꾸밈', ok: coverage >= covTarget && overlap <= 0.35, progress: pct(coverage) },
    { label: '꼼꼼한 마감 (압착+코팅)', ok: d.stickers.length > 0 && pressedRatio >= 0.8 && d.coated, progress: `압착 ${pct(pressedRatio)}` },
  ];

  let base = total === 0 ? 3 : passed === total ? 3 : passed >= total - 1 ? 2 : 1;
  if (d.stickers.length === 0) base = 1;
  const bonusN = bonuses.filter((b) => b.ok).length;
  const stars = Math.min(5, base === 1 ? Math.min(2, base + bonusN) : base + bonusN);
  const reward = order?.reward ?? 30;
  const coins = Math.round(reward * (0.35 + stars * 0.17) * (1 + tipRate));
  return { checks, bonuses, coverage, overlap, pressedRatio, stars, coins };
}

/** 지금 가진 시트·케이스로 만들 수 있는 주문 중 하나를 고른다 */
export function pickOrder(ownedSheets: string[], ownedCases: string[], lastId?: string, deliveries = 0): Order {
  const families = new Set(ownedCases.map((c) => caseDef(c).family));
  const ok = ORDERS.filter(
    (o) =>
      o.need.every((n) => ownedSheets.includes(n)) &&
      o.rules.every((r) => r.type !== 'case' || families.has(r.family)) &&
      // 처음 몇 판은 코팅 주문을 피해서 천천히 배우게
      (deliveries >= 2 || !o.rules.some((r) => r.type === 'coated')),
  );
  // 새로 산 시트 주문이 더 자주 나오게 가중치
  const pool = ok.filter((o) => o.id !== lastId);
  const weighted: Order[] = [];
  for (const o of pool.length ? pool : ok) {
    const w = o.need.some((n) => n !== 'basic') ? 2 : 1;
    for (let i = 0; i < w; i++) weighted.push(o);
  }
  return weighted[Math.floor(Math.random() * weighted.length)];
}
