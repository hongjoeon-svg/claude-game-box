// 도움말: 규칙을 몇 쪽으로 나눠 보여줌 (◀ ▶ 로 넘김).
import Phaser from 'phaser';
import { showModal } from './Modal';

const PAGES: { icon: string; title: string; body: string }[] = [
  {
    icon: '🎴',
    title: '한 판 진행',
    body: [
      '손패 8장 · 바닥 8장으로 시작해서 5턴 동안 손패를 내요.',
      '',
      '① 손패 1장을 내면 바닥의 같은 월 카드를 먹어요',
      '② 더미에서 1장을 뒤집어 같은 월이 있으면 또 먹어요',
      '',
      '쪽: 짝 없이 낸 카드를 뒤집은 패가 먹음',
      '뻑: 1장과 짝지었는데 뒤집은 패도 같은 월 → 셋 다 바닥에',
      '따닥: 2장 중 하나와 짝지었는데 뒤집은 패도 같은 월 → 넷 다 먹음',
      '',
      '목표를 넘겼으면 ✋ 스톱으로 일찍 끝내도 돼요 (남은 턴 = 돈)',
    ].join('\n'),
  },
  {
    icon: '📜',
    title: '족보',
    body: [
      '광 3장 삼광 3점 (비광 끼면 2점)',
      '광 4장 사광 4점 · 광 5장 오광 15점',
      '고도리 (2·4·8월 새) 5점',
      '홍단 · 청단 · 초단 (띠 3장씩) 각 3점',
      '열끗 5장 · 띠 5장부터 1점, 1장마다 +1',
      '피 10장부터 1점, 1장마다 +1 (쌍피 = 2장)',
      '',
      '9월 열끗(국진)은 피로 쓰는 게 나으면 쌍피로 자동 계산돼요.',
    ].join('\n'),
  },
  {
    icon: '✨',
    title: '점수',
    body: [
      '점수 = 칩 × 배율',
      '',
      '칩: 먹은 카드마다 (광 20 · 열끗 10 · 띠 10 · 피 3)',
      '배율: 1 + 완성한 족보 점수의 합',
      '부적은 왼쪽부터 차례로 칩·배율을 더하거나 곱해요.',
      '',
      '족보가 겹칠수록 배율이 커지니까',
      '여러 족보를 노리는 게 핵심이에요.',
    ].join('\n'),
  },
  {
    icon: '🏮',
    title: '런 · 상점',
    body: [
      '한 런은 8판. 3·6판은 보스, 8판은 최종 보스예요.',
      '판을 깨면 돈을 받아 상점에서 써요.',
      '',
      '부적: 최대 5개, 점수 계산을 바꿔요 (팔면 반값)',
      '특수 패: 덱의 카드 1장에 효과를 입혀요',
      '족보 강화권: 그 족보의 칩·배율이 올라가요',
      '카드 제거: 원하지 않는 카드를 덱에서 빼요',
      '',
      '돈은 $5마다 이자 $1 (최대 $5). 아껴 두는 것도 전략!',
    ].join('\n'),
  },
];

export function showHelp(scene: Phaser.Scene, page = 0) {
  const p = PAGES[page];
  const go = (n: number) => () => {
    scene.time.delayedCall(10, () => showHelp(scene, n));
  };
  showModal(scene, {
    icon: p.icon,
    title: `${p.title}  (${page + 1}/${PAGES.length})`,
    body: p.body,
    buttons: [
      { label: '◀ 이전', disabled: page === 0, onClick: page > 0 ? go(page - 1) : () => false },
      page < PAGES.length - 1 ? { label: '다음 ▶', color: 0x2e7d32, onClick: go(page + 1) } : { label: '닫기', color: 0x2e7d32 },
    ],
  });
}
