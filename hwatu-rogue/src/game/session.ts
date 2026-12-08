// 지금 진행 중인 런. 씬(판 ↔ 상점)끼리 이 객체로 런 상태를 주고받음.
// 4단계에서 여기에 저장/이어하기가 붙음.
import { randomSeed } from '../core/rng';
import { createRun, type RunState } from '../core/run';

class Session {
  run: RunState = createRun(randomSeed());

  newRun(seed = randomSeed()) {
    this.run = createRun(seed);
  }
}

export const session = new Session();
