// ★ 에셋 교체 지점 (한 곳에서 관리)
// 지금은 모든 그래픽/사운드를 코드로 합성한다.
// 진짜 에셋이 생기면 public/ 폴더에 파일을 넣고 아래에 경로만 적으면 자동으로 그 파일이 쓰인다.
//   - 스티커 이미지: 정사각형 투명 PNG 권장 (512x512). 흰 테두리(다이컷)는 자동으로 덧그려짐.
//   - 사운드: mp3/m4a/wav. 재생 시 피치 랜덤화는 그대로 적용됨.

/** 스티커 id → 이미지 경로. 예: heart: 'stickers/heart.png' */
export const STICKER_IMAGES: Record<string, string> = {
  // heart: 'stickers/heart.png',
};

/** 효과음 이름 → 오디오 파일 경로. 예: peel: 'sfx/peel.m4a' */
export const SOUND_FILES: Partial<Record<string, string>> = {
  // peel: 'sfx/peel.m4a',
};
