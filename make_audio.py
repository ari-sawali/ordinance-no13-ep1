# make_audio.py — VO (dinormalisasi RMS -18.5) + bed ambient gelap (ducked) + SFX synth.
# Membaca src/cues.json saja. Output: public/mix.wav (full length) + raw_mix.wav
import numpy as np, json, wave, subprocess, re, os
from scipy.signal import butter, sosfilt
np.random.seed(13)
SR = 44100
cues = json.load(open('src/cues.json'))
DUR = cues['dur']; N = int(DUR * SR) + SR
vo = np.zeros((N, 2)); bed = np.zeros((N, 2)); sfxb = np.zeros((N, 2))

def tt(d): return np.arange(int(d * SR)) / SR
def place(buf, sig, t, pan=0.0, gain=1.0):
    i = int(t * SR)
    if i < 0 or i >= N: return
    n = min(len(sig), N - i)
    l = np.cos((pan + 1) * np.pi / 4) * 1.4142; r = np.sin((pan + 1) * np.pi / 4) * 1.4142
    if sig.ndim == 2:
        buf[i:i+n, 0] += sig[:n, 0] * gain; buf[i:i+n, 1] += sig[:n, 1] * gain
    else:
        buf[i:i+n, 0] += sig[:n] * gain * l; buf[i:i+n, 1] += sig[:n] * gain * r
def filt(x, kind, f, order=3): return sosfilt(butter(order, f, btype=kind, fs=SR, output='sos'), x)
def noise(d): return np.random.randn(int(d * SR))

# ---------- VO: ukur RMS tiap segmen, gain ke -18.5 dBFS ----------
def seg_rms_db(path):
    out = subprocess.run(['ffmpeg', '-nostats', '-i', path, '-af', 'astats=metadata=1', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    m = re.findall(r'RMS level dB: (-?[\d.]+|-inf)', out)
    return float(m[-1])
os.makedirs('vo_wav', exist_ok=True)
for s in cues['segs']:
    src = f"vo/{s['file']}"; dst = f"vo_wav/{s['file'].replace('.mp3', '.wav')}"
    gain = -18.5 - seg_rms_db(src)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src,
                    '-af', f'volume={gain:.2f}dB', '-ar', str(SR), '-ac', '2', dst], check=True)
    with wave.open(dst) as w:
        raw = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float64) / 32768.0
    place(vo, raw.reshape(-1, 2), s['at'], 0, 1.0)
    print('vo', s['file'], f"gain {gain:+.2f} dB")

# ---------- bed: pad minor gelap + drone sub ----------
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def chord(name):
    r = NOTE[name[0]]; rest = name[1:]
    minor = rest.startswith('m') and not rest.startswith('maj'); root = 36 + r
    while root < 41: root += 12
    return [440 * 2 ** ((m - 69) / 12) for m in (root, root + (3 if minor else 4), root + 7)]
def pad(freqs, d):
    t = tt(d); s = sum(np.sin(2 * np.pi * f * 2 * det * t) / n ** 1.5 for f in freqs for det in (0.998, 1.002) for n in (1, 2, 3))
    return s * np.minimum(1, t / 1.2) * np.minimum(1, (d - t) / 1.2) / len(freqs)
BAR = 4.0  # 60 BPM x 4 ketuk
bars = cues['music']['bars']
for bi in range(int(DUR / BAR) + 1):
    place(bed, pad(chord(bars[bi % len(bars)]), BAR * 1.05), bi * BAR, 0, 0.34)
# drone A1 pelan sepanjang video + napas
t_all = tt(DUR)
drone = (np.sin(2 * np.pi * 55 * t_all) * 0.5 + np.sin(2 * np.pi * 55 * 1.5 * t_all) * 0.22) * (0.75 + 0.25 * np.sin(2 * np.pi * 0.07 * t_all))
place(bed, drone, 0, 0, 0.16)
# denting music-box jarang (minor, menyeramkan pelan)
for bt, bf in [(6.5, 1318.5), (17.0, 1108.7), (29.5, 1318.5), (38.0, 987.8)]:
    if bt < DUR:
        tb = tt(1.6); bell_s = sum(a * np.sin(2 * np.pi * bf * m * tb) * np.exp(-tb * k) for m, a, k in [(1, 1, 4), (2.76, .4, 7), (5.4, .2, 11)])
        place(bed, bell_s * 0.5, bt, 0.25, 0.20)

# ducking: bed turun -7 dB selama VO aktif (envelope dari jadwal segmen)
duck = np.ones(N)
for s in cues['segs']:
    a = int(max(0, s['at'] - 0.12) * SR); b = int(min(DUR, s['at'] + s['dur'] + 0.18) * SR)
    duck[a:b] = np.minimum(duck[a:b], 0.45)
# haluskan tepi duck
k = int(0.09 * SR); ker = np.hanning(k) / np.sum(np.hanning(k))
duck = np.convolve(duck, ker, mode='same')
bed *= duck[:, None]

# ---------- SFX ----------
def ring(d):
    t = tt(d); am = (np.sin(2 * np.pi * 20 * t) > 0).astype(float) * 0.7 + 0.3
    s = (np.sin(2 * np.pi * 440 * t) + np.sin(2 * np.pi * 480 * t)) * am
    return s * np.minimum(1, t / 0.03) * np.minimum(1, (d - t) / 0.08) * 0.5
def tick_s():
    return filt(noise(.03), 'high', 2800, 2) * np.exp(-tt(.03) * 130)
def sting():
    t = tt(1.8); s = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * 2.2) for f in (110, 116.5, 220, 233, 440 * 1.02))
    nz = np.zeros_like(t); nsrc = filt(noise(1.8), 'low', 420, 2); nz[:len(nsrc)] = nsrc[:len(t)]
    return s * 0.5 + nz * np.exp(-t * 3) * 0.3
def impact():
    t = tt(1.4); return np.sin(2 * np.pi * np.cumsum(26 + 60 * np.exp(-t * 5)) / SR) * np.exp(-t * 2.8)
def bell(f, d=1.2):
    t = tt(d); return sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * kk) for m, a, kk in [(1, 1, 3), (2.76, .5, 5), (5.4, .3, 8)]) * 0.5
def whoosh(d):
    x = noise(d); return filt(x, 'band', [300, 2400], 2) * np.sin(np.pi * np.linspace(0, 1, len(x))) ** 2 * 0.6
for e in cues['sfx']:
    t, ty, g = e['t'], e['type'], e.get('gain', .8)
    if ty == 'ring': place(sfxb, ring(e.get('d', 1.8)), t, 0, g)
    elif ty == 'ticks':
        x = t
        while x < t + e['d']: place(sfxb, tick_s(), x, 0, g); x += e.get('step', 1.0)
    elif ty == 'sting': place(sfxb, sting(), t, 0, g)
    elif ty == 'impact': place(sfxb, impact(), t, 0, g)
    elif ty == 'bell': place(sfxb, bell(e.get('f', 1318)), t, 0, g)
    elif ty == 'whoosh': place(sfxb, whoosh(e.get('d', .45)), t, 0, g)

n = int(DUR * SR)
mix = np.tanh((vo * 1.0 + bed * 0.85 + sfxb * 0.95) * 0.92)[:n]
fo = int(.7 * SR); mix[-fo:] *= np.linspace(1, 0, fo)[:, None]
with wave.open('raw_mix.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes())
print('raw mix ok', n / SR, 'dtk')
