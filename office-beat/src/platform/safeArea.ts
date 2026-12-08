// 노치/홈 인디케이터 영역(CSS env(safe-area-inset-*))을 게임 좌표 단위로 환산.

import { GAME_H } from '../config';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

let probe: HTMLDivElement | null = null;

function cssInsets(): Insets {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);' +
      'padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  return {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
}

/** 캔버스가 화면 어디에 놓였는지까지 고려해, 게임 좌표 기준으로 가려지는 폭 */
export function safeInsets(canvas: HTMLCanvasElement): Insets {
  const css = cssInsets();
  const r = canvas.getBoundingClientRect();
  const scale = r.height / GAME_H || 1;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return {
    top: Math.max(0, css.top - r.top) / scale,
    bottom: Math.max(0, css.bottom - (vh - r.bottom)) / scale,
    left: Math.max(0, css.left - r.left) / scale,
    right: Math.max(0, css.right - (vw - r.right)) / scale,
  };
}
