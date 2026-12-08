// 사용자 설정 (효과음·배경음·진동). 작은 값이라 localStorage에 바로 저장
// (Capacitor 앱에서도 WKWebView의 localStorage가 유지됩니다)

export interface Settings {
  sfx: boolean;
  bgm: boolean;
  haptics: boolean;
}

const KEY = 'yongsan.settings';
const DEFAULTS: Settings = { sfx: true, bgm: true, haptics: true };

let current: Settings = load();
const listeners: (() => void)[] = [];

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = {
  get: (): Settings => current,
  set(patch: Partial<Settings>) {
    current = { ...current, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* 무시 */ }
    for (const l of listeners) l();
  },
  onChange(fn: () => void) { listeners.push(fn); },
};
