// 매일 아침 로컬 푸시 알림 연결 지점 — Capacitor Local Notifications
// 웹에서는 아무것도 하지 않는다 (설정 값만 저장).

import { nativePlugin } from './capacitor';

export const DAILY_REMINDER_ID = 1001;
export const REMINDER_TITLE = '오늘의 뇌풀기 도착 ☕';
export const REMINDER_BODY = '3분이면 끝나요. 출근길에 머리 한 번 풀고 가요!';

interface LocalNotificationsPlugin {
  requestPermissions(): Promise<{ display: 'granted' | 'denied' | 'prompt' | string }>;
  schedule(o: {
    notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule?: { on?: { hour?: number; minute?: number }; allowWhileIdle?: boolean };
    }>;
  }): Promise<unknown>;
  cancel(o: { notifications: Array<{ id: number }> }): Promise<void>;
}

function plugin(): LocalNotificationsPlugin | null {
  return nativePlugin<LocalNotificationsPlugin>('LocalNotifications');
}

export function notificationsSupported(): boolean {
  return plugin() !== null;
}

export async function requestNotificationPermission(): Promise<boolean> {
  const p = plugin();
  if (!p) return false;
  const r = await p.requestPermissions();
  return r.display === 'granted';
}

/** 'HH:MM' 에 매일 반복 알림 예약 (기존 예약은 덮어씀) */
export async function scheduleDailyReminder(time: string): Promise<boolean> {
  const p = plugin();
  if (!p) {
    console.info(`[알림] 웹에서는 예약하지 않음 — 앱에서는 매일 ${time} 에 "${REMINDER_TITLE}"`);
    return false;
  }
  const [hour, minute] = time.split(':').map(Number);
  if (!(await requestNotificationPermission())) return false;
  await p.cancel({ notifications: [{ id: DAILY_REMINDER_ID }] }).catch(() => {});
  // schedule.on: 기기 시간대 기준 "매일 hour:minute" 반복
  await p.schedule({
    notifications: [
      {
        id: DAILY_REMINDER_ID,
        title: REMINDER_TITLE,
        body: REMINDER_BODY,
        schedule: { on: { hour, minute }, allowWhileIdle: true },
      },
    ],
  });
  return true;
}

export async function cancelDailyReminder(): Promise<void> {
  const p = plugin();
  if (!p) return;
  await p.cancel({ notifications: [{ id: DAILY_REMINDER_ID }] }).catch(() => {});
}
