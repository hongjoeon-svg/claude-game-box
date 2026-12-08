#!/usr/bin/env python3
"""저작권 걱정 없는 예제 음원 생성기 (numpy로 직접 합성 → ffmpeg로 mp3).
음원 파일 재생·offsetMs 동작 확인용. 105 BPM, 맨 앞 420ms 무음 뒤 첫 박.
실행: python3 scripts/make-sample-music.py  → music/sample-105bpm.mp3
"""
import subprocess, wave, os
import numpy as np

SR = 44100
BPM = 105
LEAD = 0.42          # 첫 박 전 무음(초) → 채보 offsetMs = 420
BEATS = 64
SPB = 60 / BPM
total = LEAD + BEATS * SPB + 2.0
out = np.zeros(int(total * SR))
rng = np.random.default_rng(7)

def add(sig, t, gain=1.0):
    i = int(round(t * SR))
    j = min(len(out), i + len(sig))
    out[i:j] += sig[: j - i] * gain

def env(n, attack, decay):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(attack, 1e-4)) * np.exp(-t / decay)

def kick():
    n = int(0.35 * SR); t = np.arange(n) / SR
    f = 45 + 110 * np.exp(-t / 0.03)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.12)

def snare():
    n = int(0.2 * SR)
    noise = rng.standard_normal(n)
    noise = np.convolve(noise, [1, -1], 'same')  # 간단 하이패스
    t = np.arange(n) / SR
    return (0.6 * noise + 0.5 * np.sin(2 * np.pi * 190 * t)) * env(n, 0.001, 0.05)

def hat(open_=False):
    n = int((0.15 if open_ else 0.04) * SR)
    x = np.diff(rng.standard_normal(n + 1))
    return x * env(n, 0.001, 0.04 if open_ else 0.012)

def tone(freq, dur, wave_='saw', decay=0.25):
    n = int(dur * SR); t = np.arange(n) / SR
    if wave_ == 'saw':
        x = 2 * ((freq * t) % 1) - 1
    elif wave_ == 'square':
        x = np.sign(np.sin(2 * np.pi * freq * t))
    else:
        x = np.sin(2 * np.pi * freq * t)
    return x * env(n, 0.005, decay)

# Dm - Bb - F - C (각 1마디), 마이너 느낌의 사무실 BGM
roots = [73.42, 58.27, 87.31, 65.41]
lead_notes = [  # (박, 반음 오프셋 from D4)
    (0, 0), (1.5, 3), (2, 5), (3, 3), (4, 7), (5.5, 5), (6, 3), (7, 0),
    (8, -2), (9.5, 0), (10, 3), (11, 5), (12, 7), (13, 10), (14, 7), (15, 5),
]
D4 = 293.66
for b in range(BEATS):
    t = LEAD + b * SPB
    bar, inbar = divmod(b, 4)
    if b < 4:
        add(tone(1568 if inbar == 0 else 1175, 0.06, 'sine', 0.02), t, 0.35)  # 카운트인
        continue
    add(kick(), t, 0.9 if inbar in (0, 2) else 0.0)
    if inbar in (1, 3):
        add(snare(), t, 0.35)
    add(hat(), t, 0.12)
    add(hat(inbar == 3), t + SPB / 2, 0.08)
    r = roots[bar % 4]
    add(tone(r, SPB * 0.8, 'saw', 0.18), t, 0.22)
    add(tone(r * 2, SPB * 0.3, 'saw', 0.08), t + SPB * 0.5, 0.12)
# 멜로디는 따로 (16박 프레이즈 반복, 17번째 박부터)
for start in range(16, BEATS - 8, 16):
    for beat, semi in lead_notes:
        add(tone(D4 * 2 ** (semi / 12), SPB * 0.45, 'square', 0.12), LEAD + (start + beat) * SPB, 0.05)

out = out / np.max(np.abs(out)) * 0.85
here = os.path.dirname(os.path.abspath(__file__))
wav = os.path.join(here, '..', 'music', 'sample-105bpm.wav')
mp3 = os.path.join(here, '..', 'music', 'sample-105bpm.mp3')
with wave.open(wav, 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((out * 32767).astype('<i2').tobytes())
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '96k', mp3], check=True)
os.remove(wav)
print('→', os.path.normpath(mp3))
