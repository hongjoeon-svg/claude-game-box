// 채보 편집 모드.
//  - 음악을 틀어 놓고 탭하면 그 순간(오디오 시간 기준)을 그리드에 맞춰 노트로 기록. 오래 누르면 hold.
//  - 멈춘 상태에서 타임라인을 끌어 이동, 노트를 탭해 선택 → 삭제/종류/이동/길이.
//  - 설정(BPM·오프셋·음원), 탭으로 BPM·오프셋 측정, JSON 복사/저장/붙여넣기, 테스트 플레이.
//  - 변경할 때마다 자동 임시저장.
// PC에서는 키보드도 됨: Space 재생/정지, R 녹음, F/J 탭, Z 되돌리기, Delete 삭제, ↑↓ 이동, ←→ 노트 이동

import Phaser from 'phaser';
import { SongPlayer } from '../audio/SongPlayer';
import { BUNDLED_MUSIC, PRESET_NAMES } from '../audio/music';
import { pluck } from '../audio/synth';
import { COLORS, GAME_H, GAME_W } from '../config';
import { deleteDraft, draftIds, loadDraft, saveDraft } from '../editor/drafts';
import { EditorModel, GRIDS, GRID_LABEL, gridStep, snapBeat, type Grid } from '../editor/EditorModel';
import { haptics } from '../platform/haptics';
import { safeInsets } from '../platform/safeArea';
import { eventPerfTime } from '../platform/tapInput';
import { beatToSec, cloneChart, judgePoints, newChart, parseChart, secToBeat, serializeChart, type Chart, type ChartNote } from '../rhythm/chart';
import { CHART_ENTRIES } from '../rhythm/charts';
import { fitTempo, MIN_TEMPO_TAPS } from '../rhythm/tempo';
import { clock, debugInfo, engine, taps } from '../services';
import { copyText, downloadText, el, field, isPanelOpen, openPanel } from '../ui/domPanel';
import { button, setButtonLabel, setupCamera, text, toast, toDesign } from '../ui/ui';
import type { StageData } from './RhythmStageScene';
import { VIEW_LABELS, VIEW_NAMES } from '../stage/views';

type Mode = 'stopped' | 'playing' | 'recording' | 'tempo';

const RATES = [1, 0.75, 0.5];
const ZOOMS = [40, 60, 90, 130];
const LANE_X = 220;
const PRE_ROLL_BEATS = 4;
const RECORD_KEYS = new Set(['KeyF', 'KeyJ', 'KeyD', 'KeyK']);

interface Session {
  chart: Chart;
  sourceId: string | null;
  cursorBeat: number;
  grid: Grid;
  rate: number;
  ppb: number;
  overwrite: boolean;
}

/** 테스트 플레이 다녀와도 이어서 편집하도록 씬 밖에 보관 */
let session: Session | null = null;

export class EditorScene extends Phaser.Scene {
  private player!: SongPlayer;
  private model: EditorModel | null = null;
  private sourceId: string | null = null;
  private mode: Mode = 'stopped';
  private cursorBeat = 0;
  private grid: Grid = 4;
  private rate = 1;
  private ppb = 60;
  private overwrite = true;
  private selected: ChartNote | null = null;
  private passStart = 0;
  private recordedCount = 0;
  private pending = new Map<number, { note: ChartNote; raw: number }>();
  private tempoTaps: number[] = [];
  private saveTimer = 0;
  private musicError: string | null = null;
  private musicKey = '';
  private flashAt = -1e9;

  // 레이아웃 (safe area 반영)
  private tlTop = 0;
  private tlBottom = 0;
  private playY = 0;

  // UI
  private ui!: Phaser.GameObjects.Container;
  private g!: Phaser.GameObjects.Graphics;
  private barLabels: Phaser.GameObjects.Text[] = [];
  private titleText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private btnPlay!: Phaser.GameObjects.Container;
  private btnRec!: Phaser.GameObjects.Container;
  private btnRate!: Phaser.GameObjects.Container;
  private btnGrid!: Phaser.GameObjects.Container;
  private btnZoom!: Phaser.GameObjects.Container;
  private rowB!: Phaser.GameObjects.Container;
  private rowSel!: Phaser.GameObjects.Container;
  private btnLen!: Phaser.GameObjects.Container;
  private drag: { y: number; beat: number; moved: boolean } | null = null;

  constructor() {
    super('Editor');
  }

  create(): void {
    setupCamera(this);
    debugInfo.scene = 'Editor';
    this.player = new SongPlayer(engine, clock);
    this.model = null;
    this.mode = 'stopped';
    const ins = safeInsets(this.game.canvas);
    const rowC = GAME_H - ins.bottom - 40;
    this.tlTop = ins.top + 78;
    this.tlBottom = rowC - 58 * 2 - 36;
    this.playY = this.tlBottom - 80;

    const offTap = taps().on((perf, x, y, id) => this.onTap(perf, x, y, id));
    const offRel = taps().onRelease((perf, id) => this.onRelease(perf, id));
    const onKey = (e: KeyboardEvent) => this.onKey(e);
    const onKeyUp = (e: KeyboardEvent) => {
      if (RECORD_KEYS.has(e.code)) this.onRelease(eventPerfTime(e), -e.keyCode);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offTap();
      offRel();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      this.player.stop();
      this.flushSave();
      this.storeSession();
    });

    this.bindTimelineInput();
    const ob = (window as unknown as { __ob?: Record<string, unknown> }).__ob;
    if (ob) ob.editor = this; // 자동 테스트용

    if (session) void this.openChart(session.chart, session.sourceId, session);
    else void this.showPicker();
  }

  // ───────────────────────── 채보 목록 ─────────────────────────
  private async showPicker(): Promise<void> {
    this.flushSave();
    this.player.stop();
    this.model = null;
    session = null;
    this.ui?.destroy(true);
    this.ui = this.add.container(0, 0);
    const cx = GAME_W / 2;
    this.ui.add(text(this, cx, this.tlTop - 30, '채보 편집', 28));
    this.ui.add(text(this, cx, this.tlTop + 8, '편집할 채보를 고르세요', 14, { color: COLORS.sub, bold: false }));

    const drafts = await draftIds();
    // 위: 새 채보 / JSON (자동 테스트가 PICKER_NEW 위치를 쓴다), 가운데: 채보 목록, 아래: 메뉴로
    const top = this.tlTop + 66;
    this.ui.add(
      button(this, cx - 81, top, 156, 50, '+ 새 채보', () => {
        let n = 1;
        const used = new Set([...CHART_ENTRIES.map((e) => e.chart?.id), ...drafts]);
        while (used.has(`stage-${n}`)) n++;
        void this.openChart(newChart(`stage-${n}`, `새 스테이지 ${n}`), null);
      }, { size: 15, fill: COLORS.accent }),
    );
    this.ui.add(button(this, cx + 81, top, 156, 50, 'JSON 붙여넣기', () => this.openImport(), { size: 15 }));
    let y = top + 64;
    const add = (label: string, fn: () => void) => {
      this.ui.add(button(this, cx, y, 330, 44, label, fn, { size: 14 }));
      y += 52;
    };
    for (const e of CHART_ENTRIES) {
      if (!e.chart) {
        this.ui.add(text(this, cx, y, `${e.file}: ${e.error}`, 12, { color: COLORS.accentCss, wrap: 330 }));
        y += 46;
        continue;
      }
      const c = e.chart;
      add(`${c.title}  ·  ${e.file}${drafts.includes(c.id) ? '  (임시저장)' : ''}`, () => void this.openEntry(c));
    }
    for (const id of drafts) {
      if (CHART_ENTRIES.some((e) => e.chart?.id === id)) continue;
      const d = await loadDraft(id);
      if (d) add(`${d.title}  ·  임시저장만 있음`, () => void this.openChart(d, null));
    }
    this.ui.add(button(this, cx, Math.max(y + 20, GAME_H - safeInsets(this.game.canvas).bottom - 50), 200, 48, '메뉴로', () => this.scene.start('Menu'), { size: 15 }));
  }

  private async openEntry(c: Chart): Promise<void> {
    const draft = await loadDraft(c.id);
    await this.openChart(draft ?? c, c.id);
    if (draft) toast(this, '임시저장본을 불러왔어요\n(설정 → 원본으로 되돌리기)', this.tlTop + 40);
  }

  private openImport(): void {
    openPanel('JSON 붙여넣어 열기', (body, close) => {
      const area = el('textarea', { placeholder: '{ "version": 1, ... }' });
      const err = el('div', { className: 'err' });
      body.append(area, err);
      body.append(
        el('div', { className: 'row' }, [
          el('button', { textContent: '닫기', onclick: close }),
          el('button', {
            className: 'primary',
            textContent: '열기',
            onclick: () => {
              try {
                const c = parseChart(JSON.parse(area.value));
                close();
                void this.openChart(c, null);
              } catch (e) {
                err.textContent = (e as Error).message;
              }
            },
          }),
        ]),
      );
    });
  }

  // ───────────────────────── 편집 화면 ─────────────────────────
  private async openChart(chart: Chart, sourceId: string | null, restore?: Session): Promise<void> {
    this.ui?.destroy(true);
    this.ui = this.add.container(0, 0);
    this.sourceId = sourceId;
    this.model = new EditorModel(chart);
    this.model.onChange = () => this.onModelChange();
    this.selected = null;
    this.mode = 'stopped';
    this.cursorBeat = restore?.cursorBeat ?? 0;
    this.grid = restore?.grid ?? 4;
    this.rate = restore?.rate ?? 1;
    this.ppb = restore?.ppb ?? 60;
    this.overwrite = restore?.overwrite ?? true;
    this.buildEditorUi();
    debugInfo.bpm = chart.bpm;
    await this.reloadMusic();
  }

  private async reloadMusic(): Promise<void> {
    if (!this.model) return;
    this.musicKey = this.musicKeyOf(this.model.chart);
    this.musicError = null;
    try {
      await this.player.load(this.model.chart);
    } catch (e) {
      this.musicError = (e as Error).message;
      toast(this, this.musicError, this.tlTop + 40, 3500);
    }
  }

  private buildEditorUi(): void {
    const cx = GAME_W / 2;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.ui.add(o);
      return o;
    };
    this.titleText = add(text(this, 16, this.tlTop - 52, '', 18, { origin: [0, 0.5] }));
    this.statusText = add(text(this, 16, this.tlTop - 24, '', 13, { origin: [0, 0.5], color: COLORS.sub, bold: false }));

    this.g = add(this.add.graphics());
    this.barLabels = [];
    for (let i = 0; i < 24; i++) this.barLabels.push(add(text(this, 10, 0, '', 11, { origin: [0, 0.5], color: '#8d97ad', bold: false })));
    this.hintText = add(text(this, cx + 20, this.tlTop + 60, '', 15, { color: COLORS.gold }).setDepth(5));

    const zone = add(this.add.zone(cx, (this.tlTop + this.tlBottom) / 2, GAME_W, this.tlBottom - this.tlTop).setInteractive());
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.mode === 'stopped' && !isPanelOpen()) this.drag = { y: p.worldY, beat: this.cursorBeat, moved: false };
    });

    const rowC = this.tlBottom + 36 + 58 * 2;
    const rowB = rowC - 58;
    const rowA = rowB - 58;
    const xs4 = [52, 145, 245, 338];
    const W = 86;
    const H = 48;
    const b = (x: number, y: number, label: string, fn: () => void, fill?: number, w = W) =>
      button(this, x, y, w, H, label, fn, { size: 14, fill });
    this.buildButtons(add, b, xs4, rowA, rowB, rowC);
  }

  /** 씬 입력 리스너는 create에서 한 번만 등록 (채보를 다시 열 때 중복 방지) */
  private bindTimelineInput(): void {
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown || !this.model) return;
      const dy = p.worldY - this.drag.y;
      if (Math.abs(dy) > 6) this.drag.moved = true;
      if (this.drag.moved) this.cursorBeat = Phaser.Math.Clamp(this.drag.beat + dy / this.ppb, 0, this.model.chart.lengthBeats);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!this.drag) return;
      if (!this.drag.moved) this.selectAt(p.worldX, p.worldY);
      this.drag = null;
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      if (this.mode === 'stopped' && this.model)
        this.cursorBeat = Phaser.Math.Clamp(this.cursorBeat - dy / this.ppb / 2, 0, this.model.chart.lengthBeats);
    });
  }

  private buildButtons(
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    b: (x: number, y: number, label: string, fn: () => void, fill?: number, w?: number) => Phaser.GameObjects.Container,
    xs4: number[],
    rowA: number,
    rowB: number,
    rowC: number,
  ): void {
    add(b(xs4[0], rowA, '⏮ 처음', () => this.toStart()));
    this.btnPlay = add(b(xs4[1], rowA, '▶ 재생', () => this.togglePlay()));
    this.btnRec = add(b(xs4[2], rowA, '● 녹음', () => this.toggleRecord(), COLORS.accent));
    add(b(xs4[3], rowA, '↶ 취소', () => this.undo()));

    this.rowB = add(this.add.container(0, 0));
    this.btnRate = b(xs4[0], rowB, '', () => this.cycleRate());
    this.btnGrid = b(xs4[1], rowB, '', () => this.cycleGrid());
    this.btnZoom = b(xs4[2], rowB, '', () => this.cycleZoom());
    this.rowB.add([this.btnRate, this.btnGrid, this.btnZoom, b(xs4[3], rowB, '+ 노트', () => this.addAtCursor())]);

    this.rowSel = add(this.add.container(0, 0).setVisible(false));
    const xs5 = [42, 118, 195, 272, 348];
    const w5 = 70;
    this.btnLen = b(xs5[4], rowB, '길이', () => this.withSel((n) => this.model?.cycleLength(n)), undefined, w5);
    this.rowSel.add([
      b(xs5[0], rowB, '삭제', () => this.withSel((n) => { this.model?.removeNote(n); this.selected = null; }), 0x8a2f2a, w5),
      b(xs5[1], rowB, '종류', () => this.withSel((n) => this.model?.cycleType(n)), undefined, w5),
      b(xs5[2], rowB, '◀ 앞', () => this.withSel((n) => this.model?.nudge(n, -gridStep(this.grid))), undefined, w5),
      b(xs5[3], rowB, '뒤 ▶', () => this.withSel((n) => this.model?.nudge(n, gridStep(this.grid))), undefined, w5),
      this.btnLen,
    ]);

    add(b(xs4[0], rowC, '⚙ 설정', () => this.openSettings()));
    add(b(xs4[1], rowC, 'JSON', () => this.openJson()));
    add(b(xs4[2], rowC, '▶ 테스트', () => this.testPlay()));
    add(b(xs4[3], rowC, '목록', () => void this.showPicker()));
    this.refreshButtons();
  }

  private refreshButtons(): void {
    if (!this.model) return;
    setButtonLabel(this.btnPlay, this.mode === 'stopped' ? '▶ 재생' : '⏹ 정지');
    setButtonLabel(this.btnRec, this.mode === 'recording' ? '⏹ 정지' : '● 녹음');
    setButtonLabel(this.btnRate, `속도 ${this.rate}x`);
    setButtonLabel(this.btnGrid, `그리드 ${GRID_LABEL[this.grid]}`);
    setButtonLabel(this.btnZoom, `줌 ${ZOOMS.indexOf(this.ppb) + 1}/${ZOOMS.length}`);
    const sel = this.selected;
    this.rowSel.setVisible(!!sel && this.mode === 'stopped');
    this.rowB.setVisible(!this.rowSel.visible);
    if (sel) setButtonLabel(this.btnLen, sel.type === 'hold' ? `길이 ${+(sel.len ?? 1).toFixed(2)}` : sel.type === 'double' ? `간격 ${+(sel.gap ?? 0.5).toFixed(2)}` : '길이 -');
  }

  private withSel(fn: (n: ChartNote) => void): void {
    if (this.selected && this.mode === 'stopped') fn(this.selected);
    this.refreshButtons();
  }

  // ───────────────────────── 재생 / 녹음 ─────────────────────────
  private currentBeat(): number {
    if (!this.model) return 0;
    if (this.mode === 'stopped') return this.cursorBeat;
    return secToBeat(this.model.chart, clock.now());
  }

  private startPlayback(record: boolean): void {
    if (!this.model) return;
    void engine.unlock();
    const c = this.model.chart;
    this.selected = null;
    const from = record ? this.cursorBeat - PRE_ROLL_BEATS : this.cursorBeat;
    const fromT = beatToSec(c, from);
    if (record) {
      this.model.beginPass(this.cursorBeat);
      this.passStart = this.cursorBeat;
      this.recordedCount = 0;
      this.player.setExtraEvents([]);
    } else {
      // 미리듣기: 노트 위치에서 "틱"
      this.player.setExtraEvents(
        judgePoints(c).filter((p) => p.kind === 'press').map((p) => ({ t: p.time, play: (w: number, o: AudioNode) => pluck(engine.ctx, o, w, p.part ? 1318.5 : 1568, 0.12, 0.06) })),
      );
    }
    this.player.play(fromT, this.rate, 0.25);
    this.mode = record ? 'recording' : 'playing';
    this.refreshButtons();
  }

  private stop(): void {
    if (!this.model || this.mode === 'stopped') return;
    const cur = this.currentBeat();
    const was = this.mode;
    this.player.stop();
    this.mode = 'stopped';
    this.pending.clear();
    if (was === 'recording') {
      const removed = this.model.endPass(Math.max(cur, this.passStart), this.overwrite);
      toast(this, `노트 ${this.recordedCount}개 녹음${removed ? ` · 예전 노트 ${removed}개 교체` : ''}`, this.tlTop + 40);
    }
    if (was === 'tempo') this.finishTempo();
    else this.cursorBeat = Phaser.Math.Clamp(cur, 0, this.model.chart.lengthBeats);
    this.refreshButtons();
  }

  private togglePlay(): void {
    if (this.mode === 'stopped') this.startPlayback(false);
    else this.stop();
  }

  private toggleRecord(): void {
    if (this.mode === 'stopped') this.startPlayback(true);
    else this.stop();
  }

  private toStart(): void {
    const playing = this.mode === 'playing';
    this.stop();
    this.cursorBeat = 0;
    if (playing) this.startPlayback(false);
  }

  private undo(): void {
    if (this.mode !== 'stopped' || !this.model) return;
    if (!this.model.undo()) toast(this, '되돌릴 게 없어요', this.tlTop + 40);
    this.selected = null;
    this.refreshButtons();
  }

  private cycleRate(): void {
    this.rate = RATES[(RATES.indexOf(this.rate) + 1) % RATES.length];
    if (this.mode !== 'stopped') toast(this, '다음 재생부터 적용돼요', this.tlTop + 40);
    this.refreshButtons();
  }

  private cycleGrid(): void {
    this.grid = GRIDS[(GRIDS.indexOf(this.grid) + 1) % GRIDS.length];
    this.refreshButtons();
  }

  private cycleZoom(): void {
    this.ppb = ZOOMS[(ZOOMS.indexOf(this.ppb) + 1) % ZOOMS.length];
    this.refreshButtons();
  }

  private addAtCursor(): void {
    if (!this.model || this.mode !== 'stopped') return;
    const beat = snapBeat(this.cursorBeat, this.grid || 4);
    const n = this.model.addNote(beat);
    if (n) this.selected = n;
    else toast(this, '이미 노트가 있거나 곡 범위 밖이에요', this.tlTop + 40);
    this.refreshButtons();
  }

  // ───────────────────────── 입력 ─────────────────────────
  private onTap(perf: number, clientX: number, clientY: number, id: number): void {
    if (isPanelOpen() || !this.model) return;
    const p = toDesign(this, clientX, clientY);
    if (p.y < this.tlTop - 10 || p.y > this.tlBottom) return; // 버튼 영역
    this.recordAt(perf, id);
  }

  /** 녹음·박자 측정 중의 탭 (터치·키보드 공용) */
  private recordAt(perf: number, id: number): void {
    if (!this.model) return;
    if (this.mode === 'recording') {
      clock.sample();
      const raw = secToBeat(this.model.chart, clock.songTimeAt(perf));
      const beat = snapBeat(raw, this.grid);
      if (beat < this.passStart - 1e-6) return; // 프리롤 중 탭은 무시
      const n = this.model.recordDown(beat);
      if (!n) return;
      this.pending.set(id, { note: n, raw });
      this.recordedCount++;
      this.feedback();
    } else if (this.mode === 'tempo') {
      clock.sample();
      this.tempoTaps.push(clock.songTimeAt(perf));
      this.feedback();
    }
  }

  private feedback(): void {
    pluck(engine.ctx, engine.sfx, engine.ctx.currentTime, 880, 0.12, 0.05);
    haptics.impact('light');
    this.flashAt = performance.now();
  }

  private onRelease(perf: number, id: number): void {
    const p = this.pending.get(id);
    if (!p || !this.model || this.mode !== 'recording') return;
    this.pending.delete(id);
    clock.sample();
    const held = secToBeat(this.model.chart, clock.songTimeAt(perf)) - p.raw;
    this.model.recordUp(p.note, held, this.grid);
  }

  private onKey(e: KeyboardEvent): void {
    if (isPanelOpen() || !this.model) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (RECORD_KEYS.has(e.code)) {
      if (!e.repeat) this.recordAt(eventPerfTime(e), -e.keyCode);
      return;
    }
    if (e.repeat && !e.code.startsWith('Arrow')) return;
    const step = gridStep(this.grid);
    switch (e.code) {
      case 'Space':
        e.preventDefault();
        this.togglePlay();
        break;
      case 'KeyR':
        this.toggleRecord();
        break;
      case 'KeyZ':
        this.undo();
        break;
      case 'Backspace':
      case 'Delete':
        this.withSel((n) => {
          this.model?.removeNote(n);
          this.selected = null;
        });
        break;
      case 'ArrowUp':
      case 'ArrowDown':
        if (this.mode === 'stopped') {
          const d = e.code === 'ArrowUp' ? step : -step;
          this.cursorBeat = Phaser.Math.Clamp(snapBeat(this.cursorBeat + d, this.grid || 4), 0, this.model.chart.lengthBeats);
        }
        e.preventDefault();
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        this.withSel((n) => this.model?.nudge(n, e.code === 'ArrowLeft' ? -step : step));
        e.preventDefault();
        break;
      case 'KeyN':
        this.addAtCursor();
        break;
    }
  }

  private yOf(beat: number, cur: number): number {
    return this.playY - (beat - cur) * this.ppb;
  }

  private selectAt(x: number, y: number): void {
    if (!this.model) return;
    const cur = this.cursorBeat;
    let best: ChartNote | null = null;
    let bestD = 22;
    for (const n of this.model.notes) {
      if (Math.abs(x - LANE_X) > 70) break;
      const y0 = this.yOf(n.beat, cur);
      let d = Math.abs(y - y0);
      if (n.type === 'hold') {
        const y1 = this.yOf(n.beat + (n.len ?? 1), cur);
        if (y <= y0 && y >= y1) d = Math.min(d, 6);
      }
      if (n.type === 'double') d = Math.min(d, Math.abs(y - this.yOf(n.beat + (n.gap ?? 0.5), cur)));
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    this.selected = best;
    if (best) this.cursorBeat = best.beat;
    this.refreshButtons();
  }

  // ───────────────────────── 화면 갱신 ─────────────────────────
  update(): void {
    clock.sample();
    if (!this.model) return;
    this.player.tick();
    const c = this.model.chart;
    let cur = this.currentBeat();
    if (this.mode !== 'stopped') {
      const dur = this.player.bufferDuration;
      const endBeat = this.mode === 'tempo' && dur ? secToBeat(c, dur) : c.lengthBeats + 0.5;
      if (cur > endBeat) {
        this.stop();
        cur = this.cursorBeat;
      }
    }
    this.draw(cur);

    const bar = Math.floor(cur / 4) + 1;
    const modeLabel = { stopped: '', playing: ' · ▶ 재생 중', recording: ' · ● 녹음 중', tempo: ' · 박자 측정 중' }[this.mode];
    this.titleText.setText(`${c.title}`);
    this.statusText.setText(
      `${cur.toFixed(2)}박 (${bar}마디) · BPM ${c.bpm} · 노트 ${c.notes.length}${this.rate !== 1 ? ` · ${this.rate}x` : ''}${modeLabel}`,
    );
    if (this.mode === 'recording') this.hintText.setText(cur < this.passStart ? `준비… ${Math.ceil(this.passStart - cur)}` : '박자에 맞춰 탭! (길게 = 홀드)');
    else if (this.mode === 'tempo') this.hintText.setText(`음악의 박마다 탭 (${this.tempoTaps.length}/${MIN_TEMPO_TAPS}+)\n다 치면 ⏹ 정지`);
    else if (c.notes.length === 0 && this.mode === 'stopped') this.hintText.setText('● 녹음을 누르고\n음악에 맞춰 탭하세요');
    else this.hintText.setText('');
  }

  private draw(cur: number): void {
    const g = this.g;
    const c = this.model!.chart;
    g.clear();
    const top = this.tlTop;
    const bottom = this.tlBottom;
    const beatTop = cur + (this.playY - top) / this.ppb;
    const beatBottom = cur - (bottom - this.playY) / this.ppb;
    const clampY = (y: number) => Phaser.Math.Clamp(y, top, bottom);

    g.fillStyle(0x161c29, 1).fillRect(0, top, GAME_W, bottom - top);
    // 곡 밖 영역
    const y0 = this.yOf(0, cur);
    if (y0 < bottom) g.fillStyle(0x0b0f17, 1).fillRect(0, clampY(y0), GAME_W, bottom - clampY(y0));
    const yEnd = this.yOf(c.lengthBeats, cur);
    if (yEnd > top) {
      g.fillStyle(0x0b0f17, 1).fillRect(0, top, GAME_W, clampY(yEnd) - top);
      g.lineStyle(2, COLORS.accent, 0.8).lineBetween(0, clampY(yEnd), GAME_W, clampY(yEnd));
    }

    // 그리드
    const sub = this.grid || 1;
    if (this.ppb / sub >= 9) {
      g.lineStyle(1, 0xffffff, 0.05);
      for (let k = Math.ceil(beatBottom * sub); k <= beatTop * sub; k++) {
        if (k % sub === 0) continue;
        const y = this.yOf(k / sub, cur);
        g.lineBetween(60, y, GAME_W, y);
      }
    }
    let li = 0;
    for (let b = Math.max(0, Math.ceil(beatBottom)); b <= Math.min(beatTop, c.lengthBeats); b++) {
      const y = this.yOf(b, cur);
      const isBar = b % 4 === 0;
      g.lineStyle(isBar ? 2 : 1, 0xffffff, isBar ? 0.28 : 0.12).lineBetween(isBar ? 0 : 60, y, GAME_W, y);
      if (isBar && li < this.barLabels.length) this.barLabels[li++].setText(`${b / 4 + 1}마디`).setY(y - 9).setVisible(true);
    }
    for (; li < this.barLabels.length; li++) this.barLabels[li].setVisible(false);

    // 노트
    const playing = this.mode !== 'stopped';
    for (const n of c.notes) {
      const end = n.beat + (n.type === 'hold' ? (n.len ?? 1) : n.type === 'double' ? (n.gap ?? 0.5) : 0);
      if (end < beatBottom - 0.5) continue;
      if (n.beat > beatTop + 0.5) break;
      const y = this.yOf(n.beat, cur);
      const past = playing && n.beat < cur - 0.02;
      const a = past ? 0.4 : 1;
      if (n.type === 'hold') {
        const y1 = this.yOf(end, cur);
        g.fillStyle(0x9effa8, 0.35 * a).fillRect(LANE_X - 9, clampY(y1), 18, clampY(y) - clampY(y1));
        g.fillStyle(0x9effa8, a).fillCircle(LANE_X, y, 12);
        if (y1 >= top) g.fillStyle(0x9effa8, a).fillRect(LANE_X - 12, y1 - 2, 24, 4);
      } else if (n.type === 'double') {
        const y1 = this.yOf(end, cur);
        g.lineStyle(3, 0x7cc6ff, a).lineBetween(LANE_X, y, LANE_X, y1);
        g.fillStyle(0x7cc6ff, a).fillCircle(LANE_X, y, 11).fillCircle(LANE_X, y1, 8);
      } else {
        g.fillStyle(COLORS.paper, a).fillCircle(LANE_X, y, 12);
      }
      if (n === this.selected) g.lineStyle(3, 0xffd23f, 1).strokeCircle(LANE_X, y, 18);
    }

    // 재생선
    const recording = this.mode === 'recording' || this.mode === 'tempo';
    const flash = performance.now() - this.flashAt < 90;
    g.lineStyle(flash ? 5 : 3, recording ? COLORS.accent : 0xffd23f, 1).lineBetween(0, this.playY, GAME_W, this.playY);
    g.fillStyle(recording ? COLORS.accent : 0xffd23f, 1).fillTriangle(0, this.playY - 8, 0, this.playY + 8, 12, this.playY);
    if (recording) g.lineStyle(4, COLORS.accent, 0.7).strokeRect(2, top + 2, GAME_W - 4, bottom - top - 4);
  }

  // ───────────────────────── 변경 · 저장 ─────────────────────────
  /** 음악 이벤트에 영향을 주는 값들 (바뀌면 다시 불러옴) */
  private musicKeyOf(c: Chart): string {
    return JSON.stringify([c.music, c.bpm, c.offsetMs, c.lengthBeats]);
  }

  private onModelChange(): void {
    if (this.model && this.musicKeyOf(this.model.chart) !== this.musicKey) void this.reloadMusic();
    if (this.selected && !this.model?.notes.includes(this.selected)) this.selected = null;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flushSave(), 400);
    if (this.mode === 'stopped') this.refreshButtons();
  }

  private flushSave(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    if (this.model) void saveDraft(this.model.chart);
  }

  private storeSession(): void {
    session = this.model
      ? { chart: cloneChart(this.model.chart), sourceId: this.sourceId, cursorBeat: this.cursorBeat, grid: this.grid, rate: this.rate, ppb: this.ppb, overwrite: this.overwrite }
      : null;
  }

  private testPlay(): void {
    if (!this.model) return;
    this.stop();
    if (!this.model.notes.length) {
      toast(this, '노트가 없어요', this.tlTop + 40);
      return;
    }
    if (this.musicError) {
      toast(this, this.musicError, this.tlTop + 40, 3000);
      return;
    }
    this.scene.start('Stage', { chart: cloneChart(this.model.chart), returnTo: 'Editor' } satisfies StageData);
  }

  // ───────────────────────── 패널 ─────────────────────────
  private openSettings(): void {
    if (!this.model) return;
    this.stop();
    const m = this.model;
    const c = m.chart;
    openPanel('채보 설정', (body, close) => {
      const inp = (value: string | number, type = 'text', step?: string) => el('input', { value: String(value), type, step: step ?? '' });
      const title = inp(c.title);
      const id = inp(c.id);
      const bpm = inp(c.bpm, 'number', '0.001');
      const offset = inp(c.offsetMs, 'number', '1');
      const length = inp(c.lengthBeats, 'number', '1');
      const approach = inp(c.approachBeats, 'number', '0.5');
      const view = el('select', {}, VIEW_NAMES.map((v) => el('option', { value: v, textContent: `${VIEW_LABELS[v] ?? v} (${v})` })));
      view.value = VIEW_NAMES.includes(c.view) ? c.view : 'stamp';
      const musicType = el('select', {}, [el('option', { value: 'generated', textContent: '코드 생성 비트' }), el('option', { value: 'file', textContent: '음원 파일' })]);
      musicType.value = c.music.type;
      const preset = el('select', {}, PRESET_NAMES.map((p) => el('option', { value: p, textContent: p })));
      if (c.music.type === 'generated') preset.value = c.music.preset;
      const path = inp(c.music.type === 'file' ? c.music.path : BUNDLED_MUSIC[0] ?? 'music/');
      path.setAttribute('list', 'ob-music-list');
      const list = el('datalist', { id: 'ob-music-list' }, BUNDLED_MUSIC.map((p) => el('option', { value: p })));
      const mode = el('select', {}, [el('option', { value: 'over', textContent: '덮어쓰기 (녹음한 구간의 예전 노트 교체)' }), el('option', { value: 'add', textContent: '추가 (예전 노트 유지)' })]);
      mode.value = this.overwrite ? 'over' : 'add';
      const presetWrap = el('div');
      const pathWrap = el('div');
      field(presetWrap, '비트 preset', preset);
      field(pathWrap, '음원 경로', path, 'office-beat/music/ 폴더에 넣은 파일은 자동으로 빌드에 포함돼요. mp3 권장 (아이폰 호환)');
      pathWrap.append(list);
      const syncMusic = () => {
        presetWrap.style.display = musicType.value === 'generated' ? '' : 'none';
        pathWrap.style.display = musicType.value === 'file' ? '' : 'none';
      };
      musicType.onchange = syncMusic;
      syncMusic();

      field(body, '제목', title);
      field(body, 'id (파일 이름: stages/<id>.json)', id);
      field(body, 'BPM', bpm, 'BPM을 바꿔도 노트는 박 위치를 유지해요');
      field(body, 'offsetMs (음원에서 첫 박 위치)', offset);
      field(body, '곡 길이 (박)', length);
      field(body, '스테이지 화면 (view)', view, '테스트 플레이에서 이 화면으로 플레이해요');
      field(body, '신호가 미리 오는 박 수 (approachBeats)', approach, '결재 도장·엘리베이터에서 사용');
      const order = inp(c.order, 'number', '1');
      field(body, '메뉴 순서 (작을수록 위)', order);
      field(body, '음악', musicType);
      body.append(presetWrap, pathWrap);
      field(body, '녹음 방식', mode);
      const msg = el('div', { className: 'err' });
      body.append(msg);

      const apply = () => {
        const music = musicType.value === 'file' ? { type: 'file' as const, path: path.value.trim() } : { type: 'generated' as const, preset: preset.value };
        const next = { ...cloneChart(c), title: title.value, id: id.value.trim(), bpm: Number(bpm.value), offsetMs: Number(offset.value), lengthBeats: Number(length.value), approachBeats: Number(approach.value), order: Number(order.value), view: view.value, music };
        try {
          const valid = parseChart(JSON.parse(serializeChart(next)));
          const { notes: _n, ...meta } = valid;
          void _n;
          m.setMeta(meta);
          this.overwrite = mode.value === 'over';
          debugInfo.bpm = valid.bpm;
          close();
        } catch (e) {
          msg.textContent = (e as Error).message;
        }
      };
      body.append(
        el('div', { className: 'row' }, [el('button', { textContent: '닫기', onclick: close }), el('button', { className: 'primary', textContent: '적용', onclick: apply })]),
        el('div', { className: 'row' }, [
          el('button', { textContent: '탭으로 BPM·오프셋 재기', onclick: () => { close(); this.startTempo(); } }),
        ]),
      );
      const extra = el('div', { className: 'row' });
      const dur = this.player.bufferDuration;
      if (dur) {
        extra.append(el('button', {
          textContent: `곡 길이를 음원에 맞추기 (${dur.toFixed(1)}초)`,
          onclick: () => { length.value = String(Math.floor(secToBeat({ bpm: Number(bpm.value), offsetMs: Number(offset.value) }, dur))); },
        }));
      }
      const src = this.sourceId ? CHART_ENTRIES.find((e) => e.chart?.id === this.sourceId)?.chart : null;
      if (src) {
        extra.append(el('button', {
          textContent: '원본으로 되돌리기',
          onclick: () => {
            if (!confirm('임시저장본을 버리고 stages 파일 원본으로 돌아갈까요?')) return;
            m.replaceChart(src);
            void deleteDraft(src.id);
            close();
          },
        }));
      }
      body.append(extra);
    });
  }

  private openJson(): void {
    if (!this.model) return;
    this.stop();
    const m = this.model;
    const json = serializeChart(m.chart);
    openPanel('채보 JSON', (body, close) => {
      body.append(el('div', { className: 'note', textContent: `게임에 넣으려면 office-beat/stages/${m.chart.id}.json 으로 저장하세요. 여기서 고쳐서 "적용"해도 됩니다.` }));
      const area = el('textarea', { value: json, spellcheck: false });
      const msg = el('div', { className: 'ok' });
      body.append(area, msg);
      body.append(
        el('div', { className: 'row' }, [
          el('button', { textContent: '복사', onclick: async () => { msg.className = 'ok'; msg.textContent = (await copyText(area.value, area)) ? '복사했어요' : '복사 실패: 직접 선택해서 복사해 주세요'; } }),
          el('button', { textContent: '파일로 저장', onclick: () => downloadText(`${m.chart.id}.json`, area.value) }),
        ]),
        el('div', { className: 'row' }, [
          el('button', { textContent: '닫기', onclick: close }),
          el('button', {
            className: 'primary',
            textContent: '이 내용으로 적용',
            onclick: () => {
              try {
                m.replaceChart(parseChart(JSON.parse(area.value)));
                close();
              } catch (e) {
                msg.className = 'err';
                msg.textContent = (e as Error).message;
              }
            },
          }),
        ]),
      );
    });
  }

  // ───────────────────────── 탭으로 BPM·오프셋 ─────────────────────────
  private startTempo(): void {
    if (!this.model) return;
    void engine.unlock();
    this.tempoTaps = [];
    this.selected = null;
    this.player.setExtraEvents([]);
    this.player.play(0, 1, 0.3);
    this.mode = 'tempo';
    this.refreshButtons();
    setButtonLabel(this.btnPlay, '⏹ 정지');
  }

  private finishTempo(): void {
    const m = this.model;
    if (!m) return;
    const fit = fitTempo(this.tempoTaps);
    openPanel('박자 측정 결과', (body, close) => {
      if (!fit.ok) {
        body.append(el('div', { textContent: `탭이 부족해요 (${this.tempoTaps.length}번). 음악의 박마다 ${MIN_TEMPO_TAPS}번 이상 쳐 주세요.` }));
        body.append(el('div', { className: 'row' }, [el('button', { textContent: '닫기', onclick: close }), el('button', { className: 'primary', textContent: '다시', onclick: () => { close(); this.startTempo(); } })]));
        return;
      }
      body.append(
        el('div', { innerHTML: `BPM <b>${fit.bpm}</b><br>offsetMs <b>${fit.offsetMs}</b><br><span style="color:#8d97ad">탭 ${fit.used}번 · 흔들림 ±${fit.errorMs}ms</span>` }),
        el('div', { className: 'note', textContent: `지금 값: BPM ${m.chart.bpm}, offsetMs ${m.chart.offsetMs}. 적용해도 노트는 박 위치를 유지해요. 흔들림이 20ms를 넘으면 다시 재 보세요.` }),
        el('div', { className: 'row' }, [
          el('button', { textContent: '취소', onclick: close }),
          el('button', { textContent: '다시', onclick: () => { close(); this.startTempo(); } }),
          el('button', { className: 'primary', textContent: '적용', onclick: () => { m.setMeta({ bpm: fit.bpm, offsetMs: fit.offsetMs }); debugInfo.bpm = fit.bpm; close(); } }),
        ]),
      );
    });
  }
}
