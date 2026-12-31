// 아주 작은 DOM 도우미들

export function esc(s: string | number): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 템플릿 문자열 → 요소 하나 */
export function frag(html: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}

export function $(root: ParentNode, sel: string): HTMLElement {
  const e = root.querySelector(sel);
  if (!e) throw new Error(`요소 없음: ${sel}`);
  return e as HTMLElement;
}

let toastTimer: number | undefined;
export function toast(msg: string, ms = 2200): void {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t!.classList.remove('show'), ms);
}

/** 아래에서 올라오는 시트. 닫힐 때 resolve */
export function openSheet(inner: string, bind?: (root: HTMLElement, close: (v?: unknown) => void) => void): Promise<unknown> {
  return new Promise((resolve) => {
    const wrap = frag(`<div class="sheet-wrap" role="dialog" aria-modal="true">
      <div class="sheet-backdrop"></div>
      <div class="sheet">${inner}</div>
    </div>`);
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('open'));
    let closed = false;
    const close = (v?: unknown) => {
      if (closed) return;
      closed = true;
      wrap.classList.remove('open');
      setTimeout(() => wrap.remove(), 250);
      resolve(v);
    };
    $(wrap, '.sheet-backdrop').addEventListener('click', () => close(undefined));
    wrap.querySelectorAll<HTMLElement>('[data-close]').forEach((b) => b.addEventListener('click', () => close(undefined)));
    bind?.($(wrap, '.sheet'), close);
  });
}

export async function confirmSheet(title: string, body: string, ok: string, danger = false): Promise<boolean> {
  const r = await openSheet(
    `<h3 class="sheet-title">${esc(title)}</h3>
     <p class="sheet-body">${body}</p>
     <div class="sheet-actions">
       <button class="btn ghost" data-close>취소</button>
       <button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>
     </div>`,
    (root, close) => $(root, '[data-ok]').addEventListener('click', () => close(true)),
  );
  return r === true;
}
