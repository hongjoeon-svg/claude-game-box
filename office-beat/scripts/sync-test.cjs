// 자동 싱크 테스트 (헤드리스 크롬). "들리는 박자 + 40ms" 시각에 정확히 터치를 넣어 확인한다.
//  1) 캘리브레이션이 약 +40ms를 잡는지
//  2) 보정 후 스테이지 6종 + 음원 파일 예제에서 판정 평균 오차가 0 근처인지 (홀드는 끝까지 누르고 뗌)
//  3) ?jank=40 (약 15fps)에서도 판정이 밀리지 않는지
//  STAGES=0,2 처럼 메뉴 번호를 주면 그 스테이지만 (기본: 전부)
//  4) 편집기에서 음악에 맞춰 탭한 노트가 정확한 박에 기록되는지 (홀드 포함)
// 실행: npm run dev 를 띄운 상태에서 npm run sync-test
// (로컬에 playwright가 없으면: npm i -D playwright && npx playwright install chromium)
const { chromium } = require('playwright');

const URL = process.env.URL || 'http://localhost:5173/';
const DEVICE_LAG_MS = 40;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowEpoch = () => performance.timeOrigin + performance.now();

// 화면 좌표 (390×844, safe area 0 기준)
// 메뉴 버튼 위치는 게임이 window.__ob.menu 로 알려 준다. ?unlockall = 전부 열고 컷씬 건너뜀.
// menu: false 면 메뉴에 없는 채보라 __ob.play(id) 로 시작
const STAGES = [
  ['stamp', '결재 도장'], ['elevator', '엘리베이터'], ['toast', '회식 건배'], ['tabclose', '몰래 탭 닫기'],
  ['typing', '키보드 타자'], ['punchout', '퇴근 카드'], ['remix', '팀장 승진 시험'], ['sample-file', '음원 파일 예제', false],
];
const STAGE_NAMES = STAGES.map((s) => s[1]);
const PICKER_NEW = { x: 114, y: 144 }; // 편집기 목록의 "+ 새 채보"
const ROW_A = 688; // 편집기 버튼 줄
const BTN = { play: 145, rec: 245 };

// 터치는 응답(ack)을 기다리지 않고 보낸다: 프레임이 밀리면 ack가 150ms씩 늦어져 테스트가 박자를 못 따라가기 때문.
// (CDP 메시지 순서는 유지된다) 보낸 것들은 pending에 모아 두었다가 확인.
const pending = [];
async function touch(cdp, type, epochMs, x, y) {
  let d = epochMs - nowEpoch();
  if (d > 4) await sleep(d - 3);
  while (nowEpoch() < epochMs) { /* spin */ }
  pending.push(cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }], timestamp: epochMs / 1000 }));
}
/**
 * 곡 시간 t의 소리가 들리는 시각(epoch ms)을 "직전에" 계산한다.
 * 헤드리스 오디오는 가끔 끊겨 오디오 시계가 밀리는데, 미리 한꺼번에 계산하면 그 뒤 탭이 전부 어긋나기 때문.
 * (실제 기기에서도 플레이어는 들리는 소리에 맞춰 치므로 같은 상황)
 */
async function heardAt(page, t) {
  return page.evaluate((t) => performance.timeOrigin + window.__ob.clock.heardPerfMsForSong(t), t);
}
async function waitUntil(epochMs) {
  const d = epochMs - nowEpoch();
  if (d > 0) await sleep(d);
}

async function tapAt(cdp, epochMs, x, y) {
  await touch(cdp, 'touchStart', epochMs, x, y);
  await touch(cdp, 'touchEnd', epochMs + 30, x, y);
}

async function main() {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  lastPage = page;
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  const cdp = await ctx.newCDPSession(page);
  const tap = (x, y) => tapAt(cdp, nowEpoch(), x, y);
  const results = {};

  // ── 1. 캘리브레이션 ──
  await page.goto(URL + '?test');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(800);
  await tap(195, 500); // 탭해서 출근 → 첫 실행이라 보정 화면
  await sleep(600);
  await tap(195, 600); // 시작
  await sleep(300);
  for (let k = 0; k < 20; k++) {
    await waitUntil((await heardAt(page, k * 0.6)) - 300);
    await tapAt(cdp, (await heardAt(page, k * 0.6)) + DEVICE_LAG_MS, 195, 380);
  }
  await sleep(1500);
  await tap(270, 650); // 저장
  await sleep(500);
  const cal = await page.evaluate(() => JSON.parse(localStorage.getItem('officebeat.calibration')));
  results.calibrationMs = cal?.offsetMs;
  console.log(`캘리브레이션: ${cal?.offsetMs}ms (기대값 약 +${DEVICE_LAG_MS}ms)`);

  // ── 2·3. 스테이지 ──
  const only = process.env.STAGES ? process.env.STAGES.split(',').map(Number) : null;
  const runs = STAGE_NAMES.map((name, n) => ({ name, n, jank: 0 }));
  runs.push({ name: '결재 도장', n: 0, jank: 40 }, { name: '키보드 타자', n: 4, jank: 40 }, { name: '팀장 승진 시험', n: 6, jank: 40 });
  // 시작 카드의 "연습하기" → 연습 채보 (결과 화면 대신 연습 끝 패널)
  runs.push({ name: '연습: 퇴근 카드', n: 5, jank: 0, practice: true });
  const onlyJank = process.env.JANK ? Number(process.env.JANK) : null;
  results.stages = [];
  for (const r of runs) {
    if (only && !only.includes(r.n)) continue;
    if (onlyJank !== null && r.jank !== onlyJank) continue;
    await page.goto(URL + '?test&unlockall' + (r.jank ? `&jank=${r.jank}` : ''));
    await sleep(800);
    await tap(195, 500); // 타이틀 → 메뉴
    await page.waitForFunction(() => window.__ob && window.__ob.menu, null, { timeout: 10000 });
    await sleep(100); // __ob.menu 는 메뉴 입력 막기(0.35초)가 풀린 뒤에 생긴다
    const [id, , inMenu] = STAGES[r.n];
    if (inMenu === false) await page.evaluate((id) => window.__ob.play(id), id);
    else {
      const spot = await page.evaluate((id) => window.__ob.menu.stages[id], id);
      await tap(spot.x, spot.y);
    }
    // 시작 카드 → 시작 (또는 연습하기)
    await page.waitForFunction(() => window.__ob && window.__ob.card, null, { timeout: 15000 });
    const card = await page.evaluate(() => window.__ob.card);
    const btn = r.practice ? card.practice : card.start;
    await tap(btn.x, btn.y);
    if (r.practice) await page.waitForFunction(() => window.__ob.stage && window.__ob.stage.chart.id.endsWith(':practice'), null, { timeout: 15000 });
    await page.waitForFunction(() => window.__ob && window.__ob.points && window.__ob.stage.state === 'playing', null, { timeout: 15000 });
    await sleep(200);
    const { points, end } = await page.evaluate(() => {
      // 진단용: 빈 탭 시각 기록
      const j = window.__ob.judge;
      const orig = j.tap.bind(j);
      window.__ob.empties = [];
      j.tap = (t) => {
        const r = orig(t);
        if (r.kind === 'empty') window.__ob.empties.push(t);
        return r;
      };
      return { points: window.__ob.points, end: window.__ob.stage.endTime };
    });
    // 누름 → 손가락 내림, 홀드면 뗌 시각에 올림, 아니면 30ms 뒤 올림
    const acts = [];
    points.forEach((p) => {
      if (p.kind !== 'press') return;
      const rel = points.find((q) => q.kind === 'release' && q.noteIndex === p.noteIndex);
      acts.push({ t: p.time, type: 'touchStart' });
      acts.push(rel ? { t: rel.time, type: 'touchEnd' } : { t: p.time, type: 'touchEnd', extra: 30 });
    });
    acts.sort((a, b) => a.t + (a.extra || 0) / 1000 - (b.t + (b.extra || 0) / 1000));
    // 1.5초 구간씩 묶어서 들리는 시각을 한 번에 계산 (프레임이 느리면 evaluate 한 번이 한 프레임씩 걸려서
    // 탭마다 계산하면 빠른 구간에서 테스트가 박자를 못 따라간다)
    for (let i = 0; i < acts.length; ) {
      const group = [];
      while (i < acts.length && (group.length === 0 || acts[i].t < group[0].t + 1.5)) group.push(acts[i++]);
      await waitUntil((await heardAt(page, group[0].t)) - 300);
      const heard = await page.evaluate((ts) => ts.map((t) => performance.timeOrigin + window.__ob.clock.heardPerfMsForSong(t)), group.map((a) => a.t));
      for (let k = 0; k < group.length; k++) await touch(cdp, group[k].type, heard[k] + DEVICE_LAG_MS + (group[k].extra || 0), 195, 650);
    }
    await waitUntil((await heardAt(page, end)) + 1500);
    await Promise.all(pending.splice(0));
    await page.waitForFunction((pr) => (pr ? window.__ob.practiceDone : window.__ob.result), r.practice, { timeout: 10000 }).catch(() => {});
    const s = await page.evaluate(() => ({ ...window.__ob.judge.stats(), fps: window.__ob.stage.game.loop.actualFps, result: window.__ob.result?.grade ?? (window.__ob.practiceDone ? '연습끝' : null) }));
    console.log(`${r.name} jank=${r.jank}ms fps≈${s.fps.toFixed(0)}  P/G/M=${s.perfect}/${s.good}/${s.miss}  빈탭=${s.empty}  평균오차=${(s.meanDelta * 1000).toFixed(1)}ms  ±${(s.stdDelta * 1000).toFixed(1)}ms  평가=${s.result}`);
    if (s.miss || s.empty) {
      const d = await page.evaluate(() => ({
        missed: window.__ob.judge.results.flatMap((r, i) => (r.grade === 'miss' ? [[i, window.__ob.points[i].kind, +window.__ob.points[i].time.toFixed(3)]] : [])),
        empties: window.__ob.empties.map((t) => +t.toFixed(3)),
      }));
      console.log('   놓친 시점', JSON.stringify(d.missed), ' 빈 탭 시각', JSON.stringify(d.empties));
    }
    results.stages.push(s);
  }

  if (process.env.SKIP_EDITOR) {
    await browser.close();
    console.log(results.stages.every((s) => s.miss === 0 && s.empty === 0) ? '✅ (스테이지만) 통과' : '❌ (스테이지만) 실패');
    process.exit(0);
  }

  // ── 4. 편집기 녹음 ──
  await page.goto(URL + '?test&unlockall');
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('draft')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await sleep(800);
  await tap(195, 500);
  await page.waitForFunction(() => window.__ob && window.__ob.menu, null, { timeout: 10000 });
  await sleep(100);
  const edBtn = await page.evaluate(() => window.__ob.menu.editor);
  await tap(edBtn.x, edBtn.y);
  await sleep(800);
  await tap(PICKER_NEW.x, PICKER_NEW.y); // 새 채보 (120 BPM, 그리드 1/4)
  await page.waitForFunction(() => window.__ob?.editor?.model);
  await sleep(500);
  await tap(BTN.rec, ROW_A);
  await page.waitForFunction(() => window.__ob.editor.mode === 'recording');
  await sleep(100);
  // 박: 0,1,2,2.5,3 탭 / 4에서 2박 홀드 / 7, 7.25(16분) 탭
  const plan = [[0], [1], [2], [2.5], [3], [4, 2], [7], [7.25]];
  const spb = await page.evaluate(() => 60 / window.__ob.editor.model.chart.bpm);
  for (const [b, len] of plan) {
    await waitUntil((await heardAt(page, b * spb)) - 300);
    const down = (await heardAt(page, b * spb)) + DEVICE_LAG_MS;
    await touch(cdp, 'touchStart', down, 195, 400);
    const up = len ? (await heardAt(page, (b + len) * spb)) + DEVICE_LAG_MS : down + 60;
    await touch(cdp, 'touchEnd', up, 195, 400);
  }
  await sleep(300);
  await tap(BTN.play, ROW_A); // 정지
  await sleep(700);
  const ed = await page.evaluate(() => ({
    notes: window.__ob.editor.model.notes,
    draft: !!localStorage.getItem('officebeat.draft.stage-1'),
  }));
  const expected = [
    { beat: 0, type: 'tap' }, { beat: 1, type: 'tap' }, { beat: 2, type: 'tap' }, { beat: 2.5, type: 'tap' }, { beat: 3, type: 'tap' },
    { beat: 4, type: 'hold', len: 2 }, { beat: 7, type: 'tap' }, { beat: 7.25, type: 'tap' },
  ];
  const editorOk = JSON.stringify(ed.notes) === JSON.stringify(expected) && ed.draft;
  console.log(`편집기 녹음: ${JSON.stringify(ed.notes)}  임시저장=${ed.draft}  → ${editorOk ? '일치' : '불일치'}`);
  await browser.close();

  const stagesOk = results.stages.every((s) => s.miss === 0 && s.empty === 0 && Math.abs(s.meanDelta) < 0.01 && s.perfect >= s.total - 1 && (s.result === 'S' || s.result === '연습끝'));
  const ok = Math.abs(results.calibrationMs - DEVICE_LAG_MS) <= 8 && stagesOk && editorOk;
  console.log(ok ? '✅ 싱크 테스트 통과' : '❌ 싱크 테스트 실패');
  process.exit(ok ? 0 : 1);
}

let lastPage = null;
main().catch(async (e) => {
  console.error(e);
  if (lastPage && process.env.SHOT) await lastPage.screenshot({ path: process.env.SHOT }).catch(() => {});
  process.exit(1);
});
