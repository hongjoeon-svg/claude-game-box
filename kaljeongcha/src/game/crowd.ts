// 승강장 대기 승객 배치 + 정차 결과에 따른 반응
import type { Grade } from '../core/judge';
import { mulberry32 } from '../core/rng';
import { REACTIONS } from '../data/text';
import type { Bubble, Person, Reaction } from '../render/scene';
import { screenDoorCenters } from '../render/scene';

const BODY = ['#3d5a80', '#ee6c4d', '#293241', '#8d99ae', '#e0a458', '#6a4c93', '#2a9d8f', '#d62828', '#f4f1de', '#264653'];
const HAIR = ['#1b1b1b', '#3b2a20', '#5a3d2b', '#2b2b35', '#7a5230', '#c9a27e'];

/** crowd = 출근길 만원이면 사람이 훨씬 많음 */
export function generatePeople(seed: number, crowd: boolean): Person[] {
  const r = mulberry32(seed);
  const out: Person[] = [];
  for (const dc of screenDoorCenters()) {
    // 앞쪽 몇 칸만 (화면에 보이는 곳) 사람을 많이
    const nearFront = dc > -40;
    const n = crowd ? 2 + Math.floor(r() * 3) : nearFront ? Math.floor(r() * 3) : Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      // 문 양옆에 줄 서기 (문 정면은 비움)
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      out.push({
        x: dc + side * (1.05 + r() * 0.35) + (r() - 0.5) * 0.2,
        depth: row * 0.7 + r() * 0.3,
        height: 1.55 + r() * 0.3,
        body: BODY[Math.floor(r() * BODY.length)],
        hair: HAIR[Math.floor(r() * HAIR.length)],
        bag: r() < 0.35,
        phase: r() * Math.PI * 2,
        reaction: 'none',
      });
    }
  }
  return out;
}

/** 결과에 맞춰 반응 지정 + 화면 근처 사람 몇 명에게 말풍선 */
export function react(people: Person[], grade: Grade, seed: number, viewLeft: number, viewRight: number): Bubble[] {
  const r = mulberry32(seed);
  for (const p of people) {
    const x = r();
    let re: Reaction = 'none';
    if (grade === 'kal') re = x < 0.55 ? 'clap' : x < 0.8 ? 'cheer' : 'none';
    else if (grade === 'good') re = x < 0.3 ? 'clap' : 'none';
    else if (grade === 'meh') re = x < 0.35 ? 'sigh' : 'none';
    else re = x < 0.6 ? 'sigh' : x < 0.75 ? 'shock' : 'none';
    p.reaction = re;
  }
  const visible = people.filter((p) => p.x > viewLeft + 0.5 && p.x < viewRight - 0.5);
  const lines = REACTIONS[grade];
  const count = grade === 'kal' ? 3 : grade === 'fail' ? 2 : 1;
  const out: Bubble[] = [];
  const used = new Set<number>();
  for (let i = 0; i < count && visible.length; i++) {
    const p = visible[Math.floor(r() * visible.length)];
    if (used.has(Math.round(p.x * 2))) continue;
    used.add(Math.round(p.x * 2));
    out.push({
      x: p.x,
      h: 1.15 + p.height + 0.55 + i * 0.25,
      text: lines[Math.floor(r() * lines.length)],
      t: -i * 0.18,
      life: 1.6 + i * 0.18,
    });
  }
  return out;
}
