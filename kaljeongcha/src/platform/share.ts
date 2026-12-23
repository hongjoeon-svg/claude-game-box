// =====================================================================
//  공유
//  - iOS 앱(Capacitor): PNG 를 캐시 폴더에 저장 → 네이티브 공유 시트 (@capacitor/share)
//  - 웹: Web Share API (이미지 + 문구) → 안 되면 이미지 다운로드 + 문구 복사
// =====================================================================
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from './native';

export type ShareOutcome = 'shared' | 'cancelled' | 'downloaded';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function shareNative(blob: Blob, text: string, filename: string): Promise<ShareOutcome> {
  const { uri } = await Filesystem.writeFile({ path: filename, data: await blobToBase64(blob), directory: Directory.Cache });
  try {
    await Share.share({ text, files: [uri], dialogTitle: '칼정차 기록 공유' });
    return 'shared';
  } catch {
    return 'cancelled'; // 사용자가 공유 시트를 닫음
  }
}

export async function shareImage(blob: Blob, text: string, filename: string): Promise<ShareOutcome> {
  if (isNative()) return shareNative(blob, text, filename);
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
      // 그 밖의 오류 → 아래 대체 방법으로
    }
  }
  // 대체: 이미지 저장 + 문구 복사
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  await copyText(text);
  return 'downloaded';
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 구형 사파리 대체
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
