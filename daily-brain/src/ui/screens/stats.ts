import type { App } from '../../app';
import { ICONS } from '../art';
import { esc, frag } from '../dom';
import { bindNav, topbar } from '../common';
import { computeStats } from '../../core/progress';
import { categoryInfo } from '../../core/types';
import { MAX_SCORE } from '../../core/scoring';

export function renderStats(app: App): void {
  const results = Object.values(app.data.daily);
  const st = computeStats(results);
  const maxDist = Math.max(1, ...st.distribution);
  const today = app.todayResult();
  const todayCC = today ? today.answers.filter((a) => a.correct).length : -1;

  const el = frag(`<section class="screen stats">
    ${topbar(app, '내 통계', { back: true })}
    <div class="tiles">
      <div class="tile"><b>${st.daysPlayed}</b><span>총 플레이일</span></div>
      <div class="tile"><b>${st.avgScore}</b><span>평균 점수 <small>/ ${MAX_SCORE}</small></span></div>
      <div class="tile"><b>${app.streak()}</b><span>현재 연속 ${ICONS.flame}</span></div>
      <div class="tile"><b>${app.bestStreak()}</b><span>최고 연속</span></div>
    </div>

    <section class="panel">
      <h3 class="panel-title">카테고리별 정답률</h3>
      ${
        st.daysPlayed === 0
          ? '<p class="empty-note">아직 기록이 없어요. 오늘의 뇌풀기부터 풀어 보세요!</p>'
          : `<ul class="bars">${st.categories
              .map((c) => {
                const info = categoryInfo(c.cat);
                const pct = Math.round(c.rate * 100);
                return `<li class="bar-row" title="${esc(info.name)} ${c.correct}/${c.total}">
                  <span class="bar-label">${info.emoji} ${esc(info.name)}</span>
                  <span class="bar-track"><span class="bar-fill" style="--w:${pct}%"></span></span>
                  <span class="bar-val"><b>${pct}%</b><small>${c.correct}/${c.total}</small></span>
                </li>`;
              })
              .join('')}</ul>`
      }
    </section>

    <section class="panel">
      <h3 class="panel-title">정답 개수 분포</h3>
      <ul class="dist">
        ${[5, 4, 3, 2, 1, 0]
          .map((n) => {
            const v = st.distribution[n];
            const w = v ? Math.max(8, Math.round((v / maxDist) * 100)) : 0;
            return `<li class="dist-row ${n === todayCC ? 'today' : ''}">
              <span class="dist-label">${n}개</span>
              <span class="dist-track"><span class="dist-fill" style="--w:${w}%"></span></span>
              <span class="dist-val">${v}일</span>
            </li>`;
          })
          .join('')}
      </ul>
      <p class="panel-foot">최고 점수 <b>${st.bestScore}</b>점 · 만점(5/5) <b>${st.perfectDays}</b>번</p>
    </section>
  </section>`);
  app.root.appendChild(el);
  bindNav(app, el);
}
