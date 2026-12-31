// =====================================================================
//  월드 그리기: 하늘 → 원경 → 선로 → 역 뒷벽 → 열차 → 승강장(앞) → 승객 → 비
//  전부 Canvas 도형 (외부 이미지 없음)
// =====================================================================
import { CONFIG } from '../config';
import { hash2, mulberry32 } from '../core/rng';
import type { Skin, Theme } from './themes';
import { sx, sy, type View } from './view';

const T = CONFIG.train;
const CAR_PITCH = T.carLength + T.carGap;

// 차체 높이 (선로 윗면 기준 m)
const H_BODY_BOTTOM = 0.85;
const H_FLOOR = 1.15;
const H_WIN_BOTTOM = 1.95;
const H_WIN_TOP = 3.05;
const H_DOOR_TOP = 3.25;
const H_BODY_TOP = 3.75;
const H_WIRE = 5.6;
const SCREEN_DOOR_H = 2.15;

export type Reaction = 'none' | 'clap' | 'sigh' | 'cheer' | 'shock';

export interface Person {
  x: number;
  /** 승강장 앞쪽으로 얼마나 나와 서 있는지 (m) */
  depth: number;
  height: number;
  body: string;
  hair: string;
  bag: boolean;
  phase: number;
  reaction: Reaction;
}

export interface Bubble {
  x: number;
  h: number;
  text: string;
  t: number;
  life: number;
}

export interface SceneState {
  time: number;
  theme: Theme;
  lineColor: string;
  skin: Skin;
  trainX: number;
  trainV: number;
  brake: number;
  doorOpen: number;
  crowd: boolean;
  rain: number;
  shortPlatform: boolean;
  stationName: string;
  nextName: string;
  lineName: string;
  showStation: boolean;
  people: Person[];
  bubbles: Bubble[];
  /** 급정거 승객 넘어짐 연출 0~1 */
  stumble: number;
  /** 바퀴 굴러간 누적 거리 (바퀴 회전용) */
  odometer: number;
}

export function platformStartX(): number {
  return -(T.cars * CAR_PITCH) - 4;
}

export function platformEndX(short: boolean): number {
  return short ? CONFIG.platform.tailM * 0.45 : CONFIG.platform.tailM;
}

/** 정확히 정지선에 섰을 때 열차 문 중심 위치들 (= 스크린도어 위치) */
export function screenDoorCenters(): number[] {
  const out: number[] = [];
  for (let k = 0; k < T.cars; k++) {
    for (const off of T.doorOffsets) out.push(-(k * CAR_PITCH + off + T.doorWidth / 2));
  }
  return out;
}

// ---------------------------------------------------------------------
//  하늘 / 원경
// ---------------------------------------------------------------------

interface Feature {
  x: number;
  w: number;
  h: number;
  kind: number;
  seed: number;
}

const layerCache = new Map<string, Feature[]>();
function layerFeatures(key: string, period: number, minW: number, maxW: number, minH: number, maxH: number, gap: number): Feature[] {
  const cached = layerCache.get(key);
  if (cached) return cached;
  const r = mulberry32(key.length * 9173 + period);
  const out: Feature[] = [];
  let x = 0;
  while (x < period) {
    const w = minW + r() * (maxW - minW);
    out.push({ x, w, h: minH + r() * (maxH - minH), kind: Math.floor(r() * 4), seed: Math.floor(r() * 1e6) });
    x += w + r() * gap;
  }
  layerCache.set(key, out);
  return out;
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `rgb(${r},${g},${bl})`;
}

function drawSky(ctx: CanvasRenderingContext2D, v: View, s: SceneState): void {
  const th = s.theme;
  const g = ctx.createLinearGradient(0, 0, 0, v.railY);
  g.addColorStop(0, mix(th.skyTop, th.rainSkyTop, s.rain));
  g.addColorStop(1, mix(th.skyBottom, th.rainSkyBottom, s.rain));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, v.W, v.H);

  // 해 / 달
  if (s.rain < 0.6) {
    ctx.globalAlpha = 1 - s.rain;
    if (th.kind === 'airport') {
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(v.W * 0.78, v.railY * 0.32, 18, 0, Math.PI * 2);
      ctx.fill();
      // 별
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 40; i++) {
        const x = hash2(i, 7) * v.W;
        const y = hash2(i, 11) * v.railY * 0.6;
        const tw = 0.5 + 0.5 * Math.sin(s.time * 2 + i);
        ctx.globalAlpha = (1 - s.rain) * (0.3 + 0.5 * tw);
        ctx.fillRect(x, y, 1.6, 1.6);
      }
    } else if (th.kind === 'river') {
      ctx.fillStyle = '#fff1c4';
      ctx.beginPath();
      ctx.arc(v.W * 0.25, v.railY * 0.55, 34, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffffff';
      // 구름
      for (let i = 0; i < 5; i++) {
        const cx = ((hash2(i, 3) * v.W * 1.6 - s.time * (4 + i)) % (v.W * 1.6) + v.W * 1.6) % (v.W * 1.6) - v.W * 0.3;
        const cy = 40 + hash2(i, 5) * v.railY * 0.35 + v.insets.top;
        ctx.globalAlpha = (1 - s.rain) * 0.8;
        cloud(ctx, cx, cy, 22 + hash2(i, 9) * 18);
      }
    }
    ctx.globalAlpha = 1;
  }
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.arc(x + r * 0.9, y + r * 0.15, r * 0.75, 0, Math.PI * 2);
  ctx.arc(x - r * 0.9, y + r * 0.2, r * 0.65, 0, Math.PI * 2);
  ctx.fill();
}

function drawParallax(ctx: CanvasRenderingContext2D, v: View, s: SceneState): void {
  const th = s.theme;
  const horizon = sy(v, 0) - v.ppm * 0.2;
  const unit = Math.max(v.W, 360) / 360; // 원경은 확대와 상관없이 화면 기준

  // 원경 (아주 느리게)
  const farPeriod = 900;
  const farOff = (s.odometer * 0.05 * 8) % farPeriod;
  ctx.fillStyle = mix(th.far, th.rainSkyBottom, s.rain * 0.5);
  const farF = layerFeatures(th.kind + 'far', farPeriod, 30, 90, 40, 140, 20);
  for (let rep = -1; rep <= Math.ceil(v.W / (farPeriod * unit * 0.4)) + 1; rep++) {
    for (const f of farF) {
      const x = (f.x + rep * farPeriod - farOff) * unit * 0.4;
      if (x > v.W || x + f.w * unit * 0.4 < 0) continue;
      const h = f.h * unit * (th.kind === 'river' ? 0.6 : 1);
      if (th.kind === 'river') {
        // 산
        ctx.beginPath();
        ctx.moveTo(x - 20, horizon);
        ctx.quadraticCurveTo(x + f.w * 0.2 * unit, horizon - h * 1.6, x + f.w * unit * 0.4 + 20, horizon);
        ctx.fill();
      } else {
        ctx.fillRect(x, horizon - h, f.w * unit * 0.4, h);
      }
    }
  }

  // 중경
  const midPeriod = 700;
  const midOff = (s.odometer * 0.35) % midPeriod;
  const midScale = unit * 0.9;
  const midF = layerFeatures(th.kind + 'mid', midPeriod, 26, 60, 50, 170, 10);
  for (let rep = -1; rep <= Math.ceil(v.W / (midPeriod * midScale)) + 1; rep++) {
    for (const f of midF) {
      const x = (f.x + rep * midPeriod - midOff) * midScale;
      const w = f.w * midScale;
      if (x > v.W || x + w < 0) continue;
      if (th.kind === 'city') drawBuilding(ctx, x, horizon, w, f.h * unit, f, th, s);
      else if (th.kind === 'river') drawRiverSide(ctx, x, horizon, w, f, th, s, unit);
      else drawAirportSide(ctx, x, horizon, w, f, th, s, unit);
    }
  }

  if (th.kind === 'river') {
    // 강물 띠
    const wy = horizon - 10 * unit;
    ctx.fillStyle = mix('#7fb4d1', '#6a7c8c', s.rain);
    ctx.fillRect(0, wy, v.W, 10 * unit + 2);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 14; i++) {
      const xx = ((hash2(i, 1) * v.W - s.odometer * 0.6) % v.W + v.W) % v.W;
      ctx.fillRect(xx, wy + 2 + hash2(i, 2) * 6 * unit, 12, 1.5);
    }
  }
}

function drawBuilding(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, f: Feature, th: Theme, s: SceneState): void {
  ctx.fillStyle = mix(th.mid, th.rainSkyTop, s.rain * 0.4);
  ctx.fillRect(x, base - h, w - 3, h);
  ctx.fillStyle = th.midWindow;
  const cols = Math.max(2, Math.floor(w / 9));
  const rows = Math.floor(h / 12);
  for (let r = 1; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (hash2(f.seed + r, c) < 0.35) continue;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(x + 4 + c * ((w - 8) / cols), base - h + r * 12, Math.max(2, (w - 8) / cols - 4), 5);
    }
  }
  ctx.globalAlpha = 1;
}

function drawRiverSide(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, f: Feature, th: Theme, s: SceneState, unit: number): void {
  const y = base - 10 * unit;
  if (f.kind === 0) {
    // 다리 교각
    ctx.fillStyle = mix(th.mid, '#555', s.rain * 0.3);
    ctx.fillRect(x, y - 34 * unit, w, 5 * unit);
    ctx.fillRect(x + w * 0.2, y - 34 * unit, 5 * unit, 34 * unit);
    ctx.fillRect(x + w * 0.7, y - 34 * unit, 5 * unit, 34 * unit);
  } else {
    // 나무
    ctx.fillStyle = mix('#5d7a55', '#4a5550', s.rain * 0.5);
    const r = (10 + (f.seed % 10)) * unit;
    ctx.beginPath();
    ctx.arc(x + w / 2, y - r * 1.4, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5b4636';
    ctx.fillRect(x + w / 2 - 2, y - r * 0.6, 4, r * 0.6);
  }
}

function drawAirportSide(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, f: Feature, th: Theme, s: SceneState, unit: number): void {
  ctx.fillStyle = th.mid;
  if (f.kind === 0) {
    // 관제탑
    ctx.fillRect(x + w * 0.4, base - 110 * unit, 8 * unit, 110 * unit);
    ctx.fillRect(x + w * 0.4 - 8 * unit, base - 124 * unit, 24 * unit, 14 * unit);
    ctx.fillStyle = th.midWindow;
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(s.time * 3);
    ctx.fillRect(x + w * 0.4 - 6 * unit, base - 120 * unit, 20 * unit, 4 * unit);
    ctx.globalAlpha = 1;
  } else if (f.kind === 1) {
    // 격납고
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + w / 2, base - 70 * unit, x + w, base);
    ctx.fill();
  } else {
    // 활주로 불빛
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = (Math.floor(s.time * 4) + i) % 4 === 0 ? '#ffe28a' : '#8a7a4a';
      ctx.fillRect(x + i * (w / 4), base - 4, 3, 3);
    }
  }
  // 하늘의 비행기 (가끔)
  if (f.kind === 3 && f.seed % 4 === 0 && s.rain < 0.5) {
    const px = ((x + s.time * 30) % (ctx.canvas.width)) | 0;
    const py = base - 200 * unit - (f.seed % 60);
    ctx.fillStyle = '#e8ecff';
    ctx.fillRect(px, py, 22 * unit, 3 * unit);
    ctx.fillRect(px + 8 * unit, py - 5 * unit, 4 * unit, 13 * unit);
    ctx.fillStyle = Math.sin(s.time * 8) > 0 ? '#ff4d4d' : '#ffffff';
    ctx.fillRect(px + 22 * unit, py, 2, 2);
  }
}

// ---------------------------------------------------------------------
//  선로 / 역
// ---------------------------------------------------------------------

function drawTrack(ctx: CanvasRenderingContext2D, v: View, s: SceneState): void {
  const th = s.theme;
  const railY = sy(v, 0);
  // 지면
  ctx.fillStyle = th.ground;
  ctx.fillRect(0, railY, v.W, v.H - railY);
  // 자갈
  ctx.fillStyle = th.ballast;
  ctx.fillRect(0, railY - 0.05 * v.ppm, v.W, 0.6 * v.ppm);
  // 침목
  const left = v.camX - v.anchorX / v.ppm - 1;
  const right = v.camX + (v.W - v.anchorX) / v.ppm + 1;
  ctx.fillStyle = '#4a3c30';
  const step = 0.6;
  for (let x = Math.floor(left / step) * step; x < right; x += step) {
    ctx.fillRect(sx(v, x), railY + 0.05 * v.ppm, 0.25 * v.ppm, 0.18 * v.ppm);
  }
  // 레일
  ctx.fillStyle = '#9aa3ab';
  ctx.fillRect(0, railY - 0.12 * v.ppm, v.W, 0.12 * v.ppm);
  ctx.fillStyle = '#dfe5ea';
  ctx.fillRect(0, railY - 0.12 * v.ppm, v.W, 0.03 * v.ppm);

  // 가선 + 전주 (50m 간격)
  const wireY = sy(v, H_WIRE);
  ctx.strokeStyle = 'rgba(40,40,50,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, wireY);
  ctx.lineTo(v.W, wireY);
  ctx.stroke();
  ctx.fillStyle = '#56606a';
  for (let x = Math.floor(left / 50) * 50; x < right; x += 50) {
    if (s.showStation && x > platformStartX() - 2 && x < platformEndX(s.shortPlatform) + 2) continue;
    const px = sx(v, x);
    ctx.fillRect(px - 0.12 * v.ppm, wireY - 0.4 * v.ppm, 0.24 * v.ppm, railY - wireY + 0.4 * v.ppm);
    ctx.fillRect(px - 0.12 * v.ppm, wireY - 0.4 * v.ppm, 1.4 * v.ppm, 0.12 * v.ppm);
  }

  // 정지위치 예고 표지 (정지선 전 200 / 150 m)
  if (s.showStation) {
    for (const d of [200, 150]) {
      const px = sx(v, -d);
      if (px < -40 || px > v.W + 40) continue;
      ctx.fillStyle = '#3b3b3b';
      ctx.fillRect(px - 1, sy(v, 2.4), 2, 2.4 * v.ppm);
      signBoard(ctx, px, sy(v, 2.4), String(d), v.ppm);
    }
  }
}

function signBoard(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, ppm: number): void {
  const w = Math.max(18, 0.9 * ppm);
  const h = Math.max(14, 0.6 * ppm);
  ctx.fillStyle = '#ffd400';
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = '#111';
  ctx.font = `800 ${Math.round(h * 0.62)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - h / 2 + 1);
}

function drawStationBack(ctx: CanvasRenderingContext2D, v: View, s: SceneState): void {
  if (!s.showStation) return;
  const x0 = sx(v, platformStartX());
  const x1 = sx(v, platformEndX(s.shortPlatform) + 2);
  if (x1 < 0 || x0 > v.W) return;
  const th = s.theme;
  // 뒷벽 (열차 뒤 반대편 벽)
  ctx.fillStyle = mix(th.stationWall, '#8a929a', s.rain * 0.3);
  ctx.fillRect(x0, sy(v, 6.2), x1 - x0, 6.2 * v.ppm);
  // 벽 타일 줄
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let h = 1; h < 6; h += 1.2) ctx.fillRect(x0, sy(v, h), x1 - x0, 1);
  // 기둥
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = platformStartX() + 6; x < platformEndX(s.shortPlatform); x += 12) {
    ctx.fillRect(sx(v, x), sy(v, 6.2), 0.5 * v.ppm, 6.2 * v.ppm);
  }
  // 지붕
  ctx.fillStyle = th.canopy;
  ctx.fillRect(x0 - 0.5 * v.ppm, sy(v, 6.6), x1 - x0 + v.ppm, 0.6 * v.ppm);
  // 조명
  ctx.fillStyle = 'rgba(255,250,225,0.9)';
  for (let x = platformStartX() + 3; x < platformEndX(s.shortPlatform); x += 6) {
    ctx.fillRect(sx(v, x), sy(v, 6.0), 1.6 * v.ppm, 0.1 * v.ppm);
  }
}

// ---------------------------------------------------------------------
//  열차
// ---------------------------------------------------------------------

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawTrain(ctx: CanvasRenderingContext2D, v: View, s: SceneState): void {
  const sk = s.skin;
  const stripe = sk.useLineColor ? s.lineColor : sk.stripe;
  const ppm = v.ppm;
  // 덜컹 흔들림 (달릴 때만)
  const bob = s.trainV > 0.3 ? Math.sin(s.odometer * 1.7) * 0.012 * ppm * Math.min(1, s.trainV / 10) : 0;

  for (let k = 0; k < T.cars; k++) {
    const front = s.trainX - k * CAR_PITCH;
    const back = front - T.carLength;
    const xF = sx(v, front);
    const xB = sx(v, back);
    if (xF < -10 || xB > v.W + 10) continue;
    const yTop = sy(v, H_BODY_TOP) + bob;
    const yBot = sy(v, H_BODY_BOTTOM) + bob;

    // 대차/바퀴
    ctx.fillStyle = '#2c3035';
    for (const bx of [back + 2.6, front - 2.6]) {
      const cx = sx(v, bx);
      ctx.fillRect(cx - 1.4 * ppm, sy(v, 0.95), 2.8 * ppm, 0.35 * ppm);
      for (const wx of [-0.9, 0.9]) {
        const wcx = cx + wx * ppm;
        const wcy = sy(v, 0.42);
        ctx.fillStyle = '#1d2024';
        ctx.beginPath();
        ctx.arc(wcx, wcy, 0.42 * ppm, 0, Math.PI * 2);
        ctx.fill();
        // 바퀴 살 (회전)
        const ang = s.odometer / 0.42;
        ctx.strokeStyle = '#6a737c';
        ctx.lineWidth = Math.max(1, 0.06 * ppm);
        ctx.beginPath();
        ctx.moveTo(wcx + Math.cos(ang) * 0.3 * ppm, wcy + Math.sin(ang) * 0.3 * ppm);
        ctx.lineTo(wcx - Math.cos(ang) * 0.3 * ppm, wcy - Math.sin(ang) * 0.3 * ppm);
        ctx.stroke();
        ctx.fillStyle = '#2c3035';
      }
    }
    // 하부
    ctx.fillStyle = '#3a4047';
    ctx.fillRect(xB + 0.4 * ppm, yBot - 0.05 * ppm, xF - xB - 0.8 * ppm, 0.4 * ppm);

    // 차체
    ctx.fillStyle = sk.body;
    if (k === 0) {
      // 선두차: 앞이 비스듬한 노즈
      ctx.beginPath();
      ctx.moveTo(xB, yTop + 0.25 * ppm);
      ctx.quadraticCurveTo(xB, yTop, xB + 0.3 * ppm, yTop);
      ctx.lineTo(xF - 1.1 * ppm, yTop);
      ctx.quadraticCurveTo(xF - 0.35 * ppm, yTop + 0.1 * ppm, xF - 0.1 * ppm, yTop + 1.2 * ppm);
      ctx.lineTo(xF, yBot - 0.4 * ppm);
      ctx.quadraticCurveTo(xF, yBot, xF - 0.3 * ppm, yBot);
      ctx.lineTo(xB + 0.2 * ppm, yBot);
      ctx.lineTo(xB, yBot - 0.2 * ppm);
      ctx.closePath();
      ctx.fill();
    } else {
      roundRect(ctx, xB, yTop, xF - xB, yBot - yTop, 0.3 * ppm);
      ctx.fill();
    }
    // 아래쪽 음영
    ctx.fillStyle = sk.bodyShade;
    ctx.fillRect(xB + 0.2 * ppm, sy(v, 1.25) + bob, xF - xB - (k === 0 ? 0.3 : 0.4) * ppm, (1.25 - H_BODY_BOTTOM) * ppm);
    // 띠
    ctx.fillStyle = stripe;
    ctx.fillRect(xB + 0.1 * ppm, sy(v, 1.75) + bob, xF - xB - (k === 0 ? 0.1 : 0.2) * ppm, 0.32 * ppm);
    ctx.fillStyle = sk.stripe2;
    ctx.fillRect(xB + 0.1 * ppm, sy(v, 3.2) + bob, xF - xB - (k === 0 ? 0.9 : 0.2) * ppm, 0.1 * ppm);
    // 지붕 냉방기
    ctx.fillStyle = sk.bodyShade;
    ctx.fillRect(sx(v, back + 4), yTop - 0.3 * ppm, 3.5 * ppm, 0.3 * ppm);
    ctx.fillRect(sx(v, front - 7.5), yTop - 0.3 * ppm, 3.5 * ppm, 0.3 * ppm);

    // 창문 (문 사이)
    const doorXs = T.doorOffsets.map((o) => front - o - T.doorWidth / 2);
    const winStops = [front - 0.8, ...doorXs.flatMap((d) => [d + T.doorWidth / 2 + 0.25, d - T.doorWidth / 2 - 0.25]), back + 0.8];
    for (let i = 0; i < winStops.length; i += 2) {
      const a = winStops[i];
      const b = winStops[i + 1];
      if (k === 0 && i === 0) continue; // 운전실
      if (a - b < 1) continue;
      const wx0 = sx(v, b + 0.2);
      const wx1 = sx(v, a - 0.2);
      ctx.fillStyle = sk.window;
      roundRect(ctx, wx0, sy(v, H_WIN_TOP) + bob, wx1 - wx0, (H_WIN_TOP - H_WIN_BOTTOM) * ppm, 0.15 * ppm);
      ctx.fill();
      // 창문 속 승객
      const n = Math.floor((a - b) / 0.9);
      for (let j = 0; j < n; j++) {
        const hsh = hash2(k * 31 + i, j);
        if (hsh > (s.crowd ? 0.92 : 0.45)) continue;
        const px = sx(v, b + 0.5 + j * 0.9 + hsh * 0.3);
        const ph = H_WIN_BOTTOM + 0.15 + (s.crowd ? 0.45 : 0.25) + hsh * 0.25;
        drawSilhouette(ctx, px, sy(v, ph) + bob, ppm, s.stumble, hsh, sy(v, H_WIN_BOTTOM) + bob);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(wx0 + 0.15 * ppm, sy(v, H_WIN_TOP - 0.1) + bob, (wx1 - wx0) * 0.35, 0.08 * ppm);
    }

    // 문
    for (const dc of doorXs) {
      drawTrainDoor(ctx, v, dc, bob, s, k);
    }

    // 선두 운전실 앞창 / 전조등 / 행선
    if (k === 0) {
      ctx.fillStyle = sk.window;
      ctx.beginPath();
      ctx.moveTo(xF - 1.9 * ppm, sy(v, 3.15) + bob);
      ctx.lineTo(xF - 1.0 * ppm, sy(v, 3.15) + bob);
      ctx.quadraticCurveTo(xF - 0.4 * ppm, sy(v, 2.9) + bob, xF - 0.22 * ppm, sy(v, 2.2) + bob);
      ctx.lineTo(xF - 1.9 * ppm, sy(v, 2.2) + bob);
      ctx.closePath();
      ctx.fill();
      // 기관사 (작게)
      ctx.fillStyle = '#1a1f26';
      ctx.beginPath();
      ctx.arc(xF - 1.25 * ppm, sy(v, 2.55) + bob, 0.2 * ppm, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2d3a5a';
      ctx.fillRect(xF - 1.48 * ppm, sy(v, 2.83) + bob, 0.46 * ppm, 0.1 * ppm); // 모자
      // 전조등
      ctx.fillStyle = '#fff6c8';
      ctx.beginPath();
      ctx.arc(xF - 0.2 * ppm, sy(v, 1.45) + bob, 0.13 * ppm, 0, Math.PI * 2);
      ctx.fill();
      if (s.trainV > 0) {
        const g = ctx.createLinearGradient(xF, 0, xF + 3 * ppm, 0);
        g.addColorStop(0, 'rgba(255,246,200,0.35)');
        g.addColorStop(1, 'rgba(255,246,200,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(xF - 0.1 * ppm, sy(v, 1.5) + bob);
        ctx.lineTo(xF + 3 * ppm, sy(v, 2.1) + bob);
        ctx.lineTo(xF + 3 * ppm, sy(v, 0.6) + bob);
        ctx.closePath();
        ctx.fill();
      }
      // 행선 표시
      ctx.fillStyle = '#111';
      ctx.fillRect(xF - 4.6 * ppm, sy(v, 3.6) + bob, 2.4 * ppm, 0.32 * ppm);
      ctx.fillStyle = '#ffb02e';
      ctx.font = `700 ${Math.max(6, 0.22 * ppm)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.lineName, xF - 3.4 * ppm, sy(v, 3.44) + bob);
      // 브레이크 불꽃 (강하게 밟을 때 바퀴에서)
      if (s.brake > 0.55 && s.trainV > 1.5) {
        for (let i = 0; i < 4; i++) {
          const fx = sx(v, front - 2.6 + (hash2(i, Math.floor(s.time * 30)) - 0.5) * 1.6);
          ctx.fillStyle = i % 2 ? '#ffd56b' : '#ff8a3d';
          ctx.fillRect(fx, sy(v, 0.1) - hash2(i, Math.floor(s.time * 40)) * 0.3 * ppm, 2, 2);
        }
      }
    }
  }
}

function drawSilhouette(ctx: CanvasRenderingContext2D, x: number, y: number, ppm: number, stumble: number, h: number, clipBottom: number): void {
  const lean = stumble > 0 ? Math.sin(stumble * Math.PI) * 0.35 * ppm * (h > 0.5 ? 1 : -1) : 0;
  ctx.fillStyle = 'rgba(15,18,24,0.55)';
  ctx.beginPath();
  ctx.arc(x + lean, y, 0.17 * ppm, 0, Math.PI * 2);
  ctx.fill();
  const shoulderTop = y + 0.2 * ppm;
  ctx.fillRect(x - 0.26 * ppm + lean * 0.6, shoulderTop, 0.52 * ppm, Math.max(0, clipBottom - shoulderTop));
}

function drawTrainDoor(ctx: CanvasRenderingContext2D, v: View, center: number, bob: number, s: SceneState, k: number): void {
  const ppm = v.ppm;
  const half = T.doorWidth / 2;
  const top = sy(v, H_DOOR_TOP) + bob;
  const bot = sy(v, H_FLOOR - 0.05) + bob;
  const x0 = sx(v, center - half);
  const x1 = sx(v, center + half);
  const open = s.doorOpen;
  // 문 안쪽 (열렸을 때 보이는 실내)
  if (open > 0) {
    ctx.fillStyle = '#fff6de';
    ctx.fillRect(x0, top, x1 - x0, bot - top);
    // 안쪽 승객
    if (s.crowd || hash2(k, Math.round(center)) > 0.4) {
      ctx.fillStyle = 'rgba(40,50,70,0.75)';
      const px = (x0 + x1) / 2 + (hash2(k, Math.round(center * 3)) - 0.5) * 0.4 * ppm;
      ctx.beginPath();
      ctx.arc(px, top + 0.45 * ppm, 0.17 * ppm, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(px - 0.25 * ppm, top + 0.65 * ppm, 0.5 * ppm, bot - top - 0.65 * ppm);
    }
  }
  // 문짝 2장 (열리면 바깥쪽으로 미끄러짐)
  const leafW = half * ppm;
  const slide = open * leafW * 0.95;
  ctx.fillStyle = s.skin.bodyShade;
  ctx.fillRect(x0 - slide, top, leafW, bot - top);
  ctx.fillRect(x0 + leafW + slide, top, leafW, bot - top);
  ctx.fillStyle = s.skin.window;
  ctx.fillRect(x0 - slide + 0.12 * ppm, top + 0.25 * ppm, leafW - 0.24 * ppm, 0.95 * ppm);
  ctx.fillRect(x0 + leafW + slide + 0.12 * ppm, top + 0.25 * ppm, leafW - 0.24 * ppm, 0.95 * ppm);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0, top, x1 - x0, bot - top);
}

// ---------------------------------------------------------------------
//  승강장 (열차 앞쪽)
// ---------------------------------------------------------------------

function drawPlatformFront(ctx: CanvasRenderingContext2D, v: View, s: SceneState): void {
  if (!s.showStation) return;
  const ppm = v.ppm;
  const startX = platformStartX();
  const endX = platformEndX(s.shortPlatform);
  const x0 = Math.max(-5, sx(v, startX));
  const x1 = Math.min(v.W + 5, sx(v, endX));
  if (x1 < 0 || x0 > v.W) return;
  const floorY = sy(v, H_FLOOR);

  // 스크린도어
  const doors = screenDoorCenters();
  const sdTop = sy(v, H_FLOOR + SCREEN_DOOR_H);
  // 상단 헤더
  ctx.fillStyle = '#2f3740';
  ctx.fillRect(x0, sdTop - 0.35 * ppm, x1 - x0, 0.35 * ppm);
  // 고정 유리 패널 (문 사이 구간)
  const glass = 'rgba(190,225,245,0.28)';
  ctx.fillStyle = glass;
  let segStart = startX;
  for (const dc of [...doors].sort((a, b) => a - b)) {
    const a = dc - T.doorWidth / 2 - 0.1;
    const pa = Math.max(x0, sx(v, segStart));
    const pb = Math.min(x1, sx(v, a));
    if (pb > pa) ctx.fillRect(pa, sdTop, pb - pa, floorY - sdTop);
    segStart = dc + T.doorWidth / 2 + 0.1;
  }
  {
    const pa = Math.max(x0, sx(v, segStart));
    if (x1 > pa) ctx.fillRect(pa, sdTop, x1 - pa, floorY - sdTop);
  }
  // 문 위치 (열림 정도)
  const open = s.doorOpen;
  for (const dc of doors) {
    const a = sx(v, dc - T.doorWidth / 2 - 0.1);
    const b = sx(v, dc + T.doorWidth / 2 + 0.1);
    if (b < 0 || a > v.W) continue;
    const leaf = (b - a) / 2;
    const slide = open * leaf * 0.95;
    // 문짝 유리 (열리면 바깥으로 밀려나 고정 패널 뒤로 겹침)
    ctx.fillStyle = glass;
    ctx.fillRect(a - slide, sdTop, leaf, floorY - sdTop);
    ctx.fillRect(a + leaf + slide, sdTop, leaf, floorY - sdTop);
    // 문짝 프레임
    ctx.strokeStyle = '#59636d';
    ctx.lineWidth = Math.max(1, 0.06 * ppm);
    ctx.strokeRect(a - slide, sdTop, leaf, floorY - sdTop);
    ctx.strokeRect(a + leaf + slide, sdTop, leaf, floorY - sdTop);
    // 문 위 표시등
    ctx.fillStyle = open > 0.05 ? '#3dff8a' : '#ff9a3d';
    ctx.fillRect((a + b) / 2 - 0.15 * ppm, sdTop - 0.27 * ppm, 0.3 * ppm, 0.18 * ppm);
  }
  // 고정 칸막이 기둥
  ctx.fillStyle = '#59636d';
  for (const dc of doors) {
    for (const side of [-1, 1]) {
      const px = sx(v, dc + side * (T.doorWidth / 2 + 0.15));
      if (px < -5 || px > v.W + 5) continue;
      ctx.fillRect(px - 0.06 * ppm, sdTop, 0.12 * ppm, floorY - sdTop);
    }
  }

  // 역명판 (지붕에 매달림)
  for (const off of [-30, -70]) {
    const cx = sx(v, off);
    if (cx < -200 || cx > v.W + 200) continue;
    stationSign(ctx, cx, sy(v, 5.35), s, ppm);
  }

  // 바닥
  const bottom = v.H;
  const g = ctx.createLinearGradient(0, floorY, 0, bottom);
  g.addColorStop(0, '#c9ced3');
  g.addColorStop(1, '#8e959c');
  ctx.fillStyle = g;
  ctx.fillRect(x0, floorY, x1 - x0, bottom - floorY);
  // 끝부분 경사
  ctx.fillStyle = '#7d848b';
  ctx.fillRect(x0 - 2, floorY, 3, bottom - floorY);
  ctx.fillRect(x1 - 1, floorY, 3, bottom - floorY);
  // 타일 줄 (원근감)
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 1;
  const vanishX = v.W / 2;
  for (let x = Math.ceil(startX / 2) * 2; x < endX; x += 2) {
    const px = sx(v, x);
    if (px < -100 || px > v.W + 100) continue;
    ctx.beginPath();
    ctx.moveTo(px, floorY);
    ctx.lineTo(px + (px - vanishX) * 0.5, bottom);
    ctx.stroke();
  }
  // 점자 블록 (노란 띠)
  ctx.fillStyle = '#f2c230';
  ctx.fillRect(x0, floorY + 0.25 * ppm, x1 - x0, 0.22 * ppm);
  // 바닥 젖음 (비)
  if (s.rain > 0) {
    ctx.fillStyle = `rgba(80,110,140,${0.18 * s.rain})`;
    ctx.fillRect(x0, floorY, x1 - x0, bottom - floorY);
  }

  // 정지 위치 눈금 (정지선 앞 10m 까지 1m 간격)
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.max(8, 0.28 * ppm)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let m = 1; m <= 10; m++) {
    const px = sx(v, -m);
    if (px < -10 || px > v.W + 10) continue;
    const big = m % 5 === 0;
    ctx.fillRect(px - 1, floorY + 0.02 * ppm, 2, (big ? 0.2 : 0.12) * ppm);
    if (big || ppm > 30) ctx.fillText(String(m), px, floorY + 0.55 * ppm);
  }

  // ★ 정지선 (노란 선)
  const lx = sx(v, 0);
  if (lx > -20 && lx < v.W + 20) {
    ctx.fillStyle = '#ffd400';
    // 바닥에 그은 선 (원근)
    ctx.beginPath();
    ctx.moveTo(lx - 0.09 * ppm, floorY);
    ctx.lineTo(lx + 0.09 * ppm, floorY);
    ctx.lineTo(lx + 0.09 * ppm + (lx - vanishX) * 0.5 + 3, bottom);
    ctx.lineTo(lx - 0.09 * ppm + (lx - vanishX) * 0.5 - 3, bottom);
    ctx.closePath();
    ctx.fill();
    // 정지 표지판
    ctx.fillStyle = '#333';
    ctx.fillRect(lx - 0.04 * ppm, sy(v, H_FLOOR + 2.6), 0.08 * ppm, 2.6 * ppm);
    const bw = Math.max(26, 0.9 * ppm);
    const bh = Math.max(20, 0.7 * ppm);
    ctx.fillStyle = '#ffd400';
    ctx.fillRect(lx - bw / 2, sy(v, H_FLOOR + 2.6) - bh, bw, bh);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    ctx.strokeRect(lx - bw / 2, sy(v, H_FLOOR + 2.6) - bh, bw, bh);
    ctx.fillStyle = '#111';
    ctx.font = `900 ${Math.round(bh * 0.6)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(T.cars), lx, sy(v, H_FLOOR + 2.6) - bh / 2 + 1);
    // 위아래 삼각 표시
    ctx.fillStyle = '#ffd400';
    ctx.beginPath();
    ctx.moveTo(lx, sdTop + 2);
    ctx.lineTo(lx - 6, sdTop - 6);
    ctx.lineTo(lx + 6, sdTop - 6);
    ctx.closePath();
    ctx.fill();
  }

  // 짧은 승강장 표시 (빨간 경고 줄)
  if (s.shortPlatform) {
    const ex = sx(v, endX);
    ctx.fillStyle = '#e63946';
    for (let i = 0; i < 6; i++) ctx.fillRect(ex - 6, floorY + i * 0.45 * ppm, 6, 0.22 * ppm);
  }
}

function stationSign(ctx: CanvasRenderingContext2D, cx: number, y: number, s: SceneState, ppm: number): void {
  const w = Math.max(110, 5.2 * ppm);
  const h = Math.max(30, 0.9 * ppm);
  ctx.fillStyle = '#2b2f36';
  ctx.fillRect(cx - w * 0.3, y - h * 0.6, 2, h * 0.6);
  ctx.fillRect(cx + w * 0.3, y - h * 0.6, 2, h * 0.6);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, cx - w / 2, y, w, h, 4);
  ctx.fill();
  ctx.strokeStyle = s.lineColor;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = s.lineColor;
  ctx.beginPath();
  ctx.arc(cx - w / 2 + h * 0.5, y + h / 2, h * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = `800 ${Math.round(h * 0.42)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.stationName, cx + h * 0.2, y + h * 0.4);
  ctx.fillStyle = '#666';
  ctx.font = `600 ${Math.round(h * 0.22)}px system-ui, sans-serif`;
  ctx.fillText(`다음 ▸ ${s.nextName}`, cx + h * 0.2, y + h * 0.78);
}

// ---------------------------------------------------------------------
//  승강장 승객 + 말풍선
// ---------------------------------------------------------------------

function drawPeople(ctx: CanvasRenderingContext2D, v: View, s: SceneState): void {
  if (!s.showStation) return;
  const ppm = v.ppm;
  const floorY = sy(v, H_FLOOR);
  // 뒤에 선 사람부터
  const sorted = [...s.people].sort((a, b) => a.depth - b.depth);
  for (const p of sorted) {
    const px = sx(v, p.x);
    if (px < -40 || px > v.W + 40) continue;
    const feet = floorY + (0.5 + p.depth) * ppm * 0.9;
    const scale = ppm * (1 + p.depth * 0.08);
    drawPerson(ctx, px, feet, scale, p, s.time);
  }
  // 말풍선
  for (const b of s.bubbles) {
    const px = sx(v, b.x);
    if (px < -80 || px > v.W + 80) continue;
    const a = Math.min(1, b.t * 6, (b.life - b.t) * 3);
    if (a <= 0) continue;
    const py = sy(v, b.h) - b.t * 10;
    bubble(ctx, px, py, b.text, a, Math.max(12, Math.min(20, ppm * 0.5)), v.W);
  }
}

function drawPerson(ctx: CanvasRenderingContext2D, x: number, feet: number, ppm: number, p: Person, time: number): void {
  const H = p.height * ppm;
  const sway = Math.sin(time * 1.3 + p.phase) * 0.03 * ppm;
  let headDrop = 0;
  let armUp = 0;
  let jump = 0;
  if (p.reaction === 'clap') armUp = 0.6 + 0.4 * Math.abs(Math.sin(time * 14 + p.phase));
  if (p.reaction === 'cheer') {
    armUp = 1;
    jump = Math.abs(Math.sin(time * 7 + p.phase)) * 0.15 * ppm;
  }
  if (p.reaction === 'sigh') headDrop = 0.12 * ppm;
  if (p.reaction === 'shock') jump = Math.abs(Math.sin(time * 20 + p.phase)) * 0.05 * ppm;
  const by = feet - jump;
  // 다리
  ctx.fillStyle = '#2b2f3a';
  ctx.fillRect(x - 0.16 * ppm + sway, by - H * 0.45, 0.13 * ppm, H * 0.45);
  ctx.fillRect(x + 0.03 * ppm + sway, by - H * 0.45, 0.13 * ppm, H * 0.45);
  // 몸통
  ctx.fillStyle = p.body;
  roundRect(ctx, x - 0.24 * ppm + sway, by - H * 0.82 + headDrop * 0.4, 0.48 * ppm, H * 0.4, 0.1 * ppm);
  ctx.fill();
  // 가방
  if (p.bag) {
    ctx.fillStyle = '#5a4a3a';
    ctx.fillRect(x - 0.2 * ppm + sway, by - H * 0.78, 0.4 * ppm, H * 0.28);
  }
  // 팔
  ctx.strokeStyle = p.body;
  ctx.lineWidth = 0.1 * ppm;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const sxp = x + side * 0.24 * ppm + sway;
    const syp = by - H * 0.78;
    const ex = sxp + side * (0.08 - armUp * 0.12) * ppm;
    const ey = syp + (0.42 - armUp * 0.75) * ppm;
    ctx.beginPath();
    ctx.moveTo(sxp, syp);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }
  // 머리 (뒷모습)
  const hy = by - H * 0.9 + headDrop;
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath();
  ctx.arc(x + sway, hy, 0.15 * ppm, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.hair;
  ctx.beginPath();
  ctx.arc(x + sway, hy - 0.02 * ppm, 0.155 * ppm, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.fillRect(x - 0.15 * ppm + sway, hy - 0.03 * ppm, 0.3 * ppm, 0.1 * ppm);
}

function bubble(ctx: CanvasRenderingContext2D, tipX: number, y: number, text: string, alpha: number, size: number, screenW: number): void {
  ctx.globalAlpha = alpha;
  ctx.font = `800 ${size}px system-ui, -apple-system, sans-serif`;
  const w = ctx.measureText(text).width + size;
  const h = size * 1.7;
  // 말풍선 몸통은 화면 안으로 (꼬리는 사람 머리 위 그대로)
  const x = Math.max(w / 2 + 6, Math.min(screenW - w / 2 - 6, tipX));
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, x - w / 2, y - h, w, h, h / 2);
  ctx.fill();
  const tx = Math.max(x - w / 2 + 12, Math.min(x + w / 2 - 12, tipX));
  ctx.beginPath();
  ctx.moveTo(tx - 5, y - 1);
  ctx.lineTo(tx + 5, y - 1);
  ctx.lineTo(tx, y + 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 1;
  roundRect(ctx, x - w / 2, y - h, w, h, h / 2);
  ctx.stroke();
  ctx.fillStyle = '#1b1e24';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - h / 2 + 1);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------
//  비
// ---------------------------------------------------------------------

function drawRain(ctx: CanvasRenderingContext2D, v: View, s: SceneState): void {
  if (s.rain <= 0) return;
  const n = Math.floor(90 * s.rain);
  ctx.strokeStyle = 'rgba(200,220,240,0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  const slant = 4 + Math.min(10, s.trainV * 0.6);
  for (let i = 0; i < n; i++) {
    const x = ((hash2(i, 1) * v.W * 1.2 - s.time * 60 - s.odometer * 2) % (v.W * 1.2) + v.W * 1.2) % (v.W * 1.2);
    const y = ((hash2(i, 2) * v.H + s.time * 700) % v.H + v.H) % v.H;
    ctx.moveTo(x, y);
    ctx.lineTo(x - slant, y + 14);
  }
  ctx.stroke();
}

export function drawScene(ctx: CanvasRenderingContext2D, v: View, s: SceneState): void {
  drawSky(ctx, v, s);
  drawParallax(ctx, v, s);
  drawTrack(ctx, v, s);
  drawStationBack(ctx, v, s);
  drawTrain(ctx, v, s);
  drawPlatformFront(ctx, v, s);
  drawPeople(ctx, v, s);
  drawRain(ctx, v, s);
}
