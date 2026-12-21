// =====================================================================
//  앱: 화면 전환 + 게임 루프 + 저장 연결
// =====================================================================
import { sfx } from './audio/sfx';
import { CONFIG, kmh } from './config';
import { GRADE_EMOJI } from './core/judge';
import type { LineSummary } from './core/run';
import { applySummary, isLineUnlocked, ownedSkins, type SaveData, type Settings } from './core/save';
import { predictStopX } from './core/train';
import { lineById, type LineId } from './data/lines';
import { SKIN_UNLOCKS } from './data/shop';
import { GameSession } from './game/session';
import { getSave, resetRecords, setSave, updateSave } from './game/store';
import { OneButton } from './input';
import { showInterstitial, showRewardedAd } from './platform/ads';
import {
  hapticBrake,
  hapticEmergency,
  hapticFail,
  hapticGood,
  hapticKal,
  hapticStop,
  hapticStumble,
  hapticTap,
  setHapticsEnabled,
} from './platform/haptics';
import { purchase, restorePurchases } from './platform/iap';
import { shareImage } from './platform/share';
import { canvasToBlob, renderShareCard, shareText } from './share/card';
import { drawScene } from './render/scene';
import { THEMES, skinById } from './render/themes';
import { readInsets, type View } from './render/view';
import { DebugPanel } from './ui/debug';
import { toast } from './ui/dom';
import {
  failMenu,
  gameOverlay,
  linesScreen,
  pauseMenu,
  recordsScreen,
  resultScreen,
  settingsScreen,
  shopScreen,
  titleScreen,
  type AppApi,
  type LastResult,
  type ScreenName,
} from './ui/screens';

export class App implements AppApi {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly ui: HTMLDivElement;
  readonly input: OneButton;
  readonly view: View = {
    W: 390, H: 844, dpr: 1, insets: { top: 0, right: 0, bottom: 0, left: 0 },
    ppm: 20, camX: 0, anchorX: 0, railY: 0, shakeX: 0, shakeY: 0,
  };
  screen: ScreenName = 'title';
  session: GameSession | null = null;
  lastResult: LastResult | null = null;
  private interstitialShown = false;
  private shareBlob: Promise<Blob> | null = null;
  private overlay: HTMLElement | null = null;
  private debug: DebugPanel | null = null;
  private attract = { odo: 0, time: 0 };
  private last = performance.now();

  constructor() {
    this.canvas = document.getElementById('game') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    this.ui = document.getElementById('ui') as HTMLDivElement;
    this.input = new OneButton(this.canvas);
    this.input.onPress = () => {
      sfx.unlock();
      const s = this.session;
      if (!s) return;
      if (s.state === 'play' && s.play.phase === 'run' && !s.paused) {
        sfx.brakeOn();
        hapticBrake();
      }
      s.notePress();
    };
    // iOS: 첫 터치 때 오디오 잠금 해제 (메뉴 버튼 포함)
    document.addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
    this.applySettings();
    if (new URLSearchParams(location.search).has('debug')) {
      this.debug = new DebugPanel(document.getElementById('app')!, () => {
        if (this.session) this.startLine(this.session.run.line.id, true);
      });
    }
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.screen === 'game' && this.session && !this.session.paused) this.pause();
        sfx.suspend();
      }
    });
    this.resize();
  }

  get save(): SaveData {
    return getSave();
  }

  // ------------------------------------------------------------------
  //  화면
  // ------------------------------------------------------------------
  show(screen: ScreenName): void {
    this.screen = screen;
    this.ui.replaceChildren();
    this.overlay = null;
    if (screen !== 'game') {
      this.session = null;
      this.input.enabled = false;
    }
    const el =
      screen === 'title'
        ? titleScreen(this)
        : screen === 'lines'
          ? linesScreen(this)
          : screen === 'records'
            ? recordsScreen(this)
            : screen === 'settings'
              ? settingsScreen(this)
              : screen === 'shop'
                ? shopScreen(this)
                : screen === 'result'
                  ? resultScreen(this)
                  : gameOverlay(() => this.pause());
    this.ui.append(el);
    if (screen === 'result') this.prepareShareCard(el);
  }

  /** 결과 화면에 공유 카드 미리보기 + 공유용 PNG 준비 */
  private prepareShareCard(el: HTMLElement): void {
    const r = this.lastResult;
    if (!r) return;
    const line = lineById(r.summary.lineId);
    const cv = renderShareCard(r.summary, line, this.save.lines[line.id], skinById(this.save.skin));
    this.shareBlob = canvasToBlob(cv);
    const slot = el.querySelector('.share-slot');
    if (slot) {
      const img = new Image();
      img.alt = '공유 카드 미리보기';
      img.src = cv.toDataURL('image/png');
      slot.append(img);
    }
  }

  private setOverlay(el: HTMLElement | null): void {
    this.overlay?.remove();
    this.overlay = el;
    if (el) this.ui.append(el);
  }

  /** force: 개발용 ?line= 주소로 잠긴 노선도 바로 시작 */
  startLine(id: LineId, force = false): void {
    if (!force && !isLineUnlocked(this.save, id)) return;
    const line = lineById(id);
    this.show('game');
    this.input.reset();
    this.input.enabled = true;
    this.session = new GameSession(line, skinById(this.save.skin), {
      onStationStart: () => sfx.announce(),
      onStop: () => {
        sfx.airRelease();
        hapticStop();
      },
      onResult: (rec, sc) => {
        sfx.doors();
        if (rec.grade === 'kal') {
          sfx.kal(sc.combo);
          hapticKal();
        } else if (rec.grade === 'good') {
          sfx.good();
          hapticGood();
        } else if (rec.grade === 'meh') sfx.meh();
        else {
          sfx.fail();
          hapticFail();
        }
      },
      onStumble: () => {
        sfx.stumble();
        hapticStumble();
      },
      onEmergency: () => {
        sfx.emergency();
        hapticEmergency();
      },
      onFailChoice: (canRetry, aborted) => this.onFailChoice(canRetry, aborted),
      onLineEnd: (sum) => this.onLineEnd(sum),
    });
    updateSave((s) => (s.lastLine = id));
  }

  private onFailChoice(canRetry: boolean, aborted: boolean): void {
    const s = this.session;
    if (!s) return;
    const retry = canRetry && CONFIG.ads.enabled && CONFIG.ads.retryPerStation > 0;
    this.setOverlay(
      failMenu({
        canRetry: retry,
        aborted,
        fails: s.run.fails,
        onRetry: async () => {
          this.click();
          this.setOverlay(null);
          const ok = await showRewardedAd('retry_station');
          if (ok) s.retryStation();
          else s.continueAfterFail();
        },
        onContinue: () => {
          this.click();
          this.setOverlay(null);
          s.continueAfterFail();
        },
      }),
    );
  }

  private onLineEnd(sum: LineSummary): void {
    const row = sum.stations.map((r) => GRADE_EMOJI[r.grade]).join('');
    const apply = applySummary(this.save, sum, row);
    setSave(apply.save);
    this.lastResult = { summary: sum, apply };
    this.interstitialShown = false;
    this.show('result');
  }

  leaveResult(then: () => void): void {
    const due = this.lastResult?.apply.interstitialDue && !this.interstitialShown;
    if (!due) return then();
    this.interstitialShown = true;
    void showInterstitial('line_end').then(then);
  }

  pause(): void {
    const s = this.session;
    if (!s || s.paused) return;
    s.paused = true;
    this.input.enabled = false;
    this.setOverlay(
      pauseMenu(
        () => {
          this.click();
          this.setOverlay(null);
          s.paused = false;
          this.input.reset();
          this.input.enabled = true;
        },
        () => (this.click(), this.startLine(s.run.line.id, true)),
        () => (this.click(), this.show('title')),
      ),
    );
  }

  // ------------------------------------------------------------------
  //  설정 / 상점
  // ------------------------------------------------------------------
  setSetting(key: keyof Settings, v: boolean): void {
    updateSave((s) => (s.settings[key] = v));
    this.applySettings();
    if (v) this.click();
  }

  private applySettings(): void {
    sfx.setEnabled(this.save.settings.sound);
    setHapticsEnabled(this.save.settings.haptics);
  }

  async resetRecords(): Promise<void> {
    await resetRecords();
    toast('기록을 초기화했어요');
    this.show('settings');
  }

  selectSkin(id: string): void {
    if (!ownedSkins(this.save).includes(id)) return;
    updateSave((s) => (s.skin = id));
    this.show('shop');
  }

  async buySkin(id: string): Promise<void> {
    const u = SKIN_UNLOCKS[id];
    if (!u || u.type !== 'iap') return;
    const ok = await purchase(u.productId);
    if (!ok) return toast('결제가 완료되지 않았어요');
    updateSave((s) => {
      if (!s.purchased.includes(id)) s.purchased.push(id);
      s.skin = id;
    });
    toast('🎨 새 도색 적용!');
    this.show('shop');
  }

  async restorePurchases(): Promise<void> {
    const ids = await restorePurchases();
    const skins = Object.entries(SKIN_UNLOCKS)
      .filter(([, u]) => u.type === 'iap' && ids.includes(u.productId))
      .map(([k]) => k);
    updateSave((s) => (s.purchased = [...new Set([...s.purchased, ...skins])]));
    toast(skins.length ? `${skins.length}개 복원했어요` : '복원할 구매 내역이 없어요');
  }

  async shareResult(): Promise<void> {
    const r = this.lastResult;
    if (!r || !this.shareBlob) return;
    const line = lineById(r.summary.lineId);
    try {
      const blob = await this.shareBlob;
      const out = await shareImage(blob, shareText(r.summary, line), `kaljeongcha-${line.id}.png`);
      if (out === 'downloaded') toast('이미지를 저장하고 공유 문구를 복사했어요');
    } catch {
      toast('공유하지 못했어요');
    }
  }

  click(): void {
    sfx.click();
    hapticTap();
  }

  // ------------------------------------------------------------------
  //  루프
  // ------------------------------------------------------------------
  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    const v = this.view;
    v.W = r.width;
    v.H = r.height;
    v.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.render.maxDpr);
    v.insets = readInsets();
    this.canvas.width = Math.round(v.W * v.dpr);
    this.canvas.height = Math.round(v.H * v.dpr);
  }

  start(): void {
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.tick(dt);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  private tick(dt: number): void {
    const { ctx, view } = this;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    const s = this.session;
    const driving = this.screen === 'game' && !!s && !s.paused && (s.state === 'play' || s.state === 'failChoice');
    sfx.drive(driving ? s!.play.train.v : 0, driving ? s!.play.train.brake : 0, s ? s.odometer : 0, driving);
    if (this.screen === 'game' && this.session) {
      this.session.update(dt, this.input, view);
      // update 안에서 노선이 끝나면 결과 화면으로 넘어가며 session 이 비워짐
      if (this.session) {
        this.session.render(ctx, view);
        this.debugInfo();
      } else this.renderAttract(dt);
    } else {
      this.renderAttract(dt);
    }
  }

  /** 메뉴 배경: 역 없이 달리는 열차 */
  private renderAttract(dt: number): void {
    const v = this.view;
    const a = this.attract;
    a.time += dt;
    const speed = 12;
    a.odo += speed * dt;
    const line = lineById(this.save.lastLine);
    v.ppm = (Math.min(v.W, v.H * 0.62) / CONFIG.camera.viewSpanM) * 0.62;
    v.camX = a.odo;
    v.anchorX = v.W * 0.72;
    v.railY = v.H * (this.screen === 'title' ? 0.5 : 0.93);
    drawScene(this.ctx, v, {
      time: a.time,
      theme: THEMES[line.scenery],
      lineColor: line.color,
      skin: skinById(this.save.skin),
      trainX: a.odo,
      trainV: speed,
      brake: 0,
      doorOpen: 0,
      crowd: false,
      rain: 0,
      shortPlatform: false,
      stationName: '',
      nextName: '',
      lineName: line.name,
      showStation: false,
      people: [],
      bubbles: [],
      stumble: 0,
      odometer: a.odo,
    });
    if (this.screen !== 'title') {
      this.ctx.fillStyle = 'rgba(14,17,23,0.78)';
      this.ctx.fillRect(0, 0, v.W, v.H);
    }
  }

  private debugInfo(): void {
    if (!this.debug || !this.session) return;
    const p = this.session.play;
    const pred = predictStopX(p.train, p.params);
    this.debug.setInfo(
      `속도 ${kmh(p.train.v).toFixed(1)} km/h\n브레이크 ${(p.train.brake * 100).toFixed(0)}%\n` +
        `감속 ${p.train.decel.toFixed(2)} m/s²\n남은 ${p.remaining.toFixed(2)} m\n` +
        `유지 시 정차 ${isFinite(pred) ? (pred * 100).toFixed(0) + 'cm' : '—'}\n시작 거리 ${(-p.startX).toFixed(0)} m`,
    );
  }
}
