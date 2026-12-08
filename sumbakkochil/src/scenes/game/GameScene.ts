// ─────────────────────────────────────────────────────────────
// 게임 한 판: 배치(5초) → 칠하기(30초) → (Phase 2: 술래) → 판정 → 결과
// ─────────────────────────────────────────────────────────────
import { sfx } from '../../audio/sfx';
import type { StageDef } from '../../data/stages';
import { judgeCamouflage, type JudgeResult } from '../../game/camouflage';
import {
  BOX_H, BOX_W, drawFace, POSES, renderJellyBase, renderOutline, type Pose,
} from '../../render/character';
import { box, circle, clamp, easeOutBack, text, type Ctx } from '../../render/draw';
import { iconCheck } from '../../render/icons';
import { buildJudgeInput, JUDGE_MARGIN_MAP } from '../../render/judgeBuffers';
import { MAP_H, MAP_NAMES, MAP_W, renderMap } from '../../render/maps';
import { C, OUTLINE } from '../../render/theme';
import { getSave, recordScore } from '../../storage/storage';
import { Button, ButtonGroup, pill, type Pt } from '../../ui/button';
import { drawStageChip, drawTimer } from '../../ui/hud';
import { Iris } from '../../ui/transition';
import type { Scene, SceneHost } from '../scene';
import { TitleScene } from '../TitleScene';
import { PaintStudio } from './PaintStudio';
import { ResultView } from './ResultView';

type Phase = 'place' | 'paint' | 'judging' | 'result';

/** 배치 가능한 캐릭터 박스 좌상단 범위 (판정 여유 + 버튼 피하기) */
const PLACE = {
  minX: JUDGE_MARGIN_MAP,
  maxX: MAP_W - BOX_W - JUDGE_MARGIN_MAP,
  minY: 190,
  maxY: MAP_H - BOX_H - 230,
};

export class GameScene implements Scene {
  private phase: Phase = 'place';
  private timeLeft: number;
  private t = 0;
  private phaseT = 0;
  private iris = new Iris();

  private map: HTMLCanvasElement;
  private mapData: ImageData;
  private pose: Pose = POSES.stand;
  private charX = (MAP_W - BOX_W) / 2;
  private charY = 860;
  private jelly: HTMLCanvasElement;
  private outline: HTMLCanvasElement;

  // 배치
  private dragId: number | null = null;
  private dragOffset: Pt = { x: 0, y: 0 };
  private landT = 9;
  private placeButtons = new ButtonGroup();

  private studio: PaintStudio | null = null;
  private result: JudgeResult | null = null;
  private resultView: ResultView | null = null;
  private isBest = false;
  private lastTick = -1;

  constructor(private host: SceneHost, private stage: StageDef) {
    this.map = renderMap(stage.mapId, stage.detail, stage.seed);
    this.mapData = this.map.getContext('2d')!.getImageData(0, 0, MAP_W, MAP_H);
    this.jelly = renderJellyBase(this.pose, 2);
    this.outline = renderOutline(this.pose, 2, 6, 10);
    this.timeLeft = stage.placeTime;
    this.placeButtons.add(new Button(220, 1760, 640, 124, '여기 숨을래!', () => this.toPaint(), {
      fill: C.mint, icon: iconCheck, iconSize: 64, size: 52, radius: 36,
    }));
  }

  private get title() {
    return `${MAP_NAMES[this.stage.mapId]} ${this.stage.index} · ${this.stage.name}`;
  }

  // ════════════════ 단계 전환 ════════════════

  private toPaint() {
    if (this.phase !== 'place' || this.iris.active) return;
    this.dragId = null;
    sfx.whoosh();
    this.iris.start(() => {
      this.phase = 'paint';
      this.phaseT = 0;
      this.timeLeft = this.stage.paintTime;
      this.studio = new PaintStudio({
        map: this.map, mapData: this.mapData, stage: this.stage, pose: this.pose,
        charX: this.charX, charY: this.charY, pixelScale: () => this.host.pixelScale(),
        onFinish: () => this.toJudging(),
      });
    }, this.charX + BOX_W / 2, this.charY + BOX_H / 2);
  }

  private toJudging() {
    if (this.phase !== 'paint' || !this.studio) return;
    const st = this.studio;
    st.cancelAll();
    this.phase = 'judging';
    this.phaseT = 0;
    // 판정은 칠하기 종료 시 딱 한 번 (Phase 2 술래 단계는 이 캐시된 점수를 사용)
    this.result = judgeCamouflage(buildJudgeInput(this.map, this.pose, this.charX, this.charY, st.paint));
    void recordScore(this.stage.id, this.result.score).then((b) => { this.isBest = b; });
  }

  private toResult() {
    sfx.whoosh();
    this.iris.start(() => {
      this.phase = 'result';
      this.phaseT = 0;
      this.resultView = new ResultView({
        stage: this.stage, stageTitle: this.title, pose: this.pose,
        charX: this.charX, charY: this.charY, charImg: this.studio!.composed(), result: this.result!,
        isBest: () => this.isBest, best: () => getSave().best[this.stage.id],
        pixelScale: this.host.pixelScale(),
        onRetry: () => this.leave(() => new GameScene(this.host, this.stage)),
        onHome: () => this.leave(() => new TitleScene(this.host)),
      });
    });
  }

  private leave(make: () => Scene) {
    this.iris.start(() => this.host.go(make()));
  }

  // ════════════════ 입력 ════════════════

  pointerDown(p: Pt, id: number) {
    if (this.iris.active) return;
    if (this.phase === 'place') {
      if (this.placeButtons.down(p, id) || this.dragId !== null) return;
      const inBox = p.x >= this.charX - 20 && p.x <= this.charX + BOX_W + 20 && p.y >= this.charY - 20 && p.y <= this.charY + BOX_H + 20;
      // 빈 곳을 누르면 그 자리로 폴짝 → 그대로 끌기
      if (!inBox) this.moveCharTo(p.x - BOX_W / 2, p.y - BOX_H * 0.55);
      this.dragId = id;
      this.dragOffset = { x: p.x - this.charX, y: p.y - this.charY };
      sfx.lift();
    } else if (this.phase === 'paint') this.studio?.down(p, id);
    else if (this.phase === 'result') this.resultView?.down(p, id);
  }

  pointerMove(p: Pt, pts: Pt[], id: number) {
    if (this.phase === 'place') {
      this.placeButtons.move(p, id);
      if (id === this.dragId) this.moveCharTo(p.x - this.dragOffset.x, p.y - this.dragOffset.y);
    } else if (this.phase === 'paint') this.studio?.move(p, pts, id);
    else if (this.phase === 'result') this.resultView?.move(p, id);
  }

  pointerUp(p: Pt, id: number) {
    if (this.phase === 'place') {
      this.placeButtons.up(p, id);
      if (id === this.dragId) {
        this.dragId = null;
        this.landT = 0;
        sfx.plop();
      }
    } else if (this.phase === 'paint') this.studio?.up(p, id);
    else if (this.phase === 'result') this.resultView?.up(p, id);
  }

  private moveCharTo(x: number, y: number) {
    this.charX = clamp(x, PLACE.minX, PLACE.maxX);
    this.charY = clamp(y, PLACE.minY, PLACE.maxY);
  }

  // ════════════════ 업데이트 ════════════════

  update(dt: number) {
    this.t += dt;
    this.phaseT += dt;
    this.landT += dt;
    this.iris.update(dt);
    if ((this.phase === 'place' || this.phase === 'paint') && !this.iris.active) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      const sec = Math.ceil(this.timeLeft);
      if (sec <= 5 && sec !== this.lastTick && sec > 0) { this.lastTick = sec; sfx.tick(); }
      if (this.timeLeft <= 0) {
        if (this.phase === 'place') this.toPaint();
        else this.toJudging();
      }
    }
    if (this.phase === 'paint' || this.phase === 'judging') this.studio?.update(dt);
    if (this.phase === 'judging') {
      if (Math.floor(this.phaseT / 0.11) !== Math.floor((this.phaseT - dt) / 0.11)) sfx.drum(Math.floor(this.phaseT / 0.11));
      if (this.phaseT > 1.4 && !this.iris.active) this.toResult();
    }
    if (this.phase === 'result') this.resultView?.update(dt);
  }

  // ════════════════ 그리기 ════════════════

  render(ctx: Ctx) {
    if (this.phase === 'place') this.renderPlace(ctx);
    else if (this.phase === 'paint') this.renderPaint(ctx);
    else if (this.phase === 'judging') this.renderJudging(ctx);
    else this.resultView?.render(ctx);
    this.iris.draw(ctx);
  }

  private renderPlace(ctx: Ctx) {
    ctx.drawImage(this.map, 0, 0);
    const dragging = this.dragId !== null;
    const x = this.charX, y = this.charY;
    // 그림자
    ctx.fillStyle = 'rgba(42,35,64,0.28)';
    ctx.beginPath();
    ctx.ellipse(x + BOX_W / 2, y + BOX_H - 4, dragging ? 72 : 92, dragging ? 14 : 18, 0, 0, Math.PI * 2);
    ctx.fill();
    // 들어올림 / 착지 찌그러짐 / 숨쉬기
    let sx = 1, sy = 1, lift = 0;
    if (dragging) { lift = -34; sx = 0.94; sy = 1.06; }
    else if (this.landT < 0.4) {
      const k = this.landT / 0.4;
      const w = Math.sin(k * Math.PI * 3) * (1 - k) * 0.16;
      sx = 1 + w; sy = 1 - w;
    } else {
      const b = Math.sin(this.t * 3.2) * 0.018;
      sx = 1 - b; sy = 1 + b;
    }
    ctx.save();
    ctx.translate(x + BOX_W / 2, y + BOX_H);
    ctx.scale(sx, sy);
    ctx.translate(-BOX_W / 2, -BOX_H + lift);
    ctx.drawImage(this.outline, -10, -10, BOX_W + 20, BOX_H + 20);
    ctx.drawImage(this.jelly, 0, 0, BOX_W, BOX_H);
    drawFace(ctx, this.pose, this.t, dragging ? 'lift' : 'idle');
    ctx.restore();

    drawStageChip(ctx, this.title, '숨을 곳 고르기', C.lemon);
    drawTimer(ctx, this.timeLeft, this.stage.placeTime, this.t);
    pill(ctx, '말랑이를 끌어서 숨을 곳에 놓아요', 540, 232, 32);
    this.placeButtons.draw(ctx);
  }

  private renderPaint(ctx: Ctx) {
    this.studio!.render(ctx);
    drawStageChip(ctx, this.title, '몸에 칠하기', C.pink);
    drawTimer(ctx, this.timeLeft, this.stage.paintTime, this.t);
    // 시작 배너
    if (this.phaseT < 1.5) {
      const a = this.phaseT < 0.35 ? easeOutBack(this.phaseT / 0.35) : 1;
      const out = clamp((this.phaseT - 1.15) / 0.35, 0, 1);
      ctx.save();
      ctx.globalAlpha = 1 - out;
      ctx.translate(540, 760 - (1 - a) * 200);
      ctx.rotate(-0.04);
      box(ctx, -330, -70 + 10, 660, 140, 40, OUTLINE, null);
      box(ctx, -330, -70, 660, 140, 40, C.lemon, OUTLINE, 7);
      text(ctx, '칠하기 시작!', 0, 4, { size: 76, weight: 900, color: C.ink });
      ctx.restore();
    }
  }

  private renderJudging(ctx: Ctx) {
    this.studio!.render(ctx, false);
    ctx.fillStyle = 'rgba(29,23,48,0.72)';
    ctx.fillRect(0, 0, 1080, 1920);
    // 돋보기가 좌우로 훑음
    const sx = 540 + Math.sin(this.phaseT * 6) * 160;
    ctx.save();
    ctx.translate(sx, 720);
    ctx.rotate(0.5);
    ctx.lineCap = 'round';
    ctx.lineWidth = 26; ctx.strokeStyle = OUTLINE;
    ctx.beginPath(); ctx.moveTo(0, 90); ctx.lineTo(0, 200); ctx.stroke();
    ctx.lineWidth = 16; ctx.strokeStyle = C.tangerine;
    ctx.beginPath(); ctx.moveTo(0, 96); ctx.lineTo(0, 194); ctx.stroke();
    circle(ctx, 0, 0, 92, 'rgba(201,234,255,0.35)', OUTLINE, 14);
    circle(ctx, 0, 0, 92, null, C.white, 5);
    ctx.restore();
    const dots = '.'.repeat(1 + (Math.floor(this.phaseT * 6) % 3));
    text(ctx, `두구두구${dots}`, 540, 1010, { size: 96, weight: 900, color: C.white, stroke: OUTLINE, strokeW: 14, drop: 8 });
    text(ctx, '술래가 위장 실력을 채점 중', 540, 1110, { size: 40, weight: 800, color: C.lemonLight });
  }
}
