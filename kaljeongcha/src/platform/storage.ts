// =====================================================================
//  저장소 래퍼
//  - 웹 브라우저: localStorage
//  - iOS 앱(Capacitor): @capacitor/preferences (iOS UserDefaults)
//    iOS 는 저장 공간이 부족하면 웹뷰 localStorage 를 지울 수 있어서 앱에서는 Preferences 를 씀.
//  API 를 처음부터 async 로 만들어 두어 어느 쪽이든 호출하는 쪽은 그대로입니다.
// =====================================================================
import { Preferences } from '@capacitor/preferences';
import { isNative } from './native';

const PREFIX = 'kaljeongcha.';

export async function storageGet(key: string): Promise<string | null> {
  if (isNative()) return (await Preferences.get({ key: PREFIX + key })).value;
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null; // 사파리 개인정보 보호 모드 등
  }
}

export async function storageSet(key: string, value: string): Promise<boolean> {
  if (isNative()) {
    await Preferences.set({ key: PREFIX + key, value });
    return true;
  }
  try {
    localStorage.setItem(PREFIX + key, value);
    return true;
  } catch {
    return false;
  }
}

export async function storageRemove(key: string): Promise<void> {
  if (isNative()) return Preferences.remove({ key: PREFIX + key });
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* 무시 */
  }
}
