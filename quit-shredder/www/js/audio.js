/* =========================================================================
 * 효과음 — 전부 Web Audio API로 실시간 합성 (외부 파일 없음)
 *  - 모터: 톱니파 2개 + 로우패스. 단단한 걸 갈수록 회전음이 낮아지며 버거워함
 *  - 재질별 '알갱이(grain)'를 초당 수십 번 예약해서 갈리는 질감을 만듦
 *      종이: 고음 노이즈 사각사각 + 가끔 쫘악 찢어짐
 *      플라스틱: 짧은 크랙 '뿌직' 뭉치 + 삐걱
 *      디지털: 삐빅 비트음 + 지직 글리치
 *      금속: 끼기긱 마찰음 + 쨍 금속 공명
 *      콘크리트: 쿵 저음 + 와르르 부서짐
 * ========================================================================= */
var Sfx = (function () {
  var ctx = null, master = null, grindBus = null, noiseBuf = null, crushCurve = null;
  var enabled = true;
  var motor = null, bed = null;
  var grind = { on: false, mat: null, next: 0, level: 0, loadT: 0 };
  var HARD = { paper: 0.1, digital: 0.25, plastic: 0.45, metal: 0.8, concrete: 1 };
  var R = Math.random;

  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 5;
    comp.attack.value = 0.002; comp.release.value = 0.18;
    master = ctx.createGain();
    master.gain.value = enabled ? 0.9 : 0;
    master.connect(comp); comp.connect(ctx.destination);
    grindBus = ctx.createGain(); grindBus.gain.value = 1; grindBus.connect(master);

    // 2초짜리 화이트 노이즈를 한 번 만들어 계속 재사용
    var len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = R() * 2 - 1;

    // 비트크러시 느낌의 계단형 웨이브셰이퍼 (디지털 재질용)
    crushCurve = new Float32Array(256);
    for (var k = 0; k < 256; k++) { var x = k / 128 - 1; crushCurve[k] = Math.round(x * 4) / 4; }

    buildMotor();
    buildBed();
    return ctx;
  }

  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    // iOS: 제스처 안에서 무음 버퍼를 한 번 재생해 오디오 잠금 해제
    var b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, 22050);
    b.connect(ctx.destination); b.start(0);
  }

  function setEnabled(on) {
    enabled = on;
    if (master) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.02);
  }

  function ready() { return ctx && enabled && ctx.state === 'running'; }

  // ---------------------------------------------------------------- 기본 재료
  function noise(t, o) {
    var src = ctx.createBufferSource(); src.buffer = noiseBuf;
    src.playbackRate.value = o.rate || 1;
    var f = ctx.createBiquadFilter(); f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.freq, t); f.Q.value = o.q || 1;
    if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + o.dur);
    var g = ctx.createGain();
    var a = o.attack || 0.002;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.dur);
    var last = f;
    if (o.crush) { var ws = ctx.createWaveShaper(); ws.curve = crushCurve; f.connect(ws); last = ws; }
    src.connect(f); last.connect(g); g.connect(o.dest || master);
    src.start(t, R() * 1.8, a + o.dur + 0.05);
  }

  function tone(t, o) {
    var osc = ctx.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, t);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, t + o.dur);
    var g = ctx.createGain();
    var a = o.attack || 0.003;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.dur);
    var node = osc;
    if (o.filter) {
      var f = ctx.createBiquadFilter(); f.type = o.filter; f.frequency.value = o.ffreq || o.freq; f.Q.value = o.q || 1;
      osc.connect(f); node = f;
    }
    if (o.vib) { // 비브라토 (금속 마찰음)
      var l = ctx.createOscillator(); l.frequency.value = o.vib; var lg = ctx.createGain(); lg.gain.value = o.vibDepth || 50;
      l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + a + o.dur + 0.05);
    }
    node.connect(g); g.connect(o.dest || master);
    osc.start(t); osc.stop(t + a + o.dur + 0.05);
  }

  // ---------------------------------------------------------------- 모터 + 바탕 갈림음
  function buildMotor() {
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), wh = ctx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'sawtooth'; wh.type = 'sine';
    o1.frequency.value = 74; o2.frequency.value = 75.3; wh.frequency.value = 600;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 480; lp.Q.value = 2;
    var g = ctx.createGain(); g.gain.value = 0;
    var wg = ctx.createGain(); wg.gain.value = 0.05;
    // 칼날 회전 덜덜거림 (진폭 변조)
    var am = ctx.createOscillator(); am.frequency.value = 23;
    var amg = ctx.createGain(); amg.gain.value = 0.35;
    var amBase = ctx.createGain(); amBase.gain.value = 1;
    am.connect(amg); amg.connect(amBase.gain);
    o1.connect(lp); o2.connect(lp); wh.connect(wg); wg.connect(lp);
    lp.connect(amBase); amBase.connect(g); g.connect(master);
    o1.start(); o2.start(); wh.start(); am.start();
    motor = { o1: o1, o2: o2, wh: wh, lp: lp, g: g, am: am };
  }

  function buildBed() {
    var src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3000; f.Q.value = 0.8;
    var g = ctx.createGain(); g.gain.value = 0;
    var lfo = ctx.createOscillator(); lfo.frequency.value = 19;
    var lg = ctx.createGain(); lg.gain.value = 0;
    var mod = ctx.createGain(); mod.gain.value = 1;
    lfo.connect(lg); lg.connect(mod.gain);
    src.connect(f); f.connect(mod); mod.connect(g); g.connect(grindBus);
    src.start(); lfo.start();
    bed = { f: f, g: g, lfo: lfo, lg: lg };
  }

  // ---------------------------------------------------------------- 재질별 레시피
  var RECIPES = {
    paper: {
      rate: 40, motor: 76,
      bed: { type: 'bandpass', freq: 3600, q: 0.7, gain: 0.07, lfo: 19, depth: 0.6 },
      grain: function (t) {
        noise(t, { dur: 0.01 + R() * 0.03, freq: 2400 + R() * 3600, q: 1.3, gain: 0.12 + R() * 0.2, rate: 0.8 + R() * 0.6, dest: grindBus });
        if (R() < 0.06) noise(t, { dur: 0.1 + R() * 0.08, freq: 5200, freqEnd: 1700, q: 1.6, gain: 0.22, dest: grindBus }); // 쫘악
      },
    },
    plastic: {
      rate: 12, motor: 66,
      bed: { type: 'bandpass', freq: 1300, q: 1.1, gain: 0.05, lfo: 13, depth: 0.7 },
      grain: function (t) {
        var n = R() < 0.22 ? 3 + Math.floor(R() * 4) : 1;   // 뿌지직 뭉치
        for (var i = 0; i < n; i++) {
          var tt = t + i * (0.014 + R() * 0.02);
          noise(tt, { dur: 0.005 + R() * 0.01, freq: 1800 + R() * 2600, q: 4, gain: 0.45 + R() * 0.2, dest: grindBus });
          noise(tt, { dur: 0.03 + R() * 0.04, type: 'lowpass', freq: 700 + R() * 700, q: 1, gain: 0.22, dest: grindBus });
        }
        if (R() < 0.12) tone(t, { type: 'sawtooth', freq: 230 + R() * 120, freqEnd: 170 + R() * 60, dur: 0.07 + R() * 0.06, gain: 0.05, filter: 'bandpass', ffreq: 900, q: 3, vib: 45, vibDepth: 30, dest: grindBus });
      },
    },
    digital: {
      rate: 14, motor: 70,
      bed: { type: 'bandpass', freq: 2200, q: 2, gain: 0.03, lfo: 31, depth: 0.9 },
      grain: function (t) {
        var notes = [880, 988, 1175, 1319, 1568, 1760, 2093];
        tone(t, { type: 'square', freq: notes[Math.floor(R() * notes.length)], dur: 0.025 + R() * 0.025, gain: 0.045, dest: grindBus });
        if (R() < 0.3) noise(t, { dur: 0.03 + R() * 0.04, type: 'lowpass', freq: 2600, gain: 0.22, crush: true, dest: grindBus });
        if (R() < 0.06) tone(t, { type: 'sine', freq: 1500, freqEnd: 260, dur: 0.12, gain: 0.08, dest: grindBus });
      },
    },
    metal: {
      rate: 8, motor: 56,
      bed: { type: 'bandpass', freq: 4400, q: 5, gain: 0.04, lfo: 27, depth: 0.8 },
      grain: function (t) {
        noise(t, { dur: 0.02, freq: 5500 + R() * 2500, q: 2, gain: 0.28, dest: grindBus });
        var base = 900 + R() * 500; // 쨍- 비조화 공명
        [1, 2.76, 5.4].forEach(function (m, i) {
          tone(t, { freq: base * m, dur: 0.18 + R() * 0.15, gain: 0.05 / (i + 1), dest: grindBus });
        });
        if (R() < 0.35) { // 끼기긱
          var f = 1900 + R() * 1300;
          tone(t, { type: 'sawtooth', freq: f, freqEnd: f * (0.85 + R() * 0.3), dur: 0.16 + R() * 0.3, gain: 0.06, filter: 'bandpass', ffreq: f, q: 9, vib: 35 + R() * 25, vibDepth: 120, dest: grindBus });
        }
      },
    },
    concrete: {
      rate: 8, motor: 50,
      bed: { type: 'lowpass', freq: 260, q: 0.8, gain: 0.18, lfo: 9, depth: 0.5 },
      grain: function (t) {
        tone(t, { freq: 105 + R() * 30, freqEnd: 42, dur: 0.16 + R() * 0.06, gain: 0.45, dest: grindBus });
        noise(t, { dur: 0.08 + R() * 0.14, type: 'lowpass', freq: 700 + R() * 900, gain: 0.32, dest: grindBus });
        if (R() < 0.25) noise(t + 0.02, { dur: 0.015, freq: 2600, q: 2, gain: 0.3, dest: grindBus });
      },
    },
  };

  // 매 프레임 호출: 파쇄 중이면 재질 레시피로 알갱이를 미리 예약
  //  load: 남은 내구도 비율 1→0. 단단한 물건이 막 들어오면 모터가 '우웅' 하고 처졌다가
  //        다 갈려갈수록 회전이 다시 올라감
  //  boosted: 광고 부스트 중이면 모터가 더 높고 날카롭게
  function shredTick(active, mat, intensity, load, boosted) {
    if (!ctx) return;
    var now = ctx.currentTime;
    var rec = RECIPES[mat] || RECIPES.paper;
    if (!active || !enabled) {
      if (grind.on) {
        grind.on = false;
        motor.g.gain.setTargetAtTime(0, now, 0.12);
        motor.o1.frequency.setTargetAtTime(40, now, 0.25);
        motor.o2.frequency.setTargetAtTime(40.6, now, 0.25);
        bed.g.gain.setTargetAtTime(0, now, 0.05);
      }
      return;
    }
    if (!grind.on || grind.mat !== mat) {
      if (!grind.on) { // 모터 기동: 윙- 하고 올라감
        motor.o1.frequency.setValueAtTime(38, now);
        motor.o2.frequency.setValueAtTime(38.8, now);
        grind.next = now + 0.04;
      }
      grind.on = true; grind.mat = mat;
      motor.g.gain.setTargetAtTime(0.11, now, 0.04);
      grind.loadT = 0;
      var b = rec.bed;
      bed.f.type = b.type; bed.f.frequency.setTargetAtTime(b.freq, now, 0.03); bed.f.Q.value = b.q;
      bed.lfo.frequency.setTargetAtTime(b.lfo, now, 0.03);
      bed.lg.gain.setTargetAtTime(b.depth, now, 0.03);
      bed.g.gain.setTargetAtTime(b.gain, now, 0.03);
    }
    // 모터 회전수: 부하에 따라 계속 따라감 (60ms마다 갱신)
    if (now >= grind.loadT) {
      grind.loadT = now + 0.06;
      var bog = 1 - 0.24 * (HARD[mat] || 0.3) * Math.pow(Math.max(0, Math.min(1, load == null ? 0.5 : load)), 0.6);
      var f = rec.motor * bog * (boosted ? 1.16 : 1);
      motor.o1.frequency.setTargetAtTime(f, now, 0.09);
      motor.o2.frequency.setTargetAtTime(f * 1.018, now, 0.09);
      motor.wh.frequency.setTargetAtTime(f * (boosted ? 9.4 : 8.1), now, 0.1);
      motor.lp.frequency.setTargetAtTime(boosted ? 720 : 480, now, 0.1);
    }
    var rate = rec.rate * (0.7 + 0.6 * (intensity || 1)) * (boosted ? 1.25 : 1);
    if (grind.next < now) grind.next = now;
    var horizon = now + 0.08;
    var guard = 0;
    while (grind.next < horizon && guard++ < 12) {
      rec.grain(grind.next);
      grind.next += (1 / rate) * (0.5 + R());
    }
  }

  // ---------------------------------------------------------------- 단발 효과음
  function insert(size) {
    if (!ready()) return;
    var t = ctx.currentTime;
    noise(t, { dur: 0.13, freq: 700, freqEnd: 2800, q: 0.9, gain: 0.12 });          // 슉
    noise(t + 0.11, { dur: 0.04, type: 'lowpass', freq: 900 - size * 80, gain: 0.35 }); // 덜컥
    tone(t + 0.11, { freq: 180 - size * 15, freqEnd: 90, dur: 0.07, gain: 0.18 });
  }

  function land(size) {
    if (!ready()) return;
    var t = ctx.currentTime;
    tone(t, { freq: 210 - size * 25, freqEnd: 120, dur: 0.06, gain: 0.12 });
    noise(t, { dur: 0.03, type: 'lowpass', freq: 1400, gain: 0.08 });
  }

  function push() {
    if (!ready()) return;
    var t = ctx.currentTime;
    tone(t, { freq: 150, freqEnd: 60, dur: 0.09, gain: 0.3 });
    noise(t, { dur: 0.05, type: 'lowpass', freq: 1200, gain: 0.25 });
  }

  // 다 갈렸을 때: 재질별 마무리 + 동전 소리 (콤보가 높을수록 음이 올라감)
  function finish(mat, tier, step) {
    if (!ready()) return;
    var t = ctx.currentTime;
    if (mat === 'paper') noise(t, { dur: 0.22, freq: 4200, freqEnd: 1400, q: 1.2, gain: 0.18 }); // 촤라락
    else if (mat === 'plastic') { noise(t, { dur: 0.012, freq: 3000, q: 3, gain: 0.5 }); noise(t + 0.03, { dur: 0.1, type: 'lowpass', freq: 1100, gain: 0.3 }); }
    else if (mat === 'digital') { tone(t, { type: 'square', freq: 1760, freqEnd: 220, dur: 0.16, gain: 0.07 }); }
    else if (mat === 'metal') { [1, 2.76, 5.4, 8.9].forEach(function (m, i) { tone(t, { freq: 620 * m, dur: 0.6, gain: 0.07 / (i + 1) }); }); }
    else if (mat === 'concrete') { tone(t, { freq: 90, freqEnd: 32, dur: 0.45, gain: 0.6 }); noise(t, { dur: 0.5, type: 'lowpass', freq: 900, freqEnd: 200, gain: 0.4 }); }
    if (tier >= 3) { // 큰 물건: 쿠웅
      tone(t, { freq: 70, freqEnd: 28, dur: 0.5 + tier * 0.1, gain: 0.5 });
      noise(t + 0.02, { dur: 0.6, type: 'lowpass', freq: 600, freqEnd: 120, gain: 0.35 });
    }
    coin(step || 0, t + 0.04, tier);
  }

  function coin(step, t, tier) {
    if (!ready()) return;
    t = t || ctx.currentTime;
    var f = 1046 * Math.pow(2, Math.min(step, 14) / 12);
    var g = 0.09 + Math.min(tier || 1, 5) * 0.012;
    tone(t, { type: 'triangle', freq: f, dur: 0.12, gain: g });
    tone(t + 0.055, { type: 'triangle', freq: f * 1.5, dur: 0.22, gain: g * 0.9 });
    tone(t + 0.055, { freq: f * 3, dur: 0.12, gain: 0.025 });
  }

  function click() {
    if (!ready()) return;
    var t = ctx.currentTime;
    tone(t, { type: 'triangle', freq: 900, freqEnd: 700, dur: 0.04, gain: 0.08 });
  }

  function buy() {
    if (!ready()) return;
    var t = ctx.currentTime;
    noise(t, { dur: 0.05, type: 'highpass', freq: 3000, gain: 0.15 });
    [1318, 1568, 2093].forEach(function (f, i) { tone(t + 0.05 + i * 0.05, { type: 'triangle', freq: f, dur: 0.25, gain: 0.08 }); });
  }

  function error() {
    if (!ready()) return;
    var t = ctx.currentTime;
    tone(t, { type: 'square', freq: 160, dur: 0.07, gain: 0.07, filter: 'lowpass', ffreq: 900 });
    tone(t + 0.1, { type: 'square', freq: 130, dur: 0.1, gain: 0.07, filter: 'lowpass', ffreq: 900 });
  }

  function fanfare() {
    if (!ready()) return;
    var t = ctx.currentTime;
    [523, 659, 784, 1046, 1318].forEach(function (f, i) {
      tone(t + i * 0.08, { type: 'triangle', freq: f, dur: 0.3, gain: 0.1 });
      tone(t + i * 0.08, { type: 'sine', freq: f * 2, dur: 0.2, gain: 0.03 });
    });
  }

  // 광고 부스트 시작: 위로 치솟는 윙- 소리
  function boost() {
    if (!ready()) return;
    var t = ctx.currentTime;
    tone(t, { type: 'sawtooth', freq: 120, freqEnd: 900, dur: 0.55, gain: 0.08, filter: 'lowpass', ffreq: 1800 });
    noise(t, { dur: 0.5, freq: 600, freqEnd: 5000, q: 1.2, gain: 0.12 });
    [784, 1046, 1568].forEach(function (f, i) { tone(t + 0.42 + i * 0.06, { type: 'triangle', freq: f, dur: 0.25, gain: 0.08 }); });
  }

  // 광고 보상 지급: 코인 쏟아지는 소리
  function reward() {
    if (!ready()) return;
    var t = ctx.currentTime;
    for (var i = 0; i < 9; i++) coin(i % 7, t + i * 0.05 + R() * 0.02, 2);
  }

  // 날아간 코인이 위 숫자에 닿을 때 (아주 작게, 너무 자주 울리지 않게)
  var lastTick = 0;
  function tick() {
    if (!ready()) return;
    var t = ctx.currentTime;
    if (t - lastTick < 0.045) return;
    lastTick = t;
    tone(t, { type: 'triangle', freq: 2093 + R() * 400, dur: 0.04, gain: 0.03 });
  }

  // 튜토리얼 말풍선 등장
  function pop() {
    if (!ready()) return;
    var t = ctx.currentTime;
    tone(t, { type: 'sine', freq: 520, freqEnd: 1040, dur: 0.09, gain: 0.08 });
  }

  function compact() {
    if (!ready()) return;
    var t = ctx.currentTime;
    noise(t, { dur: 0.25, type: 'lowpass', freq: 500, freqEnd: 150, gain: 0.3 });
    tone(t, { freq: 120, freqEnd: 50, dur: 0.2, gain: 0.2 });
  }

  return {
    unlock: unlock, setEnabled: setEnabled, shredTick: shredTick,
    insert: insert, land: land, push: push, finish: finish, coin: coin,
    click: click, buy: buy, error: error, fanfare: fanfare, compact: compact,
    boost: boost, reward: reward, tick: tick, pop: pop,
    get ctx() { return ctx; },
  };
})();
