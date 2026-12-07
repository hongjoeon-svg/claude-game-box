// 화면 기준: 가로 390 (아이폰 14/15 기준). 세로는 기기 비율에 맞춰 늘어남.
// 레티나 화면에서 글자가 흐리지 않도록 캔버스는 DPR 배 크기로 만들고 카메라를 DPR 배 확대함.
import type Phaser from 'phaser';
import { readSafeAreaCss, type Insets } from './platform/safeArea';

export const DPR = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
export const W = 390;

function computeHeight(): number {
  const ratio = window.innerHeight / window.innerWidth;
  if (ratio < 1.3) return 844; // PC·가로 화면: 기준 비율로 보여주고 양옆은 여백
  return Math.round(Math.min(Math.max(W * ratio, 700), 960));
}

export const H = computeHeight();

/** 게임 좌표 기준 safe area 여백 */
export function safeInsets(): Insets {
  const css = readSafeAreaCss();
  const ratio = window.innerHeight / window.innerWidth;
  // 세로 화면에서는 캔버스가 화면 폭을 꽉 채우므로 CSS px → 게임 단위 변환
  const k = ratio >= 1.3 ? W / window.innerWidth : 0;
  return {
    top: Math.max(css.top * k, 8),
    bottom: Math.max(css.bottom * k, 8),
    left: css.left * k,
    right: css.right * k,
  };
}

/** 씬 시작 시 호출: 카메라를 논리 좌표(390 x H)에 맞춤 */
export function setupCamera(scene: Phaser.Scene) {
  const cam = scene.cameras.main;
  cam.setZoom(DPR);
  cam.centerOn(W / 2, H / 2);
}

export const FONT = '-apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';

/** 레티나 대응 글자 스타일 */
export function textStyle(
  size: number,
  color = '#ffffff',
  extra: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: FONT, fontSize: `${size}px`, color, resolution: DPR, ...extra };
}
