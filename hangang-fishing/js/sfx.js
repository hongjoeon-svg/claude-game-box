// 효과음: 전부 Web Audio API로 그 자리에서 합성 (음원 파일 없음)
// HG.sfx.play('cast') 처럼 이름으로 재생. 첫 터치 때 오디오가 켜짐(iOS 정책).
HG.sfx = {
  ac: null,
  master: null,
  noiseBuf: null,
  volume: 0.55,
  _last: {},

  get on() { return !HG.save.data || HG.save.data.sound !== false; },

  // 첫 터치에서 호출: AudioContext 생성/재개
  unlock() {
    try {
      if (!this.ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ac = new AC();
        this.master = this.ac.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ac.destination);
        const len = this.ac.sampleRate * 1;
        this.noiseBuf = this.ac.createBuffer(1, len, this.ac.sampleRate);
        const ch = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      }
      if (this.ac.state === 'suspended') this.ac.resume();
    } catch (e) { this.ac = null; }
  },

  toggle() {
    const d = HG.save.data;
    d.sound = !this.on;
    HG.save.persist();
    if (d.sound) { this.unlock(); this.play('tap'); }
  },

  // ── 기본 소리 재료 ──
  // 음(오실레이터): 주파수 f0 → f1 로 미끄러짐
  tone(f0, f1, dur, { type = 'sine', vol = 0.3, delay = 0, attack = 0.005 } = {}) {
    const ac = this.ac;
    const t = ac.currentTime + delay;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  },

  // 잡음: 필터 주파수 f0 → f1 (물보라, 바람, 폭발)
  noise(dur, { vol = 0.3, delay = 0, f0 = 1200, f1 = 400, q = 1, type = 'lowpass', attack = 0.005 } = {}) {
    const ac = this.ac;
    const t = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  },

  // 음 여러 개 순서대로 (반짝이는 효과)
  arp(notes, step, opt = {}) {
    notes.forEach((n, i) => this.tone(n, n, opt.dur || 0.18, { ...opt, delay: (opt.delay || 0) + i * step }));
  },

  // ── 이름 붙은 효과음 ──
  play(name, opt = {}) {
    if (!this.on) return;
    if (!this.ac) this.unlock();
    if (!this.ac || this.ac.state !== 'running') return;
    // 같은 소리가 너무 촘촘히 겹치지 않게
    const now = this.ac.currentTime;
    const gap = { reel: 0.04, tap: 0.03, splashS: 0.05, hitS: 0.05 }[name] || 0.015;
    if (this._last[name] && now - this._last[name] < gap) return;
    this._last[name] = now;
    const S = this.SOUNDS[name];
    if (S) {
      try { S.call(this, opt); } catch (e) { /* 소리 실패는 무시 */ }
    }
  },

  SOUNDS: {
    tap() { this.tone(900, 700, 0.06, { type: 'triangle', vol: 0.12 }); },
    charge(o) { this.tone(300 + o.p * 500, 300 + o.p * 500, 0.05, { type: 'triangle', vol: 0.05 }); },
    cast() {
      this.noise(0.35, { vol: 0.25, f0: 600, f1: 3000, type: 'bandpass', q: 2 });
      this.tone(500, 1400, 0.25, { type: 'sine', vol: 0.06 });
    },
    plop() {
      this.tone(700, 160, 0.16, { vol: 0.28 });
      this.noise(0.18, { vol: 0.1, f0: 2000, f1: 400 });
    },
    nibble() { this.tone(500, 320, 0.07, { vol: 0.15 }); },
    bite() {
      this.tone(420, 180, 0.12, { vol: 0.32 });
      this.tone(420, 180, 0.12, { vol: 0.32, delay: 0.13 });
    },
    hook() {
      this.tone(260, 520, 0.08, { type: 'square', vol: 0.12 });
      this.noise(0.25, { vol: 0.22, f0: 3000, f1: 500 });
    },
    reel(o) { this.tone(1600 + o.t * 900, 1200 + o.t * 700, 0.025, { type: 'square', vol: 0.035 }); },
    struggle() { this.noise(0.3, { vol: 0.2, f0: 2500, f1: 700, type: 'bandpass', q: 1.5 }); },
    warn() { this.tone(1300, 1300, 0.07, { type: 'square', vol: 0.06 }); },
    snap() {
      this.tone(900, 90, 0.35, { type: 'sawtooth', vol: 0.18 });
      this.noise(0.2, { vol: 0.25, f0: 5000, f1: 800, type: 'highpass' });
    },
    escape() { this.tone(900, 200, 0.5, { type: 'triangle', vol: 0.16 }); },
    splashS() { this.noise(0.25, { vol: 0.18, f0: 2200, f1: 500 }); },
    jump() {
      this.noise(0.3, { vol: 0.22, f0: 1500, f1: 4000, type: 'bandpass', q: 1 });
      this.tone(400, 1100, 0.3, { type: 'triangle', vol: 0.1 });
    },
    catch() {
      this.noise(0.4, { vol: 0.25, f0: 3000, f1: 400 });
      this.arp([523, 659, 784, 1047], 0.08, { type: 'triangle', vol: 0.18, dur: 0.22 });
    },
    rare() { this.arp([1047, 1319, 1568, 2093, 2637], 0.06, { type: 'sine', vol: 0.12, dur: 0.3, delay: 0.32 }); },
    golden() {
      this.arp([784, 988, 1175, 1568, 1976, 2349, 3136], 0.055, { type: 'triangle', vol: 0.13, dur: 0.35, delay: 0.32 });
      this.tone(1568, 1568, 0.8, { type: 'sine', vol: 0.06, delay: 0.7 });
    },
    coin() {
      this.tone(1319, 1319, 0.08, { type: 'square', vol: 0.06 });
      this.tone(1976, 1976, 0.25, { type: 'square', vol: 0.06, delay: 0.07 });
    },
    sell() {
      for (let i = 0; i < 6; i++) {
        this.tone(1319, 1319, 0.06, { type: 'square', vol: 0.05, delay: i * 0.07 });
        this.tone(1976, 1976, 0.12, { type: 'square', vol: 0.05, delay: i * 0.07 + 0.05 });
      }
    },
    buy() { this.arp([659, 880, 1319], 0.07, { type: 'triangle', vol: 0.14, dur: 0.2 }); },
    deny() { this.tone(220, 160, 0.18, { type: 'square', vol: 0.08 }); },
    full() { this.arp([700, 560], 0.12, { type: 'triangle', vol: 0.14, dur: 0.16 }); },

    // 무기
    fire_harpoon() {
      this.noise(0.18, { vol: 0.2, f0: 4000, f1: 1200, type: 'bandpass', q: 1 });
      this.tone(300, 120, 0.12, { type: 'triangle', vol: 0.15 });
    },
    fire_slingshot() { this.tone(180, 700, 0.1, { type: 'triangle', vol: 0.2 }); },
    fire_watergun() { this.noise(0.25, { vol: 0.22, f0: 3500, f1: 1500, type: 'bandpass', q: 0.8 }); },
    fire_netgun() {
      this.tone(160, 90, 0.15, { type: 'sine', vol: 0.3 });
      this.noise(0.2, { vol: 0.15, f0: 800, f1: 300 });
    },
    fire_rocket() {
      this.noise(0.6, { vol: 0.25, f0: 300, f1: 2000, type: 'bandpass', q: 0.7 });
      this.tone(120, 400, 0.5, { type: 'sawtooth', vol: 0.07 });
    },
    hitS(o) {
      if (o.type === 'rocket') {
        this.noise(0.9, { vol: 0.45, f0: 1800, f1: 60 });
        this.tone(110, 40, 0.6, { type: 'sine', vol: 0.4 });
      } else if (o.type === 'watergun') {
        this.noise(0.35, { vol: 0.3, f0: 3000, f1: 600 });
      } else {
        this.tone(220, 70, 0.15, { type: 'sine', vol: 0.35 });
        this.noise(0.12, { vol: 0.2, f0: 2500, f1: 600 });
      }
      this.tone(1800, 1800, 0.05, { type: 'square', vol: 0.04, delay: 0.02 });
    },
    miss() { this.tone(500, 250, 0.15, { type: 'sine', vol: 0.12 }); this.noise(0.15, { vol: 0.08, f0: 2000, f1: 500 }); },
    bonk() { this.tone(700, 300, 0.07, { type: 'square', vol: 0.12 }); },
    reload() { this.tone(400, 400, 0.04, { type: 'square', vol: 0.05 }); },

    // 보스
    bossIntro() {
      this.tone(55, 40, 2.0, { type: 'sawtooth', vol: 0.18, attack: 0.3 });
      this.noise(2.0, { vol: 0.2, f0: 200, f1: 80, attack: 0.4 });
      for (let i = 0; i < 3; i++) {
        this.tone(880, 880, 0.18, { type: 'square', vol: 0.08, delay: 0.2 + i * 0.4 });
        this.tone(660, 660, 0.18, { type: 'square', vol: 0.08, delay: 0.4 + i * 0.4 });
      }
    },
    frenzy() {
      this.arp([523, 784, 1047, 1568], 0.05, { type: 'square', vol: 0.09, dur: 0.12 });
      this.noise(0.6, { vol: 0.3, f0: 3000, f1: 300 });
    },
    dive() { this.noise(0.5, { vol: 0.2, f0: 1500, f1: 200 }); this.tone(400, 100, 0.4, { vol: 0.1 }); },
    ink() { this.noise(0.3, { vol: 0.3, f0: 600, f1: 150 }); this.tone(200, 60, 0.25, { vol: 0.2 }); },
    wipe() { this.noise(0.15, { vol: 0.12, f0: 3000, f1: 5000, type: 'bandpass', q: 2 }); },
    grabWarn() { this.tone(300, 600, 0.3, { type: 'sawtooth', vol: 0.08 }); },
    grab() { this.tone(90, 45, 0.4, { type: 'sine', vol: 0.45 }); this.noise(0.4, { vol: 0.3, f0: 1500, f1: 200 }); },
    dark() { this.tone(80, 60, 1.2, { type: 'sine', vol: 0.2, attack: 0.2 }); this.tone(85, 62, 1.2, { type: 'sine', vol: 0.15, attack: 0.2 }); },
    bossWin() {
      this.noise(0.8, { vol: 0.35, f0: 2500, f1: 200 });
      this.arp([392, 523, 659, 784, 1047, 1319, 1568], 0.09, { type: 'square', vol: 0.09, dur: 0.25 });
      this.tone(1047, 1047, 0.9, { type: 'triangle', vol: 0.12, delay: 0.7 });
    },
    unlock() { this.arp([523, 659, 784, 1047, 784, 1047], 0.1, { type: 'triangle', vol: 0.15, dur: 0.22 }); },
    dex() { this.arp([1047, 1319, 1568, 2093], 0.08, { type: 'sine', vol: 0.15, dur: 0.3 }); },
    page() { this.noise(0.08, { vol: 0.08, f0: 4000, f1: 2000, type: 'bandpass', q: 1 }); },
  },
};
