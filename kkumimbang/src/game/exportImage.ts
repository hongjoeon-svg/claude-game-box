// 완성작을 이미지(PNG)로 만들어 저장/공유한다.
// 웹: 공유 시트(navigator.share, 파일 지원 시) → 안 되면 다운로드
// iOS 앱: @capacitor/filesystem 으로 캐시 폴더에 PNG 저장 → @capacitor/share 공유 시트
//         (공유 시트의 '이미지 저장'으로 사진 앱에 저장 가능. Info.plist 에 사진 추가 권한 문구 필요)
import { Capacitor } from '@capacitor/core';
import { renderDesign, type Design } from './design';
import { customerDef } from '../ui/customers';
import { FONT, heartPath, rr, softStar } from '../ui/draw';

const IMG_W = 1080, IMG_H = 1350;

/** 공유용 카드 이미지 그리기 */
export function makeDesignCanvas(d: Design): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = IMG_W;
  c.height = IMG_H;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, IMG_H);
  bg.addColorStop(0, '#ffe6f0');
  bg.addColorStop(1, '#fff3e6');
  g.fillStyle = bg;
  g.fillRect(0, 0, IMG_W, IMG_H);
  g.fillStyle = 'rgba(255,255,255,0.7)';
  for (let y = 30; y < IMG_H; y += 70)
    for (let x = (y / 70) % 2 ? 35 : 0; x < IMG_W; x += 70) {
      g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
    }
  // 받침 카드
  g.fillStyle = 'rgba(160,100,140,0.15)';
  rr(g, 190, 130, 700, 1060, 70);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  rr(g, 190, 116, 700, 1060, 70);
  g.fill();
  // 케이스 (배율 2.3)
  renderDesign(g, d, IMG_W / 2, 640, 2.3, 2.3);
  // 별점
  const stars = d.stars ?? 0;
  for (let i = 0; i < 5; i++) {
    softStar(g, IMG_W / 2 + (i - 2) * 76, 1240, 30, i < stars ? '#ffd34d' : '#efdbe4', i < stars ? '#f2a91f' : undefined);
  }
  // 로고
  g.fillStyle = '#ff8fb8';
  heartPath(g, 70, 70, 40);
  g.fill();
  g.font = `900 46px ${FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = '#f06a9c';
  g.fillText('꾸밈방', 104, 72);
  g.font = `800 28px ${FONT}`;
  g.fillStyle = '#9b86a0';
  g.textAlign = 'right';
  const date = d.date ? new Date(d.date) : new Date();
  const who = d.customer ? customerDef(d.customer).name + ' 주문 · ' : '';
  g.fillText(`${who}${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`, IMG_W - 60, 72);
  return c;
}

/** 저장 또는 공유. 결과 메시지를 돌려준다 */
export async function saveOrShare(d: Design): Promise<string> {
  const canvas = makeDesignCanvas(d);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) return '이미지를 만들지 못했어요';
  const name = `kkumimbang-${d.date ?? Date.now()}.png`;
  if (Capacitor.isNativePlatform()) return shareNative(canvas, name);
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: '꾸밈방 완성작' });
      return '공유했어요!';
    } catch {
      // 사용자가 취소하면 다운로드로 넘어가지 않고 끝냄
      return '공유를 취소했어요';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return '이미지를 저장했어요!';
}

/** 네이티브: 캐시에 파일로 쓰고 iOS 공유 시트 열기 */
async function shareNative(canvas: HTMLCanvasElement, name: string): Promise<string> {
  try {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const data = canvas.toDataURL('image/png').split(',')[1];
    const res = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
    await Share.share({ title: '꾸밈방 완성작', files: [res.uri] });
    return '공유 시트를 열었어요!';
  } catch (e) {
    console.warn('[export] 공유 실패/취소', e);
    return '공유를 취소했어요';
  }
}
