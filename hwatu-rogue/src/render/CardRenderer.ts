// 카드 그림 담당.
// - art-manifest.json 에 이미지가 등록된 카드는 그 이미지를 씀
// - 없는 카드는 코드로 그린 임시 카드(월 숫자 + 색 + 아이콘)를 텍스처로 만들어 씀
// 게임 코드는 항상 cardTextureKey(id) 만 쓰면 되므로, 나중에 이미지로 바꿔도 다른 코드는 그대로.
import Phaser from 'phaser';
import manifest from '../data/art-manifest.json';
import { CARD_DEFS, getMonthDef } from '../core/cards';
import type { CardDef } from '../core/types';
import { FONT } from '../layout';

/** 텍스처 원본 크기. 화면에서는 축소해서 그림 (선명도 확보) */
export const CARD_TEX_W = 180;
export const CARD_TEX_H = 279;
export const CARD_RATIO = CARD_TEX_H / CARD_TEX_W;

export const cardTextureKey = (id: string) => `card:${id}`;
export const CARD_BACK_KEY = 'card:back';

const artFiles = manifest.cards as Record<string, string>;

/** Boot 씬 preload 에서 호출: 등록된 카드 이미지 로드 */
export function preloadCardArt(scene: Phaser.Scene) {
  for (const [id, file] of Object.entries(artFiles)) {
    scene.load.image(cardTextureKey(id), manifest.basePath + file);
  }
  if (manifest.back) scene.load.image(CARD_BACK_KEY, manifest.basePath + manifest.back);
}

/** Boot 씬 create 에서 호출: 이미지가 없는 카드의 임시 텍스처 생성 */
export function generateCardTextures(scene: Phaser.Scene) {
  for (const def of CARD_DEFS) {
    const key = cardTextureKey(def.id);
    if (!scene.textures.exists(key)) drawCard(scene, def, key);
  }
  if (!scene.textures.exists(CARD_BACK_KEY)) drawBack(scene);
}

const TTI_STYLE: Record<string, { color: number; text: string }> = {
  hongdan: { color: 0xd32f2f, text: '홍단' },
  cheongdan: { color: 0x1565c0, text: '청단' },
  chodan: { color: 0xc0392b, text: '초단' },
};

function hex(color: string): number {
  return Phaser.Display.Color.HexStringToColor(color).color;
}

function drawCard(scene: Phaser.Scene, def: CardDef, key: string) {
  const w = CARD_TEX_W;
  const h = CARD_TEX_H;
  const month = getMonthDef(def.month);
  const mColor = hex(month.color);
  const rt = scene.make.renderTexture({ width: w, height: h }, false);
  const g = scene.make.graphics({}, false);
  const tmp: Phaser.GameObjects.GameObject[] = [g];
  const text = (x: number, y: number, s: string, size: number, color = '#222', bold = true) => {
    const t = scene.make.text(
      { x, y, text: s, style: { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' } },
      false,
    );
    t.setOrigin(0.5);
    tmp.push(t);
    return t;
  };

  // 바탕 + 테두리
  g.fillStyle(0xf7f1e3).fillRoundedRect(0, 0, w, h, 16);
  g.lineStyle(8, mColor).strokeRoundedRect(4, 4, w - 8, h - 8, 13);
  // 윗부분 월 색 띠
  g.fillStyle(mColor).fillRoundedRect(4, 4, w - 8, 52, { tl: 13, tr: 13, bl: 0, br: 0 });

  // 종류별 장식
  if (def.kind === 'gwang') {
    g.fillStyle(def.tags.includes('bigwang') ? 0x7f8c8d : 0xd32f2f).fillCircle(w - 34, 88, 24);
  } else if (def.kind === 'tti') {
    const st = TTI_STYLE[def.tags.find((t) => t in TTI_STYLE) ?? ''] ?? { color: 0x9e9e9e, text: '띠' };
    g.fillStyle(st.color).fillRect(16, 182, w - 32, 34);
  } else if (def.kind === 'yeol') {
    g.fillStyle(def.tags.includes('godori') ? 0xf39c12 : 0x8d6e63).fillRoundedRect(w - 62, 70, 48, 34, 8);
  } else if (def.pi === 2) {
    g.fillStyle(0x6d4c41).fillRoundedRect(w - 70, 70, 56, 34, 8);
  }

  rt.draw(g);
  rt.draw(text(w / 2, 31, `${def.month}월`, 34, '#ffffff'));

  // 가운데 그림
  const icon = def.icon || month.icon;
  rt.draw(text(w / 2, 138, icon, def.kind === 'pi' ? 52 : 70, '#000', false));

  if (def.kind === 'gwang') {
    rt.draw(text(w - 34, 88, '光', 28, '#ffffff'));
  } else if (def.kind === 'tti') {
    const st = TTI_STYLE[def.tags.find((t) => t in TTI_STYLE) ?? ''] ?? { text: '띠' };
    rt.draw(text(w / 2, 199, st.text, 24, '#ffffff'));
  } else if (def.kind === 'yeol') {
    rt.draw(text(w - 38, 87, def.tags.includes('godori') ? '새' : '끗', 22, '#ffffff'));
  } else if (def.pi === 2) {
    rt.draw(text(w - 42, 87, '쌍피', 20, '#ffffff'));
  }

  // 아래 이름
  const kindLabel = { gwang: '광', yeol: '열끗', tti: '띠', pi: def.pi === 2 ? '쌍피' : '피' }[def.kind];
  rt.draw(text(w / 2, def.kind === 'tti' ? 238 : 232, kindLabel, 26, '#333'));
  rt.draw(text(w / 2, def.kind === 'tti' ? 261 : 258, month.name, 18, '#777', false));

  rt.saveTexture(key);
  tmp.forEach((o) => o.destroy());
}

function drawBack(scene: Phaser.Scene) {
  const w = CARD_TEX_W;
  const h = CARD_TEX_H;
  const g = scene.make.graphics({}, false);
  g.fillStyle(0xb71c1c).fillRoundedRect(0, 0, w, h, 16);
  g.lineStyle(6, 0x7f0000).strokeRoundedRect(10, 10, w - 20, h - 20, 10);
  g.fillStyle(0x7f0000).fillCircle(w / 2, h / 2, 34);
  const rt = scene.make.renderTexture({ width: w, height: h }, false);
  rt.draw(g);
  rt.saveTexture(CARD_BACK_KEY);
  g.destroy();
}
