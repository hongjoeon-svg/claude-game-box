// =====================================================================
//  공유: Web Share API (이미지 + 문구) → 안 되면 이미지 다운로드 + 문구 복사
//
//  ★ Capacitor 교체 지점 (README "7단계")
//    iOS 앱 웹뷰에서는 파일 공유가 안 될 수 있어서 네이티브 공유 시트를 권장:
//      import { Filesystem, Directory } from '@capacitor/filesystem';
//      import { Share } from '@capacitor/share';
//      const { uri } = await Filesystem.writeFile({ path: name, data: base64, directory: Directory.Cache });
//      await Share.share({ text, files: [uri] });
// =====================================================================

export type ShareOutcome = 'shared' | 'cancelled' | 'downloaded';

export async function shareImage(blob: Blob, text: string, filename: string): Promise<ShareOutcome> {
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
