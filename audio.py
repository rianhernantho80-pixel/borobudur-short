#!/usr/bin/env python3
"""Music bed + SFX stems for 'Bagaimana Candi Borobudur Dibangun?'. Writes music.wav and sfx.wav only; mix.py sets the levels."""
import numpy as np, wave

SR = 48000
TOTAL = 2370
DUR = TOTAL / 30
N = int(DUR * SR)
rng = np.random.default_rng(11)
F = lambda f: f / 30
midi = lambda m: 440 * 2 ** ((m - 69) / 12)

def env(n, a=0.005, r=0.2):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / r)
def lp_fast(x, cutoff):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / (1 + (f / cutoff) ** 4); return np.fft.irfft(X, len(x)).astype(np.float32)
def hp_fast(x, cutoff):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 - 1 / (1 + (f / cutoff) ** 4); return np.fft.irfft(X, len(x)).astype(np.float32)
def place(buf, sig, t0, gain=1.0):
    i = int(t0 * SR); j = min(N, i + len(sig))
    if 0 <= i < N and j > i: buf[i:j] += sig[: j - i] * gain
def noise(d): return rng.standard_normal(int(d * SR)).astype(np.float32)

# ---------------- music: slow gamelan-like metallophone over a warm drone ----------------
music = np.zeros(N, np.float32)
MUSIC_END = 74.0                         # music stops as the last sentence begins
def bell(f, dur=1.6):
    n = int(dur * SR); t = np.arange(n) / SR
    s = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * k) for m, a, k in [(1, 1.0, 2.6), (2.76, 0.45, 4.5), (5.4, 0.2, 7.0), (0.5, 0.35, 1.8)])
    return (s * np.minimum(1, t / 0.004)).astype(np.float32)
def gong(f=55, dur=3.0):
    n = int(dur * SR); t = np.arange(n) / SR
    return ((np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2.02 * t)) * np.exp(-t * 1.1) * np.minimum(1, t / 0.02)).astype(np.float32)
def kendang(d=0.3):
    n = int(d * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * np.cumsum(70 + 80 * np.exp(-t * 28)) / SR) * np.exp(-t * 11)).astype(np.float32)
scale = [57, 59, 62, 64, 66, 69, 71, 74]            # pentatonic-ish
cell = [0, 2, 4, 2, 5, 4, 2, 1, 0, 3, 4, 6, 5, 4, 2, 3]
BPM = 76; beat = 60 / BPM
tt, k = 0.0, 0
while tt < MUSIC_END:
    dens = 1 if tt < 36 else 2                         # a little busier while the tiers rise
    for sub in range(dens):
        ts = tt + sub * beat / dens
        if ts >= MUSIC_END: break
        idx = cell[(k * dens + sub) % len(cell)]
        place(music, bell(midi(scale[idx] + 12)), ts, 0.30 if sub == 0 else 0.18)
    if k % 4 == 0: place(music, bell(midi(scale[cell[(k // 4) % len(cell)] % 5] ), 3.0), tt, 0.35)
    if 18 <= tt < MUSIC_END and k % 2 == 0: place(music, kendang(), tt, 0.5)
    if k % 8 == 0: place(music, gong(), tt, 0.5)
    k += 1; tt += beat
i0 = int((MUSIC_END - 0.1) * SR); music[i0:] *= np.linspace(1, 0, N - i0) ** 6
# drone: low and soft, continues to the end (the "twist" bed)
td = np.arange(N) / SR
drone = (np.sin(2 * np.pi * 55 * td) + 0.5 * np.sin(2 * np.pi * 82.4 * td) + 0.25 * np.sin(2 * np.pi * 110 * td)) * (0.65 + 0.35 * np.sin(2 * np.pi * td / 9) ** 2)
drone = lp_fast(drone.astype(np.float32), 500) * np.minimum(1, td / 2.0)
music += drone * 0.25

# ---------------- sfx ----------------
sfx = np.zeros(N, np.float32)
def thunk(f0=90, d=0.3):
    n = int(d * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f0 * t * (1 + 0.6 * np.exp(-t * 40))) * np.exp(-t * 14) + lp_fast(noise(d), 1200) * np.exp(-t * 30) * 0.5).astype(np.float32)
def whoosh(d=0.6):
    n = int(d * SR); t = np.arange(n) / SR
    return (lp_fast(noise(d), 1500) * np.sin(np.pi * t / d) ** 2 * 0.6).astype(np.float32)
def chisel():
    n = int(0.25 * SR); t = np.arange(n) / SR
    click = hp_fast(noise(0.25), 2500) * np.exp(-t * 70) * 0.8
    ring = np.sin(2 * np.pi * 2300 * t) * np.exp(-t * 30) * 0.35
    return (click + ring).astype(np.float32)
def rumble(d):
    n = int(d * SR); t = np.arange(n) / SR
    return (lp_fast(noise(d), 160) * 3 * np.minimum(1, t / 0.1) * np.exp(-t / (d * 0.5))).astype(np.float32)
def ting():
    n = int(1.6 * SR); t = np.arange(n) / SR
    return (sum(np.sin(2 * np.pi * f * t) * np.exp(-t * k) for f, k in [(2093, 3.5), (3136, 5), (4186, 7)]) * 0.3).astype(np.float32)
def sting():
    n = int(2.4 * SR); t = np.arange(n) / SR
    low = np.sin(2 * np.pi * 41 * t) * np.exp(-t * 1.3) * 1.2
    hit = lp_fast(noise(2.4), 900) * np.exp(-t * 5) * 0.8
    return (low + hit).astype(np.float32)
def steps(d):
    out = np.zeros(int(d * SR), np.float32)
    for i in range(int(d / 0.55)): out[int(i * 0.55 * SR): int(i * 0.55 * SR) + int(0.12 * SR)] += (lp_fast(noise(0.12), 700) * np.exp(-np.arange(int(0.12 * SR)) / SR * 40) * 0.5)[: len(out[int(i * 0.55 * SR): int(i * 0.55 * SR) + int(0.12 * SR)])]
    return out
def wind(d):
    n = int(d * SR); t = np.arange(n) / SR
    return (lp_fast(noise(d), 700) * (0.4 + 0.3 * np.sin(2 * np.pi * 0.3 * t) ** 2) * np.minimum(1, t / 1.5) * np.minimum(1, (d - t) / 1.5)).astype(np.float32)

place(sfx, wind(DUR - 1), 0.5, 0.25)                               # morning air under everything
place(sfx, whoosh(0.8), F(0), 0.4)                                 # hook crane
place(sfx, whoosh(0.7), F(60), 0.5)                                # cut to the stone pile
for tf in range(78, 340, 26): place(sfx, thunk(rng.uniform(70, 100), 0.3), F(tf), 0.5)   # stones landing on the pile
place(sfx, whoosh(0.9), F(356), 0.8); place(sfx, ting(), F(362), 0.6)  # reveal of Borobudur
place(sfx, whoosh(0.6), F(558), 0.7)                               # time jump
place(sfx, steps(5.5), F(752), 0.5)
for tf in range(750, 894, 18): place(sfx, chisel(), F(tf), 0.4)    # masons chiselling
place(sfx, whoosh(0.5), F(893), 0.4)
place(sfx, rumble(0.9), F(975), 0.5)
place(sfx, thunk(70, 0.5), F(1008), 1.0)                           # the blocks lock together
place(sfx, ting(), F(1012), 0.4)
place(sfx, whoosh(0.6), F(1098), 0.5)
place(sfx, whoosh(0.7), F(1186), 0.7)                              # explanation cut
for i in range(6): place(sfx, thunk(65 + i * 4, 0.35), F(1192 if i == 0 else 1283 + (i - 1) * 13 + 8), 0.8)   # six square terraces
for j in range(3): place(sfx, thunk(120 + j * 25, 0.3), F(1356 + j * 16 + 8), 0.7)                            # three round terraces
place(sfx, rumble(1.2), F(1283), 0.5)
place(sfx, ting(), F(1448), 0.9)                                   # main stupa
place(sfx, whoosh(0.6), F(1488), 0.5)
for tf in range(1498, 1672, 16): place(sfx, chisel(), F(tf), 0.45)  # relief carving
place(sfx, whoosh(0.5), F(1674), 0.4)
place(sfx, whoosh(1.2), F(1925), 0.5)                              # long pull back
place(sfx, sting(), 74.1, 0.9)                                     # last sentence
place(sfx, ting(), F(2346), 0.6)                                   # final light

def save(name, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(name, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
pk = lambda x: max(1e-6, float(np.abs(x).max()))
save("music.wav", music / pk(music) * 0.9); save("sfx.wav", sfx / pk(sfx) * 0.9)
print("stems ok", round(len(music) / SR, 2), "s")
