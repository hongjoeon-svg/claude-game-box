// 한 판(5문제) 진행 규칙 — DOM 없음. 화면은 이 객체를 보고 그리기만 한다.

import { pointsFor, TIME_LIMIT_MS } from '../core/scoring';
import { puzzleNumber } from '../core/date';
import type { AnswerRecord, DayResult, Question } from '../core/types';
import type { InProgress, PlayMode } from './save';

export class QuizSession {
  constructor(
    readonly date: string,
    readonly mode: PlayMode,
    readonly questions: readonly Question[],
    readonly state: InProgress,
  ) {}

  static fresh(date: string, mode: PlayMode, questions: readonly Question[]): QuizSession {
    return new QuizSession(date, mode, questions, {
      date,
      mode,
      answers: [],
      qStartedAt: null,
      pausedMs: 0,
      hintUsed: false,
      hintOnCurrent: false,
    });
  }

  get index(): number {
    return this.state.answers.length;
  }

  get done(): boolean {
    return this.index >= this.questions.length;
  }

  get current(): Question {
    return this.questions[this.index];
  }

  /** 문제를 화면에 띄우는 순간 호출 (이미 시작된 문제면 그대로 — 재접속 시 남은 시간 유지) */
  startQuestion(now: number): void {
    if (this.state.qStartedAt === null) {
      this.state.qStartedAt = now;
      this.state.pausedMs = 0;
      this.state.hintOnCurrent = false;
    }
  }

  elapsedMs(now: number): number {
    if (this.state.qStartedAt === null) return 0;
    return Math.max(0, Math.min(TIME_LIMIT_MS, now - this.state.qStartedAt - this.state.pausedMs));
  }

  remainingMs(now: number): number {
    return TIME_LIMIT_MS - this.elapsedMs(now);
  }

  timedOut(now: number): boolean {
    return this.state.qStartedAt !== null && this.remainingMs(now) <= 0;
  }

  addPause(ms: number): void {
    this.state.pausedMs += Math.max(0, ms);
  }

  canUseHint(): boolean {
    return !this.state.hintUsed && !this.done && this.current.choices.length >= 4;
  }

  markHint(): void {
    this.state.hintUsed = true;
    this.state.hintOnCurrent = true;
  }

  /** picked=null 이면 시간 초과 */
  answer(picked: string | null, now: number): AnswerRecord {
    const q = this.current;
    const timeMs = picked === null ? TIME_LIMIT_MS : this.elapsedMs(now);
    const correct = picked !== null && picked === q.answer;
    const rec: AnswerRecord = {
      qid: q.id,
      cat: q.cat,
      correct,
      picked,
      timeMs,
      points: pointsFor(correct, timeMs),
      hint: this.state.hintOnCurrent,
    };
    this.state.answers.push(rec);
    this.state.qStartedAt = null;
    this.state.pausedMs = 0;
    this.state.hintOnCurrent = false;
    return rec;
  }

  result(now: number): DayResult {
    const answers = this.state.answers;
    return {
      date: this.date,
      puzzle: puzzleNumber(this.date),
      answers,
      score: answers.reduce((s, a) => s + a.points, 0),
      totalMs: answers.reduce((s, a) => s + a.timeMs, 0),
      finishedAt: now,
    };
  }
}
