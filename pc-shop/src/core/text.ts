// 한국어 문장 유틸 (조사, 금액 표기)

/** 마지막 글자에 받침이 있는지 */
export function hasBatchim(word: string): boolean {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  // 숫자/영문: 읽었을 때 받침 여부 (대략)
  return /[0136789lmnLMN]$/.test(ch);
}

/** josa('협곡', '이랑', '랑') → '협곡이랑' */
export function josa(word: string, withBatchim: string, without: string): string {
  return word + (hasBatchim(word) ? withBatchim : without);
}

/** 1050000 → '105만 원', 1234000 → '123만 4천 원', 8000 → '8천 원' */
export function formatWon(n: number): string {
  const v = Math.round(n);
  const man = Math.floor(v / 10000);
  const rest = v % 10000;
  const restText = rest === 0 ? '' : rest % 1000 === 0 ? `${rest / 1000}천` : rest.toLocaleString('ko-KR');
  if (man === 0) return `${restText || 0} 원`;
  return restText ? `${man.toLocaleString('ko-KR')}만 ${restText} 원` : `${man.toLocaleString('ko-KR')}만 원`;
}

export function formatStorage(gb: number): string {
  return gb >= 1000 ? `${gb / 1000}TB` : `${gb}GB`;
}

/** 템플릿 치환: fill('{a}와 {b}', {a:1,b:2}) */
export function fill(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}
