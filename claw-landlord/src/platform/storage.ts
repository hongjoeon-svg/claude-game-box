// =====================================================================
//  저장소 — 지금은 localStorage.
//  iOS 는 저장 공간이 부족하면 웹뷰 localStorage 를 지울 수 있어서,
//  5단계(Capacitor)에서 @capacitor/preferences 로 이 두 함수만 바꿀 예정입니다.
// =====================================================================

export function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // 사파리 개인정보 보호 모드 등에서 막힐 수 있음
  }
}

export function writeStore(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeStore(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* 무시 */
  }
}
