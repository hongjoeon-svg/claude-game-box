// 에셋 레이어.
// 게임 코드는 텍스처 "키"만 사용합니다 (부품: part.icon, 손님: archetype.icon).
// 나중에 진짜 이미지가 생기면 ASSET_URLS 에 경로만 넣으면 플레이스홀더 대신 그 이미지를 씁니다.
//   예) part_gpu: 'assets/parts/gpu.png', cust_student: 'assets/customers/student.png'

import Phaser from 'phaser';
import { SHOP, type Color } from '../core';
import { FONT } from './config';

/** 키 → 이미지 경로. 비어 있으면 도형 플레이스홀더를 자동 생성 */
export const ASSET_URLS: Record<string, string> = {};

/** 텍스처 해상도 배율 (선명도용) */
const S = 3;
export const ICON_SIZE = 48;
export const CUST_W = 100;
export const CUST_H = 130;

export const PART_ICON_KEYS = ['part_cpu', 'part_mobo', 'part_ram', 'part_gpu', 'part_ssd', 'part_psu', 'part_case', 'part_cooler'] as const;

/** 부품 색상 → 아이콘 틴트 */
export const PART_TINT: Record<Color, number> = { black: 0x5d636d, white: 0xffffff, silver: 0xcdd3dc };

export function preloadAssets(scene: Phaser.Scene) {
  for (const [key, url] of Object.entries(ASSET_URLS)) scene.load.image(key, url);
}

export function generatePlaceholders(scene: Phaser.Scene) {
  for (const key of PART_ICON_KEYS) if (!scene.textures.exists(key)) drawPartIcon(scene, key);
  for (const key of Object.keys(CUSTOMER_LOOKS)) if (!scene.textures.exists(key)) drawCustomer(scene, key);
  if (!scene.textures.exists('ui_lock')) drawLock(scene);
  if (!scene.textures.exists('fx_spark')) drawSpark(scene);
  if (!scene.textures.exists('fx_confetti')) {
    const g = scene.make.graphics({}, false);
    g.fillStyle(0xffffff, 1).fillRect(0, 0, 10, 6);
    g.generateTexture('fx_confetti', 10, 6);
    g.destroy();
  }
  for (const d of SHOP.decor) if (!scene.textures.exists(`decor_${d.id}`)) drawEmoji(scene, `decor_${d.id}`, d.icon);
}

/** 이모지를 텍스처로 굽기 (꾸미기 아이템 플레이스홀더) — 키: decor_<id> */
function drawEmoji(scene: Phaser.Scene, key: string, emoji: string) {
  const size = 64 * S;
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.font = `${Math.floor(size * 0.8)}px ${FONT}, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, size / 2, size / 2 + size * 0.04);
  tex.refresh();
}

/** 꾸미기 아이템 이미지 (아래 중앙 기준) */
export function decorImage(scene: Phaser.Scene, x: number, y: number, id: string, size = 44) {
  return scene.add.image(x, y, `decor_${id}`).setOrigin(0.5, 1).setDisplaySize(size, size);
}

// ── 부품 아이콘 (흰색 계열로 그려서 틴트로 색을 입힘) ─────────────

function drawPartIcon(scene: Phaser.Scene, key: string) {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const body = 0xffffff, detail = 0xc9c9c9, line = 0x8d8d8d;
  const lw = 2 * S;
  const R = (x: number, y: number, w: number, h: number, r = 3, fill = body) => {
    g.fillStyle(fill, 1); g.fillRoundedRect(x * S, y * S, w * S, h * S, r * S);
    g.lineStyle(lw, line, 1); g.strokeRoundedRect(x * S, y * S, w * S, h * S, r * S);
  };
  const C = (x: number, y: number, r: number, fill = detail) => {
    g.fillStyle(fill, 1); g.fillCircle(x * S, y * S, r * S);
    g.lineStyle(lw, line, 1); g.strokeCircle(x * S, y * S, r * S);
  };
  const F = (x: number, y: number, w: number, h: number, fill = detail) => {
    g.fillStyle(fill, 1); g.fillRect(x * S, y * S, w * S, h * S);
  };

  switch (key) {
    case 'part_cpu':
      for (let i = 0; i < 5; i++) {
        F(13 + i * 5, 4, 2, 5, line); F(13 + i * 5, 39, 2, 5, line);
        F(4, 13 + i * 5, 5, 2, line); F(39, 13 + i * 5, 5, 2, line);
      }
      R(8, 8, 32, 32, 4);
      R(15, 15, 18, 18, 2, detail);
      break;
    case 'part_mobo':
      R(5, 5, 38, 38, 3);
      R(10, 10, 12, 12, 2, detail);       // 소켓
      F(27, 9, 3, 18); F(32, 9, 3, 18);   // 램 슬롯
      F(10, 28, 28, 3); F(10, 35, 22, 3); // PCIe
      C(38, 38, 2.5);
      break;
    case 'part_ram':
      R(3, 15, 42, 16, 2);
      for (let i = 0; i < 4; i++) F(7 + i * 9.5, 18, 7, 8);
      F(22, 29, 4, 3, line);
      for (let i = 0; i < 10; i++) F(5 + i * 4, 31, 2, 3, line);
      break;
    case 'part_gpu':
      R(2, 13, 44, 22, 4);
      C(14, 24, 7.5); C(34, 24, 7.5);
      C(14, 24, 2, body); C(34, 24, 2, body);
      F(6, 35, 26, 3, line);
      break;
    case 'part_ssd':
      R(6, 17, 36, 14, 2);
      R(10, 20, 14, 8, 1, detail);
      F(28, 21, 3, 6); F(33, 21, 3, 6);
      break;
    case 'part_psu':
      R(6, 9, 36, 30, 3);
      C(24, 24, 10);
      g.lineStyle(1.5 * S, line, 1);
      for (let i = -2; i <= 2; i++) g.lineBetween((24 + i * 4) * S, 15 * S, (24 + i * 4) * S, 33 * S);
      break;
    case 'part_case':
      R(12, 3, 24, 42, 3);
      R(15, 7, 18, 28, 2, detail);
      C(24, 15, 4, body); C(24, 27, 4, body);
      C(30, 40, 1.5, line);
      break;
    case 'part_cooler':
      R(6, 6, 36, 36, 6);
      C(24, 24, 15, detail);
      g.fillStyle(body, 1);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.fillEllipse((24 + Math.cos(a) * 8) * S, (24 + Math.sin(a) * 8) * S, 10 * S, 6 * S);
      }
      C(24, 24, 4, body);
      break;
  }
  g.generateTexture(key, ICON_SIZE * S, ICON_SIZE * S);
  g.destroy();
}

// ── 손님 캐릭터 ───────────────────────────────────────────────

type Accessory = 'cap' | 'tie' | 'curly' | 'bun' | 'sweat' | 'glasses' | 'hood' | 'none' | 'headset' | 'sunglasses' | 'messy';

export const CUSTOMER_LOOKS: Record<string, { shirt: number; hair: number; acc: Accessory[] }> = {
  cust_student: { shirt: 0x5b8def, hair: 0x3b2a20, acc: ['cap'] },
  cust_manager: { shirt: 0x4a4f5a, hair: 0x222222, acc: ['tie'] },
  cust_parent: { shirt: 0xb57fd0, hair: 0x6b4a3a, acc: ['curly'] },
  cust_white: { shirt: 0xf7f7f7, hair: 0x8b5a3c, acc: ['bun'] },
  cust_cheap: { shirt: 0x8fae6b, hair: 0x333333, acc: ['sweat'] },
  cust_editor: { shirt: 0xef8f5b, hair: 0x2a2a2a, acc: ['glasses'] },
  cust_studio: { shirt: 0x7fc8c0, hair: 0x4d3a2e, acc: ['hood'] },
  cust_upgrade: { shirt: 0x6d8fb0, hair: 0x2d2d2d, acc: ['none'] },
  cust_expert: { shirt: 0x2f2f35, hair: 0x111111, acc: ['glasses'] },
  cust_streamer: { shirt: 0xff6fae, hair: 0x6a3cff, acc: ['headset'] },
  cust_ai: { shirt: 0x9aa5b1, hair: 0x1f1f1f, acc: ['messy', 'glasses'] },
  cust_rich: { shirt: 0x1c1c28, hair: 0x2b2b2b, acc: ['sunglasses', 'tie'] },
  cust_repair: { shirt: 0xd9a066, hair: 0x3a2a1e, acc: ['sweat'] },
  cust_pcbang: { shirt: 0x3d6b4f, hair: 0x1a1a1a, acc: ['cap', 'glasses'] },
};

function drawCustomer(scene: Phaser.Scene, key: string) {
  const look = CUSTOMER_LOOKS[key];
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const s = S;
  const skin = 0xffdcbf, line = 0x4a3b30;
  const cx = 50, headY = 46, headR = 30;
  const has = (a: Accessory) => look.acc.includes(a);

  // 몸
  g.fillStyle(look.shirt, 1);
  g.fillRoundedRect(18 * s, 80 * s, 64 * s, 60 * s, { tl: 26 * s, tr: 26 * s, bl: 0, br: 0 });
  g.lineStyle(2 * s, 0x000000, 0.12);
  g.strokeRoundedRect(18 * s, 80 * s, 64 * s, 60 * s, { tl: 26 * s, tr: 26 * s, bl: 0, br: 0 });
  if (has('tie')) {
    g.fillStyle(0xc0392b, 1);
    g.fillTriangle(46 * s, 82 * s, 54 * s, 82 * s, 50 * s, 88 * s);
    g.fillTriangle(46 * s, 88 * s, 54 * s, 88 * s, 50 * s, 112 * s);
  }
  if (has('hood')) {
    g.fillStyle(Phaser.Display.Color.ValueToColor(look.shirt).darken(15).color, 1);
    g.fillEllipse(cx * s, 82 * s, 70 * s, 22 * s);
  }
  if (key === 'cust_rich') {
    g.lineStyle(3 * s, 0xf2b705, 1);
    g.beginPath(); g.arc(cx * s, 80 * s, 16 * s, 0.2, Math.PI - 0.2); g.strokePath();
  }
  // 머리
  g.fillStyle(skin, 1);
  g.fillCircle(cx * s, headY * s, headR * s);
  // 머리카락
  g.fillStyle(look.hair, 1);
  if (has('curly')) {
    for (let i = 0; i < 7; i++) g.fillCircle((24 + i * 8.6) * s, (24 + Math.sin(i) * 3) * s, 9 * s);
  } else if (has('messy')) {
    g.slice(cx * s, headY * s, headR * s, Math.PI, 0, false); g.fillPath();
    for (let i = 0; i < 5; i++) g.fillTriangle((26 + i * 12) * s, 22 * s, (32 + i * 12) * s, 22 * s, (29 + i * 12) * s, 8 * s);
  } else {
    g.slice(cx * s, headY * s, headR * s, Math.PI * 1.02, Math.PI * 1.98, false); g.fillPath();
    g.fillRect(20 * s, 38 * s, 6 * s, 14 * s);
    g.fillRect(74 * s, 38 * s, 6 * s, 14 * s);
  }
  if (has('bun')) g.fillCircle(cx * s, 12 * s, 11 * s);
  if (has('cap')) {
    g.fillStyle(0xe4573d, 1);
    g.slice(cx * s, 40 * s, 31 * s, Math.PI, 0, false); g.fillPath();
    g.fillRoundedRect(cx * s, 34 * s, 40 * s, 8 * s, 4 * s);
  }
  // 얼굴
  g.fillStyle(line, 1);
  g.fillCircle(39 * s, 50 * s, 3.4 * s);
  g.fillCircle(61 * s, 50 * s, 3.4 * s);
  g.fillStyle(0xff9e9e, 0.5);
  g.fillEllipse(32 * s, 60 * s, 9 * s, 5 * s);
  g.fillEllipse(68 * s, 60 * s, 9 * s, 5 * s);
  g.lineStyle(2.4 * s, line, 1);
  g.beginPath(); g.arc(cx * s, 58 * s, 6 * s, 0.25, Math.PI - 0.25); g.strokePath();
  if (has('glasses')) {
    g.lineStyle(2.4 * s, 0x2b2b2b, 1);
    g.strokeCircle(39 * s, 50 * s, 8 * s); g.strokeCircle(61 * s, 50 * s, 8 * s);
    g.lineBetween(47 * s, 50 * s, 53 * s, 50 * s);
  }
  if (has('sunglasses')) {
    g.fillStyle(0x151515, 1);
    g.fillRoundedRect(28 * s, 44 * s, 19 * s, 11 * s, 4 * s);
    g.fillRoundedRect(53 * s, 44 * s, 19 * s, 11 * s, 4 * s);
    g.fillRect(46 * s, 47 * s, 8 * s, 2.5 * s);
  }
  if (has('headset')) {
    g.lineStyle(4 * s, 0x2b2b2b, 1);
    g.beginPath(); g.arc(cx * s, headY * s, 33 * s, Math.PI * 1.05, Math.PI * 1.95); g.strokePath();
    g.fillStyle(0x2b2b2b, 1);
    g.fillRoundedRect(14 * s, 40 * s, 9 * s, 18 * s, 4 * s);
    g.fillRoundedRect(77 * s, 40 * s, 9 * s, 18 * s, 4 * s);
  }
  if (has('sweat')) {
    g.fillStyle(0x7cc7ff, 1);
    g.fillCircle(78 * s, 34 * s, 4 * s);
    g.fillTriangle(74.5 * s, 33 * s, 81.5 * s, 33 * s, 78 * s, 25 * s);
  }
  g.generateTexture(key, CUST_W * s, CUST_H * s);
  g.destroy();
}

function drawLock(scene: Phaser.Scene) {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const s = S;
  g.lineStyle(3 * s, 0x6f6a61, 1);
  g.beginPath(); g.arc(12 * s, 11 * s, 6 * s, Math.PI, 0); g.strokePath();
  g.lineBetween(6 * s, 11 * s, 6 * s, 13 * s); g.lineBetween(18 * s, 11 * s, 18 * s, 13 * s);
  g.fillStyle(0x6f6a61, 1); g.fillRoundedRect(3 * s, 12 * s, 18 * s, 12 * s, 3 * s);
  g.generateTexture('ui_lock', 24 * s, 26 * s);
  g.destroy();
}

function drawSpark(scene: Phaser.Scene) {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(8 * S, 8 * S, 8 * S);
  g.generateTexture('fx_spark', 16 * S, 16 * S);
  g.destroy();
}

/** 아이콘 이미지를 논리 크기 size 로 배치하고 부품 색으로 틴트 */
export function partIcon(scene: Phaser.Scene, x: number, y: number, key: string, color: Color, size = 40) {
  const img = scene.add.image(x, y, key).setDisplaySize(size, size);
  img.setTint(PART_TINT[color]);
  return img;
}

export function customerImage(scene: Phaser.Scene, x: number, y: number, key: string, height = 130) {
  const k = scene.textures.exists(key) ? key : 'cust_upgrade';
  const img = scene.add.image(x, y, k).setOrigin(0.5, 1);
  img.setDisplaySize((height * CUST_W) / CUST_H, height);
  return img;
}
