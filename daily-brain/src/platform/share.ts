// 공유 연결 지점: Capacitor Share → Web Share API → 클립보드 복사 순서로 시도

import { nativePlugin } from './capacitor';

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

interface SharePlugin {
  share(o: { title?: string; text?: string; url?: string; files?: string[] }): Promise<unknown>;
}

function isAbort(e: unknown): boolean {
  return e instanceof Error && (e.name === 'AbortError' || /cancel/i.test(e.message));
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 구형 WebView 대비
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export async function shareText(text: string): Promise<ShareOutcome> {
  const native = nativePlugin<SharePlugin>('Share');
  try {
    if (native) {
      await native.share({ text });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ text });
      return 'shared';
    }
  } catch (e) {
    if (isAbort(e)) return 'cancelled';
    // 공유 실패 → 복사로 넘어감
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

/** PNG 이미지 공유. 파일 공유가 안 되면 다운로드로 대체 */
export async function shareImage(blob: Blob, filename: string, text?: string): Promise<ShareOutcome | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text });
      return 'shared';
    }
  } catch (e) {
    if (isAbort(e)) return 'cancelled';
  }
  // TODO(Capacitor): 네이티브에서는 @capacitor/filesystem 으로 캐시에 저장 후 Share.share({ files: [uri] })
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
