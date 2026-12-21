// =====================================================================
//  저장소 래퍼 — 지금은 localStorage
//
//  ★ Capacitor 교체 지점: 아래 세 함수 안만 바꾸면 됩니다 (README "7단계" 참고)
//    import { Preferences } from '@capacitor/preferences';
//    get    → (await Preferences.get({ key })).value
//    set    → await Preferences.set({ key, value })
//    remove → await Preferences.remove({ key })
//  iOS 는 저장 공간이 부족하면 웹뷰 localStorage 를 지울 수 있어서 앱에서는 Preferences 권장.
//  API 를 처음부터 async 로 만들어 두어 교체해도 호출하는 쪽은 그대로입니다.
// =====================================================================

const PREFIX = 'kaljeongcha.';

export async function storageGet(key: string): Promise<string | null> {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null; // 사파리 개인정보 보호 모드 등
  }
}

export async function storageSet(key: string, value: string): Promise<boolean> {
  try {
    localStorage.setItem(PREFIX + key, value);
    return true;
  } catch {
    return false;
  }
}

export async function storageRemove(key: string): Promise<void> {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* 무시 */
  }
}
