// 자동 싱크 테스트: 헤드리스 크롬에서 "들리는 박자 + 40ms" 시각에 정확히 터치를 넣어
//  1) 캘리브레이션이 약 +40ms를 잡는지
//  2) 보정 후 스테이지 판정 평균 오차가 0 근처인지
//  3) ?jank=40 (약 20fps로 떨어뜨림)에서도 판정이 밀리지 않는지 확인한다.
// 실행: npm run dev 를 띄운 상태에서 npm run sync-test
// (로컬에 playwright가 없으면: npm i -D playwright && npx playwright install chromium)
const { chromium } = require('playwright');

const URL = process.env.URL || 'http://localhost:5173/';
const DEVICE_LAG_MS = 40;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowEpoch = () => performance.timeOrigin + performance.now();

async function tapAt(cdp, epochMs, x, y) {
  let d = epochMs - nowEpoch();
  if (d > 4) await sleep(d - 3);
  while (nowEpoch() < epochMs) { /* spin */ }
  const timestamp = epochMs / 1000;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }], timestamp });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: timestamp + 0.03 });
}

async function tapSequence(cdp, targets, x, y) {
  for (const t of targets) await tapAt(cdp, t + DEVICE_LAG_MS, x, y);
}

async function main() {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  const cdp = await ctx.newCDPSession(page);
  const tap = (x, y) => tapAt(cdp, nowEpoch(), x, y);

  // ── 1. 캘리브레이션 ──
  await page.goto(URL + '?test');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(800);
  await tap(195, 500); // 탭해서 출근 → 첫 실행이라 보정 화면
  await sleep(600);
  await tap(195, 600); // 시작
  await sleep(300);
  const calTargets = await page.evaluate(() => {
    const { clock } = window.__ob;
    return Array.from({ length: 20 }, (_, k) => performance.timeOrigin + clock.heardPerfMsForSong(k * 0.6));
  });
  await tapSequence(cdp, calTargets, 195, 380);
  await sleep(1500);
  await tap(270, 650); // 저장
  await sleep(500);
  const cal = await page.evaluate(() => JSON.parse(localStorage.getItem('officebeat.calibration')));
  console.log(`캘리브레이션 결과: ${cal?.offsetMs}ms (기대값 약 +${DEVICE_LAG_MS}ms)`);

  const results = { calibrationMs: cal?.offsetMs };
  for (const jank of [0, 40]) {
    await page.goto(URL + '?test' + (jank ? `&jank=${jank}` : ''));
    await sleep(800);
    await tap(195, 500); // 타이틀 → 메뉴
    await sleep(800);
    await tap(195, 300); // 결재 도장
    await page.waitForFunction(() => window.__ob && window.__ob.times);
    await sleep(300);
    const targets = await page.evaluate(() => {
      const { clock, times } = window.__ob;
      return times.map((t) => performance.timeOrigin + clock.heardPerfMsForSong(t));
    });
    await tapSequence(cdp, targets, 195, 650);
    await sleep(5000);
    const s = await page.evaluate(() => {
      const st = window.__ob.judge.stats();
      return { ...st, fps: window.__ob.stage.game.loop.actualFps };
    });
    const line = `jank=${jank}ms  fps≈${s.fps.toFixed(0)}  P/G/M=${s.perfect}/${s.good}/${s.miss}  빈탭=${s.empty}  평균오차=${(s.meanDelta * 1000).toFixed(1)}ms  흔들림=±${(s.stdDelta * 1000).toFixed(1)}ms`;
    console.log(line);
    results[`jank${jank}`] = s;
  }
  await browser.close();

  const ok =
    Math.abs(results.calibrationMs - DEVICE_LAG_MS) <= 8 &&
    [results.jank0, results.jank40].every((s) => s.miss === 0 && Math.abs(s.meanDelta) < 0.01 && s.perfect >= s.total - 1);
  console.log(ok ? '✅ 싱크 테스트 통과' : '❌ 싱크 테스트 실패');
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
