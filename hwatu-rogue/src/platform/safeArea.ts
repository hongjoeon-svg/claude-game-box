// 아이폰 노치·홈바 영역(safe area)을 게임 좌표 단위로 읽어 옴.
// CSS env(safe-area-inset-*) 값을 숨은 요소에 적용해서 실제 픽셀값을 얻는 방식.
export interface Insets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export function readSafeAreaCss(): Insets {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;' +
    'padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);' +
    'padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right);';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const insets = {
    top: parseFloat(cs.paddingTop) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
    right: parseFloat(cs.paddingRight) || 0,
  };
  probe.remove();
  return insets;
}
