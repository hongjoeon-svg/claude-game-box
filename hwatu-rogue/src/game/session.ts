// 지금 진행 중인 런 + 프로필(기록·도감). 씬끼리 이 객체로 상태를 주고받고, 바뀔 때마다 저장.
// 저장소는 platform/storage 의 래퍼라서 Capacitor 로 바꿔도 이 파일은 그대로.
import type { BossId } from '../core/bosses';
import { DEFAULT_PROFILE, lockedRelics, noteRunStart, type Profile } from '../core/profile';
import { randomSeed } from '../core/rng';
import type { RoundState } from '../core/round';
import { createRun, type RunState } from '../core/run';
import { fromSavedRound, isValidSave, SAVE_VERSION, toSavedRound, type SaveGame } from '../core/save';
import type { ShopState } from '../core/shop';
import { sound } from '../audio/sound';
import { haptics } from '../platform/haptics';
import { JsonStore, storage } from '../platform/storage';

const RUN_KEY = 'run';
const PROFILE_KEY = 'profile';

export class Session {
  run: RunState = createRun(randomSeed());
  profile: Profile = { ...DEFAULT_PROFILE };
  /** 이어하기로 불러온 판 (GameScene 이 한 번 꺼내 씀) */
  resumeRound: { state: RoundState; boss: BossId | null } | null = null;
  /** 이어하기로 불러온 상점 (ShopScene 이 한 번 꺼내 씀) */
  resumeShop: ShopState | null = null;
  /** 이어할 저장이 있는지 (타이틀 화면용) */
  hasSave = false;

  constructor(private store: JsonStore = storage) {}

  /** 앱 시작 시 한 번: 프로필과 저장 여부 읽기 */
  async init() {
    const p = await this.store.load<Profile>(PROFILE_KEY, 1);
    this.profile = p
      ? { ...DEFAULT_PROFILE, ...p, settings: { ...DEFAULT_PROFILE.settings, ...p.settings } }
      : { ...DEFAULT_PROFILE };
    this.applySettings();
    const save = await this.store.load<SaveGame>(RUN_KEY, SAVE_VERSION);
    this.hasSave = isValidSave(save);
  }

  newRun(seed = randomSeed()) {
    this.run = createRun(seed, lockedRelics(this.profile));
    this.resumeRound = null;
    this.resumeShop = null;
    this.profile = noteRunStart(this.profile);
    void this.saveProfile();
  }

  /** 저장된 런 불러오기. 성공하면 'round' | 'shop' (어느 씬으로 갈지) */
  async continueRun(): Promise<'round' | 'shop' | null> {
    const save = await this.store.load<SaveGame>(RUN_KEY, SAVE_VERSION);
    if (!isValidSave(save)) {
      this.hasSave = false;
      return null;
    }
    this.run = save.run;
    if (save.phase === 'round' && save.round) {
      this.resumeRound = fromSavedRound(save.round, save.run);
      return 'round';
    }
    this.resumeShop = save.shop ?? null;
    return 'shop';
  }

  saveRound(state: RoundState, boss: BossId | null) {
    this.hasSave = true;
    const data: SaveGame = { run: this.run, phase: 'round', round: toSavedRound(state, boss) };
    return this.store.save(RUN_KEY, SAVE_VERSION, data);
  }

  saveShop(shop: ShopState) {
    this.hasSave = true;
    const data: SaveGame = { run: this.run, phase: 'shop', shop };
    return this.store.save(RUN_KEY, SAVE_VERSION, data);
  }

  /** 런이 끝나면 이어하기 삭제 */
  clearSave() {
    this.hasSave = false;
    return this.store.remove(RUN_KEY);
  }

  /** 설정을 소리·진동에 반영 */
  applySettings() {
    const st = this.profile.settings;
    sound.setSfx(st.sfx);
    sound.setMusic(st.music);
    haptics.enabled = st.haptics;
  }

  updateSettings(patch: Partial<Profile['settings']>) {
    this.profile = { ...this.profile, settings: { ...this.profile.settings, ...patch } };
    this.applySettings();
    return this.saveProfile();
  }

  saveProfile() {
    return this.store.save(PROFILE_KEY, 1, this.profile);
  }
}

export const session = new Session();
