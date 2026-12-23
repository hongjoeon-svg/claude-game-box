// 스테이지 화면 목록. 채보 JSON의 "view" 값 → 화면.
// 새 스테이지를 만들려면 StageView를 상속한 파일을 추가하고 여기에 등록한다.

import type { ViewDef } from '../StageView';
import { elevatorDef } from './elevator';
import { punchoutDef } from './punchout';
import { remixDef } from './remix';
import { stampDef } from './stamp';
import { tabcloseDef } from './tabclose';
import { toastDef } from './toast';
import { typingDef } from './typing';

export const VIEWS: Record<string, ViewDef> = {
  stamp: stampDef,
  elevator: elevatorDef,
  toast: toastDef,
  tabclose: tabcloseDef,
  typing: typingDef,
  punchout: punchoutDef,
  remix: remixDef,
};

export const VIEW_NAMES = Object.keys(VIEWS);

export const VIEW_LABELS: Record<string, string> = {
  stamp: '결재 도장',
  elevator: '엘리베이터',
  toast: '회식 건배',
  tabclose: '몰래 탭 닫기',
  typing: '키보드 타자',
  punchout: '퇴근 카드',
  remix: '리믹스 (view: 구간)',
};

/** 모르는 view면 결재 도장 화면으로 */
export function viewDef(name: string): ViewDef {
  return VIEWS[name] ?? VIEWS.stamp;
}
