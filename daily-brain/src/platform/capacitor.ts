// Capacitor 연결 지점.
//
// 지금은 @capacitor/* 패키지를 설치하지 않은 순수 웹 상태로도 돌아가야 하므로,
// 네이티브 앱 안에서 실행될 때만 window.Capacitor.Plugins 에서 플러그인을 꺼내 쓴다.
// (Capacitor 네이티브 브리지는 설치된 네이티브 플러그인을 window.Capacitor.Plugins 에 등록한다.)
// 플러그인 npm 패키지를 설치한 뒤 import 방식으로 바꾸고 싶다면 README 의 "Capacitor 연결" 참고.

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, unknown>;
}

function cap(): CapacitorGlobal | undefined {
  return (globalThis as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
}

export function isNative(): boolean {
  return !!cap()?.isNativePlatform?.();
}

/** 네이티브에서 실행 중이고 해당 플러그인이 설치돼 있으면 플러그인 객체, 아니면 null */
export function nativePlugin<T>(name: string): T | null {
  const c = cap();
  if (!c?.isNativePlatform?.()) return null;
  return (c.Plugins?.[name] as T | undefined) ?? null;
}
