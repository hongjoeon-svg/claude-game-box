// 설정 창: 효과음 / 음악 / 진동 켜기·끄기. 누를 때마다 창을 다시 열어서 상태 표시를 갱신.
import Phaser from 'phaser';
import { session } from '../game/session';
import { showModal, type ModalButton } from './Modal';

export function showSettings(scene: Phaser.Scene, extra: ModalButton[] = []) {
  const st = session.profile.settings;
  const toggle = (key: keyof typeof st, icon: string, label: string): ModalButton => ({
    label: `${icon} ${label} ${st[key] ? 'ON' : 'OFF'}`,
    color: st[key] ? 0x2e7d32 : 0x455a64,
    onClick: () => {
      void session.updateSettings({ [key]: !st[key] });
      scene.time.delayedCall(10, () => showSettings(scene, extra));
    },
  });
  showModal(scene, {
    icon: '⚙️',
    title: '설정',
    body: '설정은 자동 저장돼요.',
    buttons: [toggle('sfx', '🔊', '효과음'), toggle('music', '🎵', '음악'), toggle('haptics', '📳', '진동'), ...extra, { label: '닫기' }],
  });
}
