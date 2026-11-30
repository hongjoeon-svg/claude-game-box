// 네이티브(Capacitor iOS) 연결. 웹 브라우저에서는 아무것도 하지 않는다.
//  - 진동: navigator.vibrate → @capacitor/haptics (Taptic Engine)
//  - 저장: save/storage.ts 의 initStorage() 가 @capacitor/preferences 에 이중 저장
//  - 이미지 공유: game/exportImage.ts 가 @capacitor/filesystem + @capacitor/share 사용
import { Capacitor } from '@capacitor/core';
import { haptics } from './haptics/haptics';

export const isNative = () => Capacitor.isNativePlatform();

export async function initNative() {
  if (!isNative()) return;
  const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
  haptics.setBackend({
    impact(style) {
      const s = style === 'light' ? ImpactStyle.Light : style === 'medium' ? ImpactStyle.Medium : ImpactStyle.Heavy;
      Haptics.impact({ style: s });
    },
    success() {
      Haptics.notification({ type: NotificationType.Success });
    },
    selection() {
      Haptics.selectionChanged();
    },
  });
}
