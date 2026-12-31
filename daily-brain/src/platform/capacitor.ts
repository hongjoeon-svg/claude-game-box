// Capacitor 연결 지점.
//
// 웹(게임박스 사이트)에서는 모든 네이티브 기능이 꺼지고 웹 대체 동작을 쓴다.
// iOS 앱 안에서는 registerPlugin 으로 네이티브 플러그인에 연결한다.
// (Capacitor 3 이후로 window.Capacitor.Plugins 는 자동으로 채워지지 않으므로 registerPlugin 이 필요하다.)

import { Capacitor, registerPlugin } from '@capacitor/core';

const plugins = new Map<string, unknown>();

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

export function platform(): 'ios' | 'android' | 'web' {
  const p = Capacitor.getPlatform();
  return p === 'ios' || p === 'android' ? p : 'web';
}

/** 네이티브에서 실행 중이고 해당 플러그인이 설치돼 있으면 플러그인 객체, 아니면 null */
export function nativePlugin<T>(name: string): T | null {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable(name)) return null;
  if (!plugins.has(name)) plugins.set(name, registerPlugin<T>(name));
  return plugins.get(name) as T;
}
