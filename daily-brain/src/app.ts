// 앱 컨트롤러: 저장 데이터, 화면 전환, 한 판 시작/종료

import bank from './data/questions.json';
import { Scheduler } from './core/schedule';
import { addDays, dayIndex, EPOCH_DATE } from './core/date';
import { bestStreak, currentStreak } from './core/progress';
import type { DayResult, Question } from './core/types';
import { TIME_LIMIT_MS } from './core/scoring';
import { createStore } from './platform/storage';
import { setHapticsEnabled } from './platform/haptics';
import { setSoundEnabled } from './platform/sound';
import { cancelDailyReminder, scheduleDailyReminder } from './platform/notifications';
import { initAds, registerAdUI, setAdFree } from './monetization/ads';
import { initPurchases, refreshSubscription, setDevPurchaseMode } from './monetization/purchases';
import { DEV_DATE, DEV_MODE, todayKey } from './game/clock';
import { SaveManager, type SaveData } from './game/save';
import { QuizSession } from './game/session';
import { toast } from './ui/dom';
import { showAdPlaceholder } from './ui/ad-placeholder';
import { renderHome } from './ui/screens/home';
import { renderQuiz } from './ui/screens/quiz';
import { renderResult } from './ui/screens/result';
import { renderStats } from './ui/screens/stats';
import { renderArchive } from './ui/screens/archive';
import { renderSettings } from './ui/screens/settings';

export type ScreenName = 'home' | 'quiz' | 'result' | 'stats' | 'archive' | 'settings';

/** 지난 문제 중 무료로 열려 있는 최근 일수 (그 이전은 구독/광고 해금) */
export const FREE_ARCHIVE_DAYS = 3;

type Cleanup = (() => void) | void;

export class App {
  readonly scheduler = new Scheduler(bank as Question[]);
  readonly save = new SaveManager(createStore(), DEV_MODE ? 'daily-brain:dev:v1' : 'daily-brain:v1');
  session: QuizSession | null = null;
  /** 결과 화면에 보여 줄 기록 */
  lastResult: { result: DayResult; archive: boolean } | null = null;
  private cleanup: Cleanup = undefined;
  private current: ScreenName = 'home';
  readonly devMode = DEV_MODE;
  readonly devDate = DEV_DATE;

  constructor(readonly root: HTMLElement) {}

  get data(): SaveData {
    return this.save.data;
  }

  today(): string {
    return todayKey();
  }

  async init(): Promise<void> {
    await this.save.load();
    setDevPurchaseMode(this.devMode);
    registerAdUI({ showPlaceholder: showAdPlaceholder });
    this.applySettings(false);
    this.recoverProgress();
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => this.applyTheme());
    // 자정이 지나 앱으로 돌아오면 홈을 새로 그림
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && (this.current === 'home' || this.current === 'result')) this.go(this.current);
    });
    this.go('home');
    this.initMonetization();
  }

  /** 광고 SDK·구독 상태 — 앱(네이티브)에서만 실제로 동작하고, 웹에서는 아무것도 하지 않는다 */
  private initMonetization(): void {
    setAdFree(this.data.subscribed);
    void initPurchases((active) => this.setSubscribed(active));
    void refreshSubscription().then((active) => {
      if (active !== null) this.setSubscribed(active);
    });
    void initAds();
  }

  /** 구독 상태 반영 (결제·복원·갱신·만료) */
  setSubscribed(active: boolean): void {
    setAdFree(active);
    if (this.data.subscribed === active) return;
    this.data.subscribed = active;
    this.persist();
    if (this.current === 'archive') this.go('archive');
  }

  /** 풀던 기록 정리: 날짜가 지난 '오늘의 문제'는 남은 문제를 시간 초과로 채워 그날 기록으로 마감 */
  private recoverProgress(): void {
    const p = this.data.progress;
    if (!p) return;
    const qs = this.scheduler.questionsForDate(p.date);
    if (!qs) {
      this.data.progress = null;
      void this.save.save();
      return;
    }
    const s = new QuizSession(p.date, p.mode, qs, p);
    if (p.mode === 'daily' && p.date !== this.today()) {
      if (this.data.daily[p.date]) {
        this.data.progress = null;
      } else {
        while (!s.done) {
          s.startQuestion(0);
          s.answer(null, TIME_LIMIT_MS);
        }
        this.data.daily[p.date] = s.result(Date.now());
        this.data.progress = null;
      }
      void this.save.save();
      return;
    }
    this.session = s;
  }

  go(screen: ScreenName): void {
    if (typeof this.cleanup === 'function') this.cleanup();
    this.cleanup = undefined;
    this.current = screen;
    this.root.innerHTML = '';
    this.root.scrollTop = 0;
    window.scrollTo(0, 0);
    const fn = { home: renderHome, quiz: renderQuiz, result: renderResult, stats: renderStats, archive: renderArchive, settings: renderSettings }[screen];
    this.cleanup = fn(this);
  }

  persist(): void {
    void this.save.save();
  }

  // ---------- 진행 ----------

  playedDates(): Set<string> {
    return new Set(Object.keys(this.data.daily));
  }

  streak(): number {
    return currentStreak(this.playedDates(), this.today());
  }

  bestStreak(): number {
    return bestStreak(this.playedDates());
  }

  todayResult(): DayResult | undefined {
    return this.data.daily[this.today()];
  }

  dailyInProgress(): boolean {
    const p = this.data.progress;
    return !!p && p.mode === 'daily' && p.date === this.today();
  }

  startDaily(): void {
    const date = this.today();
    if (this.data.daily[date]) {
      toast('오늘의 뇌풀기는 이미 끝났어요. 내일 또 만나요!');
      return;
    }
    if (this.dailyInProgress() && this.session) {
      this.go('quiz');
      return;
    }
    const qs = this.scheduler.questionsForDate(date);
    if (!qs) {
      toast('아직 문제가 없는 날짜예요');
      return;
    }
    this.session = QuizSession.fresh(date, 'daily', qs);
    this.data.progress = this.session.state;
    this.persist();
    this.go('quiz');
  }

  startArchive(date: string): void {
    if (this.dailyInProgress()) {
      toast('오늘의 문제부터 마저 풀어 주세요');
      return;
    }
    const qs = this.scheduler.questionsForDate(date);
    if (!qs || date >= this.today()) return;
    const p = this.data.progress;
    if (p && p.mode === 'archive' && p.date === date && this.session) {
      this.go('quiz');
      return;
    }
    this.session = QuizSession.fresh(date, 'archive', qs);
    this.data.progress = this.session.state;
    this.persist();
    this.go('quiz');
  }

  finishSession(): void {
    const s = this.session;
    if (!s) return this.go('home');
    const result = s.result(Date.now());
    if (s.mode === 'daily') this.data.daily[s.date] = result;
    else this.data.archive[s.date] = result;
    this.data.progress = null;
    this.session = null;
    this.lastResult = { result, archive: s.mode === 'archive' };
    this.persist();
    this.go('result');
  }

  // ---------- 아카이브 ----------

  /** 어제부터 EPOCH 까지 (최신순) */
  archiveDates(): string[] {
    const out: string[] = [];
    const today = this.today();
    for (let d = addDays(today, -1); dayIndex(d) >= 0; d = addDays(d, -1)) out.push(d);
    return out;
  }

  isArchiveUnlocked(date: string): boolean {
    if (this.data.subscribed) return true;
    if (this.data.unlocked.includes(date)) return true;
    const ago = dayIndex(this.today()) - dayIndex(date);
    return ago >= 1 && ago <= FREE_ARCHIVE_DAYS;
  }

  epoch(): string {
    return EPOCH_DATE;
  }

  // ---------- 설정 ----------

  applyTheme(): void {
    const t = this.data.settings.theme;
    const dark = t === 'dark' || (t === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#17161c' : '#fff7ea');
  }

  applySettings(reschedule = true): void {
    const s = this.data.settings;
    setSoundEnabled(s.sound);
    setHapticsEnabled(s.haptics);
    this.applyTheme();
    if (reschedule) {
      if (s.notify) void scheduleDailyReminder(s.notifyTime);
      else void cancelDailyReminder();
    }
  }
}
