// 화면 표시용 문구
import { GRADE_LABEL, formatStorage, type Catalog, type Category, type Part, type Target } from '../core';

export const SHORT_LABEL: Record<Category, string> = {
  cpu: 'CPU', mobo: '보드', ram: 'RAM', gpu: '그래픽', ssd: 'SSD', psu: '파워', case: '케이스', cooler: '쿨러',
};

/** 카드에 들어갈 한 줄 핵심 스펙 */
export function keySpec(p: Part): string {
  switch (p.category) {
    case 'cpu': return `${p.socket} · ${p.tdp}W${p.igpu ? ' · 내장' : ''}`;
    case 'mobo': return `${p.socket} · ${p.formFactor} · ${p.ramType}`;
    case 'ram': return `${p.ramType} · ${p.sticks}개`;
    case 'gpu': return `${p.power}W · ${p.lengthMm}mm`;
    case 'ssd': return `${p.iface} · ${formatStorage(p.capacityGB)}`;
    case 'psu': return `${p.wattage}W`;
    case 'case': return `${p.forms.includes('ATX') ? 'ATX' : p.forms.includes('mATX') ? 'mATX' : 'ITX'}까지 · ${p.maxGpuMm}mm`;
    case 'cooler': return p.type === 'aio' ? `수랭 ${p.radiatorMm} · ${p.capacityW}W` : `공랭 ${p.heightMm}mm · ${p.capacityW}W`;
  }
}

/** 상세 팝업용 스펙 목록 */
export function specLines(p: Part): string[] {
  const color = { black: '블랙', white: '화이트', silver: '실버' }[p.color] + (p.rgb ? ' · RGB' : '');
  const L: string[] = [];
  switch (p.category) {
    case 'cpu':
      L.push(`소켓 ${p.socket}`, `발열(TDP) ${p.tdp}W`, `싱글 ${p.single} · 멀티 ${p.multi}`,
        p.igpu ? `내장그래픽 있음 (성능 ${p.igpu})` : '내장그래픽 없음 → 그래픽카드 필요',
        p.stockCooler ? '기본 쿨러 포함' : '기본 쿨러 없음 → 쿨러 필요');
      break;
    case 'mobo':
      L.push(`소켓 ${p.socket}`, `크기 ${p.formFactor}`, `램 ${p.ramType} · 슬롯 ${p.ramSlots}개`, `M.2 슬롯 ${p.m2Slots}개`);
      break;
    case 'ram':
      L.push(`${p.ramType} ${p.capacityGB}GB`, `${p.sticks}개 구성`);
      break;
    case 'gpu':
      L.push(`성능 ${p.score}`, `VRAM ${p.vramGB}GB`, `소비 전력 ${p.power}W`, `길이 ${p.lengthMm}mm`);
      break;
    case 'ssd':
      L.push(`${p.iface} ${formatStorage(p.capacityGB)}`, `속도 ${p.speed}`, p.iface === 'NVMe' ? 'M.2 슬롯 사용' : 'SATA 케이블 연결');
      break;
    case 'psu':
      L.push(`정격 ${p.wattage}W`, `등급 ${{ standard: '일반', bronze: '브론즈', gold: '골드', platinum: '플래티넘' }[p.grade]}`);
      break;
    case 'case':
      L.push(`보드 ${p.forms.join(' / ')}`, `그래픽카드 ${p.maxGpuMm}mm까지`, `공랭 쿨러 ${p.maxCoolerMm}mm까지`,
        p.radiatorMm ? `수랭 ${p.radiatorMm}mm까지` : '수랭 불가', `통풍 ${'●'.repeat(p.airflow)}${'○'.repeat(5 - p.airflow)}`);
      break;
    case 'cooler':
      L.push(p.type === 'aio' ? `수랭 ${p.radiatorMm}mm` : `공랭 · 높이 ${p.heightMm}mm`, `감당 발열 ${p.capacityW}W`,
        `지원 소켓 ${p.sockets.join(', ')}`, `소음 ${'🔊'.repeat(p.noise)}`);
      break;
  }
  L.push(`색상 ${color}`);
  return L;
}

export function targetLabel(cat: Catalog, t: Target): string {
  if (t.kind === 'game') return `${cat.gamesById.get(t.gameId)?.short ?? t.gameId} ${GRADE_LABEL[t.minGrade]}`;
  if (t.kind === 'workload') return { gaming: '게임 종합', editing: '영상편집', office: '사무', ai: 'AI', streaming: '방송' }[t.workload] + ` ${t.min}`;
  return { ramGB: 'RAM', vramGB: 'VRAM', storageGB: '저장' }[t.spec] + ` ${t.spec === 'storageGB' ? formatStorage(t.min) : t.min + 'GB'}+`;
}

export const PREF_LABEL: Record<string, string> = { white: '🤍 화이트', rgb: '🌈 RGB', small: '📦 소형', quiet: '🤫 저소음' };

export const BOOT_FAIL_TITLE: Record<string, string> = {
  wont_fit: '안 들어가요!',
  no_power: '딸깍… 반응이 없다',
  no_post: '삐— 삐삐삐',
  thermal_shutdown: '과열로 꺼졌다',
  no_boot_device: 'No bootable device',
};
