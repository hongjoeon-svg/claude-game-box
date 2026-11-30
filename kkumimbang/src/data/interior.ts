// 가게 인테리어 데이터 (벽지·바닥·소품). 소품은 하나당 손님 팁 +5%.

export type InteriorKind = 'wallpaper' | 'floor' | 'prop';

export interface InteriorDef {
  id: string;
  kind: InteriorKind;
  name: string;
  price: number;
  colors: string[];
  desc?: string;
}

export const INTERIOR: InteriorDef[] = [
  { id: 'wall_cream', kind: 'wallpaper', name: '크림 벽지', price: 0, colors: ['#fff6ea', '#ffeeda'] },
  { id: 'wall_strawberry', kind: 'wallpaper', name: '딸기 스트라이프', price: 100, colors: ['#ffeef4', '#ffd6e5'] },
  { id: 'wall_mint', kind: 'wallpaper', name: '민트 땡땡이', price: 140, colors: ['#e9fbf4', '#bfeedd'] },
  { id: 'wall_lilac', kind: 'wallpaper', name: '라일락 체크', price: 180, colors: ['#f4eeff', '#e0d3ff'] },
  { id: 'wall_night', kind: 'wallpaper', name: '별밤 벽지', price: 260, colors: ['#5b5a9e', '#fff1a8'] },
  { id: 'floor_wood', kind: 'floor', name: '원목 마루', price: 0, colors: ['#e9c39b', '#dcb084'] },
  { id: 'floor_tile', kind: 'floor', name: '체크 타일', price: 120, colors: ['#ffffff', '#ffd3e2'] },
  { id: 'floor_carpet', kind: 'floor', name: '폭신 카펫', price: 160, colors: ['#cfe6ff', '#b9d9fb'] },
  { id: 'prop_plant', kind: 'prop', name: '동글 화분', price: 150, colors: ['#7fd18b'], desc: '팁 +5%' },
  { id: 'prop_lamp', kind: 'prop', name: '구름 무드등', price: 180, colors: ['#fff6c9'], desc: '팁 +5%' },
  { id: 'prop_neon', kind: 'prop', name: '하트 네온사인', price: 240, colors: ['#ff6fa8'], desc: '팁 +5%' },
  { id: 'prop_doll', kind: 'prop', name: '곰돌이 인형', price: 220, colors: ['#d2a274'], desc: '팁 +5%' },
];

export const interiorDef = (id: string) => INTERIOR.find((i) => i.id === id)!;
