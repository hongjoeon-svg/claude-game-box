#!/usr/bin/env node
// 문제 은행 검증: node scripts/verify-questions.js
//
// 1) 형식 — id 중복, 카테고리, 선택지 수, 정답 포함 여부, 해설 길이, 중복 문제
// 2) 계산 — check 식을 실제로 실행해 정답과 비교하고, 오답 선택지가 정답과 같은 값이 아닌지 확인
// 3) 초성 — 정답 단어의 초성이 문제 초성과 같고, 오답 선택지는 초성이 달라 답이 하나뿐인지 확인
// 4) 수량 — 카테고리별 60문제 이상, 전체 300문제 이상 (60일 안에 같은 문제가 다시 나오지 않으려면 필요)
//
// 하나라도 실패하면 종료 코드 1.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, '..', 'src', 'data', 'questions.json');
const bank = JSON.parse(readFileSync(file, 'utf8'));

const CATS = {
  spelling: { name: '맞춤법', choices: 2, prefix: 'sp' },
  general: { name: '상식', choices: 4, prefix: 'gk' },
  calc: { name: '눈치 계산', choices: 4, prefix: 'ca' },
  chosung: { name: '초성 퍼즐', choices: 4, prefix: 'ch' },
  bonus: { name: '보너스 난문', choices: 4, prefix: 'bn' },
};
const MIN_PER_CAT = 60;
const MIN_TOTAL = 300;
const MAX_EXPLAIN = 120;

const errors = [];
const err = (q, msg) => errors.push(`[${q?.id ?? '?'}] ${msg}`);

// ---------- 계산 검증용 도우미 (check 식 안에서 사용) ----------
/** 분 → '오전 8시 35분' / '오후 3시' */
function clock(totalMin) {
  const m = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const ampm = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ampm} ${h12}시${mm ? ` ${mm}분` : ''}`;
}
/** 분 → '1시간 35분' / '45분' / '3시간' */
function dur(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (!h) return `${m}분`;
  return `${h}시간${m ? ` ${m}분` : ''}`;
}
const WEEK = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
/** 요일 인덱스(0=일) → '수요일' */
function weekday(i) {
  return WEEK[((i % 7) + 7) % 7];
}
/** 순열 생성 (논리 퍼즐 브루트포스용) */
function permutations(arr) {
  if (arr.length <= 1) return [arr.slice()];
  const out = [];
  arr.forEach((x, i) => {
    for (const p of permutations([...arr.slice(0, i), ...arr.slice(i + 1)])) out.push([x, ...p]);
  });
  return out;
}

function runCheck(expr) {
  // eslint-disable-next-line no-new-func
  return new Function('clock', 'dur', 'weekday', 'permutations', `"use strict"; return (${expr});`)(clock, dur, weekday, permutations);
}

/** '21,000원' → 21000, '10.5일' → 10.5, '1/8' → 0.125 */
function parseNum(s) {
  const t = String(s).replace(/,/g, '');
  const frac = /(-?\d+)\s*\/\s*(\d+)/.exec(t);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const m = /-?\d+(\.\d+)?/.exec(t);
  return m ? Number(m[0]) : NaN;
}

// ---------- 초성 ----------
const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
function chosungOf(word) {
  let out = '';
  for (const ch of word.replace(/\s/g, '')) {
    const c = ch.charCodeAt(0);
    if (c >= 0xac00 && c <= 0xd7a3) out += CHO[Math.floor((c - 0xac00) / 588)];
    else out += ch;
  }
  return out;
}

// ---------- 검사 ----------
const ids = new Set();
const texts = new Map();
const counts = Object.fromEntries(Object.keys(CATS).map((c) => [c, 0]));
let calcChecked = 0;
let chosungChecked = 0;

for (const q of bank) {
  const cat = CATS[q.cat];
  if (!cat) {
    err(q, `알 수 없는 카테고리 ${q.cat}`);
    continue;
  }
  counts[q.cat]++;
  if (!/^[a-z]{2}-\d{3}$/.test(q.id) || !q.id.startsWith(cat.prefix + '-')) err(q, `id 형식 오류 (${cat.prefix}-000)`);
  if (ids.has(q.id)) err(q, 'id 중복');
  ids.add(q.id);

  if (!q.q || typeof q.q !== 'string') err(q, '문제 본문 없음');
  const norm = `${q.cat}|${q.chosung ?? ''}|${q.q}`.replace(/\s+/g, '');
  if (texts.has(norm)) err(q, `문제 중복 (${texts.get(norm)})`);
  texts.set(norm, q.id);

  if (!Array.isArray(q.choices) || q.choices.length !== cat.choices) err(q, `선택지는 ${cat.choices}개여야 함`);
  if (new Set(q.choices).size !== q.choices.length) err(q, '선택지 중복');
  if (!q.choices.includes(q.answer)) err(q, `정답 "${q.answer}" 이 선택지에 없음`);
  if (!q.explain || q.explain.length < 8) err(q, '해설이 비었거나 너무 짧음');
  if (q.explain && q.explain.length > MAX_EXPLAIN) err(q, `해설이 너무 김 (${q.explain.length}자 > ${MAX_EXPLAIN})`);
  for (const c of q.choices) if (c.length > 24) err(q, `선택지가 너무 김: ${c}`);

  if (q.cat === 'spelling' && !q.q.includes('___')) err(q, '맞춤법 문제는 빈칸(___)이 있어야 함');
  if (q.cat === 'calc' && !q.check) err(q, '계산 문제에는 check 검증식이 필요함');

  if (q.check) {
    let v;
    try {
      v = runCheck(q.check);
    } catch (e) {
      err(q, `check 실행 오류: ${e.message}`);
      continue;
    }
    if (typeof v === 'string') {
      if (v !== q.answer) err(q, `계산 불일치: check="${v}" / 정답="${q.answer}"`);
      for (const c of q.choices) if (c !== q.answer && c === v) err(q, `오답 선택지가 계산 결과와 같음: ${c}`);
    } else if (typeof v === 'number') {
      const a = parseNum(q.answer);
      if (!(Math.abs(a - v) < 1e-6)) err(q, `계산 불일치: check=${v} / 정답=${q.answer} (${a})`);
      for (const c of q.choices) {
        if (c === q.answer) continue;
        if (Math.abs(parseNum(c) - v) < 1e-6) err(q, `오답 선택지 값이 정답과 같음: ${c}`);
      }
    } else err(q, `check 결과 형식 오류: ${typeof v}`);
    calcChecked++;
  }

  if (q.cat === 'chosung') {
    if (!q.chosung) err(q, 'chosung 필드 없음');
    else {
      if (chosungOf(q.answer) !== q.chosung) err(q, `정답 "${q.answer}"(${chosungOf(q.answer)}) 초성이 ${q.chosung} 과 다름`);
      for (const c of q.choices) {
        if (c !== q.answer && chosungOf(c) === q.chosung) err(q, `오답 "${c}" 도 초성이 ${q.chosung} — 답이 두 개`);
      }
      if (q.q.includes(q.answer)) err(q, '뜻풀이에 정답 단어가 그대로 들어 있음');
      chosungChecked++;
    }
  }
}

let total = 0;
for (const [c, n] of Object.entries(counts)) {
  total += n;
  if (n < MIN_PER_CAT) errors.push(`[${c}] 문제 수 ${n} < ${MIN_PER_CAT}`);
}
if (total < MIN_TOTAL) errors.push(`전체 문제 수 ${total} < ${MIN_TOTAL}`);

console.log('하루 한 판 직장인 뇌풀기 — 문제 은행 검증');
console.log('─'.repeat(40));
for (const [c, n] of Object.entries(counts)) console.log(`${CATS[c].name.padEnd(8, ' ')} ${String(n).padStart(4)}문제`);
console.log('─'.repeat(40));
console.log(`합계 ${total}문제 · 계산식 검증 ${calcChecked}개 · 초성 검증 ${chosungChecked}개`);

if (errors.length) {
  console.log(`\n❌ 오류 ${errors.length}건`);
  for (const e of errors) console.log('  ' + e);
  process.exit(1);
}
console.log('\n✅ 모든 검사 통과');
