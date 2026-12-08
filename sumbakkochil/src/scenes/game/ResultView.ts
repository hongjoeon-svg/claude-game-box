// ─────────────────────────────────────────────────────────────
// 결과 화면: "술래 카메라" 폴라로이드 + 도장 + 점수/별 + 항목별 막대
// 사진을 꾹 누르면 숨은 위치(외곽선)와 가장 티 났던 부위(히트맵)를 보여줌
// ─────────────────────────────────────────────────────────────
import { sfx } from '../../audio/sfx';
import type { StageDef } from '../../data/stages';
import { starsForScore, type JudgeResult } from '../../game/camouflage';
import { BOX_H, BOX_W, renderOutline, type Pose } from '../../render/character';
import {
  box, clamp, easeOutBack, easeOutCubic, makeCanvas, measure, rrPath, star, text, type Ctx,
} from '../../render/draw';
import { iconHome, iconRetry } from '../../render/icons';
import { JUDGE_MARGIN, JUDGE_SCALE } from '../../render/judgeBuffers';
import { drawMap, MAP_H, MAP_W } from '../../render/maps';
import { C, OUTLINE } from '../../render/theme';
import { Button, ButtonGroup, type Pt } from '../../ui/button';

export interface ResultEnv {
  stage: StageDef;
  stageTitle: string;
  pose: Pose;
  charX: number;
  charY: number;
  charImg: HTMLCanvasElement;
  result: JudgeResult;
  isBest: () => boolean;
  best: () => number | undefined;
  pixelScale: number;
  onRetry: () => void;
  onHome: () => void;
}

/** 점수대별 도장 문구와 색 */
function stampFor(score: number): { label: string; color: string } {
  if (score >= 85) return { label: '완벽 위장', color: '#22a37f' };
  if (score >= 65) return { label: '거의 투명', color: '#2f8fd8' };
  if (score >= 40) return { label: '살짝 수상', color: '#e08a00' };
  return { label: '바로 들킴', color: '#e0344d' };
}

/** 술래의 한 줄평 (B급 감성) */
function commentFor(score: number, painted: number): string {
  if (painted < 0.5) return '하얗게 빛나는 게 다 보이는데요…?';
  if (score >= 90) return '…여기 아무도 없는데? (있음)';
  if (score >= 75) return '방금 과자 봉지가 숨 쉰 것 같은데…';
  if (score >= 55) return '음… 저 진열대 좀 수상한데?';
  if (score >= 35) return '어… 저 과자 봉지 사람인데요?';
  return '색이 완전 딴판이에요. 스포이드 써 봐요!';
}

export class ResultView {
  private t = 0;
  private stars: number;
  private photo: HTMLCanvasElement;
  private reveal: HTMLCanvasElement;
  private photoRect: { x: number; y: number; w: number; h: number };
  private holding = false;
  private holdId: number | null = null;
  private buttons = new ButtonGroup();
  private stampPlayed = false;
  private fanfarePlayed = false;
  private lastCount = -1;
  private confetti: { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; c: string }[] = [];

  constructor(private env: ResultEnv) {
    this.stars = starsForScore(env.result.score);
    const pw = 600;
    const cw = BOX_W + 280;
    const ch = BOX_H + 230;
    const ph = Math.round((ch / cw) * pw);
    this.photoRect = { x: 540 - pw / 2, y: 238, w: pw, h: ph };

    // 사진: 캐릭터 주변을 잘라 외곽선 없이 합성 (술래가 보는 그대로)
    const cx = clamp(env.charX + BOX_W / 2 - cw / 2, 0, MAP_W - cw);
    const cy = clamp(env.charY + BOX_H / 2 - ch / 2, 0, MAP_H - ch);
    const k = (pw / cw) * env.pixelScale;
    const [p, pctx] = makeCanvas(cw * k, ch * k);
    pctx.scale(k, k);
    pctx.translate(-cx, -cy);
    drawMap(pctx, env.stage.mapId, env.stage.detail, env.stage.seed);
    pctx.drawImage(env.charImg, env.charX, env.charY, BOX_W, BOX_H);
    this.photo = p;

    // 정답 공개 레이어: 히트맵(티 나는 곳 빨갛게) + 외곽선
    const [r, rctx] = makeCanvas(cw * k, ch * k);
    rctx.scale(k, k);
    rctx.translate(-cx, -cy);
    const res = env.result;
    const [hm, hctx] = makeCanvas(res.width, res.height);
    const img = hctx.createImageData(res.width, res.height);
    for (let i = 0; i < res.heat.length; i++) {
      const h = res.heat[i];
      if (h < 0.12) continue;
      img.data[i * 4] = 255;
      img.data[i * 4 + 1] = Math.round(210 * (1 - h));
      img.data[i * 4 + 2] = 40;
      img.data[i * 4 + 3] = Math.round(70 + 170 * h);
    }
    hctx.putImageData(img, 0, 0);
    const S = JUDGE_SCALE, M = JUDGE_MARGIN;
    rctx.imageSmoothingEnabled = true;
    rctx.drawImage(hm, env.charX - M / S, env.charY - M / S, res.width / S, res.height / S);
    const pad = 10;
    rctx.drawImage(renderOutline(env.pose, 2, 5, pad, C.white), env.charX - pad, env.charY - pad, BOX_W + pad * 2, BOX_H + pad * 2);
    rctx.drawImage(renderOutline(env.pose, 2, 2.5, pad, OUTLINE), env.charX - pad, env.charY - pad, BOX_W + pad * 2, BOX_H + pad * 2);
    this.reveal = r;

    this.buttons.add(new Button(40, 1774, 680, 120, '다시하기', env.onRetry, {
      fill: C.lemon, icon: iconRetry, iconSize: 60, size: 50, radius: 34,
    }));
    this.buttons.add(new Button(760, 1774, 280, 120, '', env.onHome, {
      fill: C.white, icon: iconHome, iconSize: 64, radius: 34,
    }));
  }

  down(p: Pt, id: number) {
    if (this.buttons.down(p, id)) return;
    const r = this.photoRect;
    if (p.x >= r.x - 30 && p.x <= r.x + r.w + 30 && p.y >= r.y - 30 && p.y <= r.y + r.h + 110) {
      this.holding = true;
      this.holdId = id;
      sfx.tap();
    }
  }
  move(p: Pt, id: number) { this.buttons.move(p, id); }
  up(p: Pt, id: number) {
    this.buttons.up(p, id);
    if (id === this.holdId) { this.holding = false; this.holdId = null; }
  }

  update(dt: number) {
    this.t += dt;
    const res = this.env.result;
    // 점수 카운트업 소리
    const shown = Math.round(res.score * easeOutCubic(clamp((this.t - 0.3) / 1.1, 0, 1)));
    if (shown !== this.lastCount && this.t > 0.3 && this.t < 1.5) { sfx.count(); this.lastCount = shown; }
    if (!this.stampPlayed && this.t > 1.55) { this.stampPlayed = true; sfx.stamp(); }
    if (!this.fanfarePlayed && this.t > 1.9) {
      this.fanfarePlayed = true;
      sfx.fanfare(this.stars);
      if (this.stars >= 2) this.burst();
    }
    for (const c of this.confetti) {
      c.vy += 900 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
    }
    this.confetti = this.confetti.filter((c) => c.y < 2000);
  }

  private burst() {
    const cols = [C.strawberry, C.mint, C.lemon, C.sky, C.grape, C.tangerine];
    for (let i = 0; i < 90; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const v = 900 + Math.random() * 900;
      this.confetti.push({
        x: 540 + (Math.random() - 0.5) * 300, y: 1300, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        r: 10 + Math.random() * 12, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
        c: cols[i % cols.length],
      });
    }
  }

  render(ctx: Ctx) {
    const res = this.env.result;
    // 배경: 종이 + 사선 줄무늬
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, 1080, 1920);
    ctx.save();
    ctx.strokeStyle = C.pinkLight;
    ctx.lineWidth = 34;
    for (let i = -1920; i < 1080; i += 110) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 1920, 1920); ctx.stroke();
    }
    ctx.restore();

    // 상단 칩
    text(ctx, '술래 카메라 찰칵!', 540, 82, { size: 40, weight: 900, color: C.ink });
    text(ctx, this.env.stageTitle, 540, 132, { size: 28, weight: 700, color: C.mute });

    this.drawPolaroid(ctx);

    // 점수
    const sIn = clamp((this.t - 0.3) / 1.1, 0, 1);
    const shown = Math.round(res.score * easeOutCubic(sIn));
    const sy = 1258;
    text(ctx, String(shown), 360, sy, { size: 180, weight: 900, color: C.white, stroke: OUTLINE, strokeW: 20, drop: 12, align: 'right' });
    text(ctx, '점', 380, sy + 36, { size: 60, weight: 900, align: 'left' });
    for (let i = 0; i < 3; i++) {
      const a = clamp((this.t - 1.9 - i * 0.18) / 0.35, 0, 1);
      const on = i < this.stars && a > 0;
      const s = on ? easeOutBack(a) : 1;
      const cx = 600 + i * 150, cy = sy - (i === 1 ? 18 : 0);
      star(ctx, cx, cy + 8, 62, OUTLINE, 0);
      star(ctx, cx, cy, 62 * (on ? s : 1), on ? C.lemon : '#ebe4f5', 8);
    }

    // 술래 말풍선
    if (this.t > 2.1) {
      const a = clamp((this.t - 2.1) / 0.25, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(0, (1 - a) * 20);
      this.drawSeekerBubble(ctx, commentFor(res.score, res.paintedRatio), 1418);
      ctx.restore();
    }

    // 항목별 막대
    const bars: [string, number, string][] = [
      ['색 맞춤', res.colorScore, C.strawberry],
      ['윤곽 숨김', res.edgeScore, C.sky],
      ['칠한 면적', res.paintedRatio, C.mint],
    ];
    bars.forEach(([label, v, col], i) => {
      const y = 1540 + i * 70;
      text(ctx, label, 64, y, { size: 32, weight: 900, align: 'left' });
      box(ctx, 250, y - 22, 650, 44, 22, C.white, OUTLINE, 5);
      const fw = 640 * v * easeOutCubic(clamp((this.t - 0.4 - i * 0.12) / 0.9, 0, 1));
      if (fw > 10) {
        ctx.save();
        rrPath(ctx, 255, y - 17, fw, 34, 17);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillRect(255, y - 14, fw, 8);
        ctx.restore();
      }
      text(ctx, String(Math.round(v * 100)), 1016, y + 2, { size: 34, weight: 900, align: 'right' });
    });

    this.buttons.draw(ctx);
    const best = this.env.best();
    if (best !== undefined) {
      text(ctx, this.env.isBest() ? `최고 기록 갱신! ${best}점` : `최고 기록 ${best}점`, 540, 1742,
        { size: 28, weight: 900, color: this.env.isBest() ? C.strawberry : C.mute });
    }

    for (const c of this.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.c;
      ctx.fillRect(-c.r / 2, -c.r / 4, c.r, c.r / 2);
      ctx.restore();
    }
  }

  private drawPolaroid(ctx: Ctx) {
    const r = this.photoRect;
    const inA = easeOutBack(clamp(this.t / 0.45, 0, 1));
    ctx.save();
    ctx.translate(540, r.y + r.h / 2);
    ctx.rotate(-0.04 * inA);
    ctx.scale(0.85 + 0.15 * inA, 0.85 + 0.15 * inA);
    ctx.translate(-540, -(r.y + r.h / 2));
    const fx = r.x - 24, fy = r.y - 24, fw = r.w + 48, fh = r.h + 128;
    box(ctx, fx + 8, fy + 14, fw, fh, 14, 'rgba(42,35,64,0.25)', null);
    box(ctx, fx, fy, fw, fh, 14, C.white, OUTLINE, 6);
    ctx.drawImage(this.photo, r.x, r.y, r.w, r.h);
    if (this.holding) ctx.drawImage(this.reveal, r.x, r.y, r.w, r.h);
    ctx.lineWidth = 4; ctx.strokeStyle = OUTLINE;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    text(ctx, this.holding ? '빨간 곳이 티 났던 부위!' : '사진을 꾹 누르면 정답 공개', 540, r.y + r.h + 54,
      { size: 32, weight: 800, color: this.holding ? C.coral : C.mute });
    // 마스킹 테이프
    ctx.save();
    ctx.translate(540, fy + 4);
    ctx.rotate(0.05);
    ctx.fillStyle = 'rgba(255,216,77,0.82)';
    ctx.fillRect(-90, -24, 180, 48);
    ctx.restore();

    // 도장
    if (this.t > 1.5) {
      const st = stampFor(this.env.result.score);
      const a = clamp((this.t - 1.5) / 0.18, 0, 1);
      const sc = 2.4 - 1.4 * easeOutCubic(a);
      ctx.save();
      ctx.translate(r.x + r.w - 130, r.y + r.h - 90);
      ctx.rotate(-0.22);
      ctx.scale(sc, sc);
      ctx.globalAlpha = 0.92 * a;
      ctx.lineWidth = 8;
      ctx.strokeStyle = st.color;
      rrPath(ctx, -150, -58, 300, 116, 18);
      ctx.stroke();
      ctx.lineWidth = 3;
      rrPath(ctx, -138, -46, 276, 92, 12);
      ctx.stroke();
      text(ctx, st.label, 0, 4, { size: 60, weight: 900, color: st.color });
      ctx.restore();
    }
    ctx.restore();
  }

  /** 손전등 든 술래 얼굴 + 말풍선 */
  private drawSeekerBubble(ctx: Ctx, msg: string, y: number) {
    // 술래 얼굴
    const fx = 104;
    box(ctx, fx - 48, y - 40 + 6, 96, 96, 48, OUTLINE, null);
    box(ctx, fx - 48, y - 40, 96, 96, 48, C.peachLight, OUTLINE, 6);
    box(ctx, fx - 54, y - 52, 108, 34, 14, C.sky, OUTLINE, 6); // 모자
    ctx.fillStyle = OUTLINE;
    ctx.beginPath(); ctx.arc(fx - 16, y + 6, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(fx + 16, y + 6, 6, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = OUTLINE;
    ctx.beginPath(); ctx.moveTo(fx - 10, y + 30); ctx.lineTo(fx + 10, y + 30); ctx.stroke();
    // 말풍선
    const w = Math.min(820, measure(ctx, msg, 34) + 70);
    const bx = 182, by = y - 38, bh = 84;
    ctx.beginPath();
    ctx.moveTo(bx + 4, by + 30);
    ctx.lineTo(bx - 24, by + 46);
    ctx.lineTo(bx + 6, by + 54);
    ctx.closePath();
    ctx.fillStyle = C.white; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = OUTLINE; ctx.lineJoin = 'round'; ctx.stroke();
    box(ctx, bx, by, w, bh, 30, C.white, OUTLINE, 6);
    ctx.fillStyle = C.white;
    ctx.fillRect(bx - 2, by + 33, 12, 18);
    text(ctx, msg, bx + w / 2, by + bh / 2 + 2, { size: 34, weight: 800 });
  }
}
