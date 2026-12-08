// 캔버스 위에 띄우는 HTML 패널 (텍스트 입력·JSON 복사가 필요한 편집기 화면용).

const STYLE_ID = 'ob-panel-style';
const CSS = `
.ob-panel-bg{position:fixed;inset:0;background:rgba(5,8,14,.72);display:flex;align-items:center;justify-content:center;z-index:50;
  padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));touch-action:auto}
.ob-panel{background:#232b3d;color:#f3f5fa;border-radius:16px;width:min(380px,100%);max-height:100%;overflow:auto;padding:18px 16px;
  font:15px/1.45 "Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5);-webkit-user-select:text;user-select:text}
.ob-panel h2{margin:0 0 12px;font-size:19px}
.ob-panel label{display:block;margin:10px 0 4px;color:#a9b3c9;font-size:13px}
.ob-panel input,.ob-panel select,.ob-panel textarea{width:100%;box-sizing:border-box;background:#141a27;color:#f3f5fa;border:1px solid #3a4560;
  border-radius:10px;padding:9px 10px;font:inherit;font-size:16px}
.ob-panel textarea{font:12px/1.4 ui-monospace,Menlo,monospace;min-height:260px;white-space:pre}
.ob-panel .row{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
.ob-panel button{flex:1;min-width:90px;border:0;border-radius:10px;padding:11px 8px;font:inherit;font-weight:700;background:#3a4560;color:#fff}
.ob-panel button.primary{background:#e8473c}
.ob-panel .note{color:#8d97ad;font-size:12px;margin-top:6px}
.ob-panel .err{color:#ff8a80;font-size:13px;margin-top:8px;white-space:pre-wrap}
.ob-panel .ok{color:#9effa8;font-size:13px;margin-top:8px}
`;

export interface Panel {
  root: HTMLDivElement;
  close(): void;
}

let open: Panel | null = null;

export function isPanelOpen(): boolean {
  return open !== null;
}

export function openPanel(title: string, build: (body: HTMLDivElement, close: () => void) => void, onClose?: () => void): Panel {
  open?.close();
  if (!document.getElementById(STYLE_ID)) {
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const bg = document.createElement('div');
  bg.className = 'ob-panel-bg';
  const panel = document.createElement('div');
  panel.className = 'ob-panel';
  const h = document.createElement('h2');
  h.textContent = title;
  panel.appendChild(h);
  const body = document.createElement('div');
  panel.appendChild(body);
  bg.appendChild(panel);
  // 패널 안 터치가 게임으로 새지 않게
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown']) bg.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(bg);
  const p: Panel = {
    root: body,
    close: () => {
      if (open !== p) return;
      bg.remove();
      open = null;
      onClose?.();
    },
  };
  open = p;
  build(body, p.close);
  return p;
}

/** 작은 DOM 생성 도우미 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { className?: string } = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  for (const c of children) e.append(c);
  return e;
}

export function field(parent: HTMLElement, label: string, input: HTMLElement, note?: string): void {
  parent.append(el('label', { textContent: label }), input);
  if (note) parent.append(el('div', { className: 'note', textContent: note }));
}

export function downloadText(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function copyText(text: string, fallbackArea?: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (fallbackArea) {
      fallbackArea.focus();
      fallbackArea.select();
      return document.execCommand?.('copy') ?? false;
    }
    return false;
  }
}
