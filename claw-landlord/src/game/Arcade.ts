// =====================================================================
//  뽑기방 — 2호기부터의 자동 뽑기 기계들
//  물리 엔진을 쓰지 않고 "한 판 = interval 초" 타이머로 가볍게 흉내만 냅니다.
//  (12대가 동시에 돌아도 60fps 유지 · 결과는 확률로 미리 정함)
// =====================================================================
import { CONFIG } from '../config';
import { DollDef, Grade, pickDollDef } from '../data/dolls';
import { autoStats, rollGrade, gradeOdds } from './progress';

/** 한 판 안에서의 구간 (0~1 비율) */
const PH = {
  moveEnd: 0.4, // 집게가 목표 위치로 이동
  downEnd: 0.55, // 내려감
  grabEnd: 0.6, // 집게 닫힘
  slipAt: 0.68, // 실패하는 판이면 여기서 인형을 놓침
  upEnd: 0.78, // 올라옴
  carryEnd: 0.93, // 배출구로 이동
  dropAt: 0.95, // 배출구에 툭 → 코인
};

export interface AutoMachine {
  k: number; // 몇 호기
  level: number; // 알바 레벨 (0 = 미고용 → 멈춰 있음)
  interval: number;
  success: number;
  t: number; // 이번 판 경과 시간
  willWin: boolean;
  doll: DollDef;
  grade: Grade;
  fromX: number;
  toX: number;
  // ---- 그리기용 상태 ----
  clawX: number; // 0 = 배출구 위, 1 = 오른쪽 끝
  clawY: number; // 0 = 맨 위, 1 = 바닥
  closed: boolean;
  holding: boolean;
  fallY: number; // 놓친 인형이 떨어지는 중이면 0~1, 아니면 -1
  winFlash: number; // 성공 직후 반짝임 (초)
  slipped: boolean;
  dropped: boolean;
}

export type ArcadeEvent =
  | { type: 'win'; k: number; doll: DollDef; grade: Grade }
  | { type: 'miss'; k: number };

const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

export class Arcade {
  /** machines[k-1] — 1호기 자리(0번)는 비워 둠 */
  machines: (AutoMachine | null)[] = [];
  onEvent: (e: ArcadeEvent) => void = () => {};
  private qualityLevel = 0;

  /** 저장 상태와 맞추기 (기계 구매·알바 고용·레벨업 후 호출) */
  sync(machineCount: number, alba: number[], qualityLevel: number): void {
    this.qualityLevel = qualityLevel;
    for (let k = 2; k <= CONFIG.arcade.maxMachines; k++) {
      const i = k - 1;
      if (k > machineCount) {
        this.machines[i] = null;
        continue;
      }
      let m = this.machines[i];
      if (!m) {
        m = this.create(k);
        this.machines[i] = m;
      }
      const level = alba[i] ?? 0;
      if (level !== m.level) {
        const st = autoStats(k, level, qualityLevel);
        const hired = m.level <= 0;
        const frac = hired ? Math.random() * 0.3 : m.t / m.interval;
        m.level = level;
        m.interval = st.interval;
        m.success = st.success;
        if (hired) this.newRound(m); // 첫 판 결과 정하기
        m.t = frac * st.interval;
      }
    }
  }

  private create(k: number): AutoMachine {
    return {
      k, level: 0, interval: 0, success: 0, t: 0,
      willWin: false, doll: pickDollDef(), grade: 'common',
      fromX: 0, toX: 0.6, clawX: 0, clawY: 0, closed: false, holding: false,
      fallY: -1, winFlash: 0, slipped: false, dropped: false,
    };
  }

  private newRound(m: AutoMachine): void {
    m.t = 0;
    m.fromX = m.clawX;
    m.toX = 0.3 + Math.random() * 0.65;
    m.willWin = Math.random() < m.success;
    m.doll = pickDollDef();
    const o = gradeOdds(this.qualityLevel);
    m.grade = rollGrade({ rareChance: o.rare, legendChance: o.legend });
    m.slipped = false;
    m.dropped = false;
  }

  update(dt: number): void {
    for (const m of this.machines) {
      if (!m) continue;
      m.winFlash = Math.max(0, m.winFlash - dt);
      if (m.fallY >= 0) {
        m.fallY += dt * 3;
        if (m.fallY > 1) m.fallY = -1;
      }
      if (m.level <= 0) {
        // 알바 없음 → 배출구 위에 멈춤
        m.clawX += (0 - m.clawX) * Math.min(1, dt * 3);
        m.clawY = 0;
        m.closed = false;
        m.holding = false;
        continue;
      }
      m.t += dt;
      if (m.t >= m.interval) this.newRound(m);
      const f = m.t / m.interval;
      this.pose(m, f);
    }
  }

  /** 비율 f(0~1)에 맞게 집게 자세를 정하고 이벤트를 냄 */
  private pose(m: AutoMachine, f: number): void {
    if (f < PH.moveEnd) {
      m.clawX = m.fromX + (m.toX - m.fromX) * ease(f / PH.moveEnd);
      m.clawY = 0;
      m.closed = false;
      m.holding = false;
    } else if (f < PH.downEnd) {
      m.clawX = m.toX;
      m.clawY = ease((f - PH.moveEnd) / (PH.downEnd - PH.moveEnd));
    } else if (f < PH.grabEnd) {
      m.clawY = 1;
      m.closed = true;
      m.holding = true;
    } else if (f < PH.upEnd) {
      m.clawY = 1 - ease((f - PH.grabEnd) / (PH.upEnd - PH.grabEnd));
      if (!m.willWin && f >= PH.slipAt && !m.slipped) {
        m.slipped = true;
        m.holding = false;
        m.fallY = 0;
        this.onEvent({ type: 'miss', k: m.k });
      }
    } else if (f < PH.carryEnd) {
      m.clawY = 0;
      m.clawX = m.toX * (1 - ease((f - PH.upEnd) / (PH.carryEnd - PH.upEnd)));
    } else {
      m.clawX = 0;
      m.closed = false;
      if (f >= PH.dropAt && !m.dropped) {
        m.dropped = true;
        if (m.holding) {
          m.holding = false;
          m.winFlash = 0.5;
          this.onEvent({ type: 'win', k: m.k, doll: m.doll, grade: m.grade });
        }
      }
    }
  }
}
