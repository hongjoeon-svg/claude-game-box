// 직접 그린 SVG (외부 에셋 없음). 색은 대부분 CSS 변수/currentColor 를 따라간다.

const icon = (body: string, extra = '') =>
  `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;

export const ICONS = {
  chart: icon('<path d="M4 20h16"/><rect x="5.5" y="11" width="3" height="6" rx="1"/><rect x="10.5" y="6" width="3" height="11" rx="1"/><rect x="15.5" y="9" width="3" height="8" rx="1"/>'),
  archive: icon('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h3"/>'),
  settings: icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  back: icon('<path d="M15 5l-7 7 7 7"/>'),
  share: icon('<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12"/>'),
  image: icon('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20 16l-4.5-4.5L7 20"/>'),
  copy: icon('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>'),
  lock: icon('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  unlock: icon('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.7-1.4"/>'),
  bulb: icon('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z"/>'),
  clock: icon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  home: icon('<path d="M4 11l8-6.5 8 6.5"/><path d="M6 10v9.5h12V10"/><path d="M10 19.5v-5h4v5"/>'),
  play: icon('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'),
  check: icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  x: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  bell: icon('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
  flame: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.6 2.5c.4 2.8 2.1 4.3 3.6 5.9 1.4 1.5 2.3 3.2 2.3 5.4A6.5 6.5 0 0 1 12 20.5a6.5 6.5 0 0 1-6.5-6.6c0-2.2 1-3.9 2.4-5.2.2 1.6.9 2.7 2 3.2-.3-3.8.9-6.9 2.7-9.4z" fill="#FF7A3D"/><path d="M12.2 11.2c1.9 1.6 3.1 3 3.1 4.8a3.3 3.3 0 0 1-6.6 0c0-1.4.8-2.5 1.8-3.3.1.9.5 1.5 1.1 1.7-.1-1.2.1-2.2.6-3.2z" fill="#FFD25A"/></svg>`,
};

/** 마스코트 '뇌풀이' — 넥타이 맨 뇌 */
export function mascotSVG(mood: 'happy' | 'wow' | 'sad' | 'sleepy' = 'happy', cls = 'mascot'): string {
  const lobes: Array<[number, number, number]> = [
    [36, 46, 21], [58, 33, 23], [83, 40, 21], [92, 60, 17], [30, 64, 16], [50, 66, 20], [74, 66, 20],
  ];
  const outline = lobes.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + 3.2}"/>`).join('');
  const fill = lobes.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
  const eyes =
    mood === 'sleepy'
      ? '<path d="M43 55q5 4 10 0M69 55q5 4 10 0" stroke="#3A2B36" stroke-width="3" fill="none" stroke-linecap="round"/>'
      : mood === 'wow'
        ? '<circle cx="48" cy="54" r="5" fill="#3A2B36"/><circle cx="74" cy="54" r="5" fill="#3A2B36"/><circle cx="49.6" cy="52.4" r="1.7" fill="#fff"/><circle cx="75.6" cy="52.4" r="1.7" fill="#fff"/>'
        : mood === 'sad'
          ? '<path d="M42 53l9-3.5M80 53l-9-3.5" stroke="#3A2B36" stroke-width="3" stroke-linecap="round"/><circle cx="48" cy="58" r="3.6" fill="#3A2B36"/><circle cx="74" cy="58" r="3.6" fill="#3A2B36"/>'
          : '<ellipse cx="48" cy="55" rx="3.8" ry="4.6" fill="#3A2B36"/><ellipse cx="74" cy="55" rx="3.8" ry="4.6" fill="#3A2B36"/><circle cx="49.3" cy="53.4" r="1.4" fill="#fff"/><circle cx="75.3" cy="53.4" r="1.4" fill="#fff"/>';
  const mouth =
    mood === 'sad'
      ? '<path d="M55 70q6-5 12 0" stroke="#3A2B36" stroke-width="3" fill="none" stroke-linecap="round"/>'
      : mood === 'wow'
        ? '<ellipse cx="61" cy="69" rx="4.5" ry="5.5" fill="#3A2B36"/>'
        : '<path d="M55 66q6 6 12 0" stroke="#3A2B36" stroke-width="3" fill="none" stroke-linecap="round"/>';
  return `<svg class="${cls}" viewBox="0 0 122 118" aria-hidden="true">
  <g fill="#C45C7E">${outline}</g>
  <g fill="#FFA9C2">${fill}</g>
  <g fill="none" stroke="#E07C9C" stroke-width="2.6" stroke-linecap="round">
    <path d="M30 40q6-8 14-4"/><path d="M58 18q-3 8 3 13"/><path d="M78 30q8 0 10 8"/><path d="M96 56q-6 2-6 9"/><path d="M28 70q6 1 9-4"/>
  </g>
  <ellipse cx="38" cy="64" rx="6" ry="3.6" fill="#FF7F9F" opacity=".55"/>
  <ellipse cx="84" cy="64" rx="6" ry="3.6" fill="#FF7F9F" opacity=".55"/>
  ${eyes}${mouth}
  <path d="M55 83h12l-2.5 6h-7z" fill="#2E4A8A"/>
  <path d="M57.5 89h7l4 19-7.5 7-7.5-7z" fill="#3B5FB0"/>
  <path d="M56.2 96l10.5-4M55 104l12.8-5" stroke="#FFD25A" stroke-width="2.4"/>
</svg>`;
}

/** 타이머용 커피잔 — 남은 시간만큼 커피가 차 있음 (.coffee-liquid 의 높이를 JS 로 조정) */
export function coffeeTimerSVG(): string {
  return `<svg class="coffee-timer" viewBox="0 0 64 64" aria-hidden="true">
  <defs><clipPath id="cupClip"><path d="M12 20h34l-3.5 32a5 5 0 0 1-5 4.5H20.5a5 5 0 0 1-5-4.5z"/></clipPath></defs>
  <g class="steam" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity=".45">
    <path d="M22 14q-3-4 0-8"/><path d="M30 14q-3-4 0-8"/><path d="M38 14q-3-4 0-8"/>
  </g>
  <path d="M45 26h4.5a6.5 6.5 0 0 1 0 13H44" fill="none" stroke="var(--cup)" stroke-width="4"/>
  <path d="M12 20h34l-3.5 32a5 5 0 0 1-5 4.5H20.5a5 5 0 0 1-5-4.5z" fill="var(--cup-in)"/>
  <rect class="coffee-liquid" x="10" y="22" width="38" height="36" fill="var(--coffee)" clip-path="url(#cupClip)"/>
  <path d="M12 20h34l-3.5 32a5 5 0 0 1-5 4.5H20.5a5 5 0 0 1-5-4.5z" fill="none" stroke="var(--cup)" stroke-width="3" stroke-linejoin="round"/>
</svg>`;
}

/** 작은 커피잔 장식 */
export function coffeeSVG(cls = 'deco-coffee'): string {
  return `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">
  <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".5"><path d="M17 11q-2.5-3 0-6"/><path d="M24 11q-2.5-3 0-6"/></g>
  <path d="M33 20h3a5 5 0 0 1 0 10h-3.6" fill="none" stroke="#B07A55" stroke-width="3"/>
  <path d="M9 15h25l-2.6 22a4 4 0 0 1-4 3.5H15.6a4 4 0 0 1-4-3.5z" fill="#FFF3E2" stroke="#B07A55" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M10.4 21h22.2l-.4 3.4H10.8z" fill="#8B5A3C"/>
</svg>`;
}

/** 클립 장식 */
export function clipSVG(): string {
  return `<svg class="deco-clip" viewBox="0 0 20 44" aria-hidden="true"><path d="M6 30V9a4 4 0 0 1 8 0v24a6 6 0 0 1-12 0V12" fill="none" stroke="#9AA4B5" stroke-width="2.6" stroke-linecap="round"/></svg>`;
}
