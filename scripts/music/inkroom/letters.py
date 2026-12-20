"""檐下慢信 / Letters Under the Eaves

6/8 chamber miniature. Run scripts/music/vol02/fetch_samples.py once for the
soft Salamander Grand Piano v3 samples (Alexander Holm, CC BY 3.0), or use
--original for the all-synth version. Requires NumPy, SciPy and FFmpeg.
"""
from pathlib import Path
from functools import lru_cache
import argparse
import os
import shutil
import subprocess

import numpy as np
from scipy import signal
from scipy.io import wavfile


ROOT = Path(__file__).resolve().parents[3]
WORK = ROOT / "tmp/eaves-studio"
FILE = ROOT / "public/audio/inkroom/letters-under-the-eaves.mp3"
SR = 44100
TAU = 2 * np.pi
rng = np.random.default_rng(1783)
uniform = rng.uniform


def midi(key):
    return 12 * (1 + int(key[-1])) + "c d ef g a b".index(key[0]) + key.count("#")


def hz(n):
    return 440 * 2 ** ((n - 69) / 12)


def ease(x):
    y = np.clip(x, 0, 1)
    return y * y * (3 - 2 * y)


def air(t, lo, hi):
    filt = signal.butter(2, (lo, hi), "bandpass", fs=SR, output="sos")
    return signal.sosfilt(filt, rng.standard_normal(len(t))).astype("f")


def struck(n, length, v, pluck=False):
    # Stiff strings with independently decaying partials and a slightly
    # mistuned second course. The upper partials lose energy first.
    f = float(hz(n))
    release = .18 if pluck else .30
    t = np.arange(int((length + release) * SR), dtype="f") / SR
    y = np.zeros_like(t)
    hardness = (.6 + v * .6) * (320 / f) ** .16
    stretch = .000035 + .000052 * (f / 360) ** 1.45
    if pluck:
        stretch *= .2
    bend = (.0037 if pluck else .00053) * .047 * (1 - np.exp(-t / .047))
    phase = TAU * f * (t + bend)
    hit = uniform(.18, .24) if pluck else .132 + .008 * np.sin(n)
    tilt = (.88 if pluck else 1.48) / hardness
    for k in range(1, min(24, int(8100 / f)) + 1):
        a = np.sin(np.pi * k * hit) / np.sin(np.pi * hit)
        a *= k ** -tilt / (1 + (f * k / (3150 * hardness)) ** 2)
        if k == 1:
            a *= 1.31 if n > 47 else .86
        # A few narrow resonant bands in the spruce soundboard.
        a *= 1 + .24 * np.cos(f*k / 71) + .12 * np.cos(f*k / 33)
        tau = (1.9 if pluck else 2.9) * (240 / f) ** .39 / k ** .83
        envelope = .7 * np.exp(-t * 2 / tau) + .3 * np.exp(-t * .84 / tau)
        theta = phase * (float(k * np.sqrt(1 + stretch * k*k))) + uniform(-.4, .4)
        wave = np.sin(theta)
        if not pluck and k <= 8 and n > 37:
            wave = .65 * wave + .35 * np.sin(theta + t * k * f * .0038)
        y += (float(a) * envelope) * wave
    y *= ease(t / (.003 if pluck else .008)) * ease((length + release - t) / release)
    # Short contact sounds, played into the resonant body.
    head = t[:int(.18 * SR)]
    knock = air(head, 110, 670) + air(head, 1200, 5100) * (.16 if pluck else .075)
    y[:len(head)] += 1.35 * knock * ease(head / .002) * np.exp(-head * 48)
    return y * v * (280 / f) ** .05


def bow(n, length, v, prev):
    # Cello. Vary bow pressure, starting pitch and vibrato depth within
    # each note. The player's left hand travels briefly between positions.
    t = np.arange(int((length + .26) * SR), dtype="f") / SR
    port = np.clip(prev - n, -2.5, 2.5) if prev else -.15
    vibrato = np.sin(TAU * (t * uniform(4.7, 5.3) + .07 * np.sin(8*t)))
    cents = 13 * ease((t - .09) / .53) * vibrato + 4 * np.sin(5.8*t)
    cents += 100 * port * (1 - ease(t / .092))
    f = float(hz(n))
    theta = (np.cumsum(TAU * f / SR * 2 ** (cents / 1200), dtype="d")).astype("f")
    y = np.zeros_like(t)
    for k in range(1, min(39, int(6800/f))):
        freq = k*f
        gain = .5 + sum(amp / (1 + ((freq - center) / width)**2)
                        for center, width, amp in [(170, 54, .8), (280, 70, 1.3),
                                                   (470, 59, 1), (930, 125, .45),
                                                   (2340, 400, .53)])
        gain *= np.sinc(k / 13.8) / k ** 1.05
        y += float(gain) * np.sin(theta*k + uniform(-1.8, 1.8)) * (1 + .10 * np.sin(t*uniform(4, 19)))
    y += .048 * air(t, 780, 4100)
    env = ease(t / (.21 if prev else .45)) * ease((length+.26-t) / .39)
    return y * env * v * (.78 + .22 * np.sin(3.7*t / length) + .044*np.sin(16*t))


# Bass followed by four fretted notes, ordered for the right hand.
CHORDS = {
    "G":  "g2 d3 b3 d4 a4",
    "Df": "f#2 d3 a3 d4 f#4",
    "Em": "e2 b2 g3 d4 f#4",
    "Bm": "b2 f#3 a3 d4 f#4",
    "C":  "c3 g3 b3 d4 e4",
    "Gb": "b2 d3 g3 b3 d4",
    "Am": "a2 e3 c4 e4 g4",
    "Ds": "d2 a2 g3 c4 e4",
    "D":  "d2 a2 f#3 c4 d4",
    "G6": "g2 d3 g3 b3 e4",
    "Bd": "d3 f#3 a3 b3 d4",
    "Eg": "g2 b2 e3 b3 e4",
    "Fh": "f#2 c3 e3 a3 c4",
    "B7": "b2 f#3 a3 d#4 f#4",
    "Ca": "c3 g3 a3 d4 e4",
    "Cm": "c3 g3 a3 d#4 g4",
    "Gd": "d2 g3 b3 d4 g4",
    "Gm": "g2 d3 a3 b3 d4",
}

# Each token lasts an eighth unless followed by /count. A dash is a rest.
INTRO = [
    ("G", "-/3 b4/2 a4"), ("Df", "f#4/4 -/2"),
    ("Em", "- g4 b4 e5/2 d5"), ("Ds", "a4/3 -/2 d4"),
]
A = [
    ("G", "d5/2 b4 a4 b4 g4"), ("Df", "f#4/3 - d4 a4"),
    ("Em", "b4/2 d5 e5/2 b4"), ("Bm", "a4/4 - g4"),
    ("C", "e4/2 g4 d5/2 c5"), ("Gb", "b4/2 a4 g4/2 d4"),
    ("Am", "e4/2 b4 a4 g4 e4"), ("D", "f#4/4 - d4"),
]
ANSWER = [
    ("G", "d5/2 b4 a4 b4 g4"), ("Df", "a4/2 d5 f#5/2 e5"),
    ("Em", "d5/2 b4 g4/2 a4"), ("Bm", "b4/3 -/2 d5"),
    ("C", "e5/2 d5 b4 c5 g4"), ("D", "a4/2 g4 f#4/2 a4"),
    ("G6", "g4/5 -"), ("B7", "- f#4 a4 b4/2 d#5"),
]
# Leave the centre of the register open for a long, bowed line.
MIDDLE = [
    ("Em", "e5/3 -/3"), ("Bd", "-/3 a4 d5 f#5"),
    ("C", "g5/2 d5 e5/3"), ("Gb", "-/4 b4 d5"),
    ("Am", "e5/3 -/3"), ("Eg", "-/3 g4 b4 e5"),
    ("Fh", "c5/2 b4 a4/2 e4"), ("B7", "f#4/4 -/2"),
    ("Em", "- b4 d5 g5/2 f#5"), ("Df", "e5/2 d5 a4/2 d5"),
    ("G", "b4/3 - d5 g5"), ("Bm", "f#5/4 - d5"),
    ("C", "e5/2 g5 b5/2 a5"), ("Am", "g5/2 e5 d5/2 c5"),
    ("Ds", "a4/2 c5 e5/2 d5"), ("D", "d5/5 -"),
]
INTERLUDE = [
    ("C", "-/3 e5/2 d5"), ("Gb", "b4/3 -/2 d4"),
    ("Am", "e4/2 g4 b4/2 a4"), ("Ds", "g4/2 e4 d4/3"),
]
RETURN = [
    ("G", "d5/2 b4 a4 b4 g4"), ("Df", "a4/2 d5 f#5/2 a5"),
    ("Em", "g5/2 e5 b4/2 d5"), ("Bm", "f#5/3 - d5 b4"),
    ("C", "e5/2 d5 b4 c5 g4"), ("Cm", "d#5/2 d5 c5/2 a4"),
    ("Gd", "b4/2 a4 g4/2 d4"), ("D", "f#4/4 -/2"),
]
CODA = [
    ("Ca", "-/2 g4 e5/2 d5"), ("Gb", "b4/4 - d4"),
    ("Am", "e4/2 b4 a4 g4 e4"), ("D", "f#4/3 -/2 d4"),
    ("G", "d5/2 b4 a4 b4 g4"), ("C", "e4/3 - g4 b4"),
    ("Gm", "g4/6"), ("Gm", "-/6"),
]
SCORE = INTRO + A + ANSWER + MIDDLE + INTERLUDE + A + RETURN + CODA

# The cello enters first in answer to the keys, then takes the lead.
CELLO = {
    12: "g3/5 a3", 13: "d3/4 -/2", 14: "e3/3 g3/3", 15: "f#3/5 -",
    16: "g3/3 e3/3", 17: "d3/2 e3 f#3/2 d3", 18: "b2/4 -/2", 19: "-/3 b2/3",
    20: "e3/3 f#3/2 g3", 21: "b3/4 a3/2", 22: "g3/3 e3/2 d3", 23: "b2/5 -",
    24: "c3/2 e3 a3/2 g3", 25: "b3/3 g3/2 e3", 26: "a3/3 c4/2 b3", 27: "b3/4 -/2",
    28: "g3/2 b3 e4/3", 29: "d4/3 a3/3", 30: "b3/3 d4/2 b3", 31: "a3/5 -",
    32: "g3/2 b3 c4/2 b3", 33: "a3/2 g3 e3/3", 34: "g3/4 e3/2", 35: "f#3/4 -/2",
    36: "e3/6", 37: "d3/4 -/2", 38: "c3/4 e3/2", 39: "d3/5 -",
    44: "-/3 g3/3", 45: "d3/3 g3/3", 46: "c3/2 e3 a3/3", 47: "a3/2 g3 f#3/3",
    48: "g3/3 d4/3", 49: "d4/3 a3/3", 50: "b3/3 g3/2 e3", 51: "f#3/5 -",
    52: "g3/2 e3 c3/3", 53: "d#3/2 g3 a3/3", 54: "g3/3 b2/3", 55: "d3/5 -",
    56: "c3/5 -", 57: "b2/5 -", 58: "a2/4 c3/2", 59: "d3/4 -/2",
    60: "g2/6",
}


def line(notes):
    pos = 0
    for token in notes.split():
        key, _, value = token.partition("/")
        length = int(value or 1)
        yield pos, key, length
        pos += length
    assert pos == 6, notes


def room(dry):
    # Early reflections from mismatched walls and a diffuse, dark tail.
    t = np.arange(3 * SR, dtype="f") / SR
    wet = np.zeros_like(dry)
    center = dry.mean(axis=0)
    for ch in range(2):
        late = (air(t, 120, 5200) * np.exp(-t*4.1) +
                air(t, 210, 1850) * np.exp(-t*3.2)) * ease((t-.026)/.056)
        ir = late * (.27 / np.linalg.norm(late))
        ir[(SR * np.array([.013, .022, .039, .057, .081]) +
            uniform(0, .009*SR, 5)).astype(int)] += [.13, -.09, .11, .064, -.054]
        wet[ch] = signal.oaconvolve(center, ir)[:len(center)]
    return dry + wet


@lru_cache(maxsize=12)
def sample(root):
    name = {0: "C", 3: "D#", 6: "F#", 9: "A"}[root % 12]
    path = ROOT / "tmp/inkroam-vol02-samples" / f"{name}{root // 12 - 1}v4.flac"
    data = subprocess.check_output([ffmpeg, "-v", "error", "-i", str(path), "-t", "9",
                                    "-ac", "1", "-ar", str(SR), "-f", "f32le", "pipe:1"])
    x = np.frombuffer(data, dtype="<f4")
    first = np.flatnonzero(np.abs(x) > .003 * np.max(np.abs(x)))[0]
    return x[max(0, first - int(.003 * SR)):]


@lru_cache(maxsize=40)
def pitched(n):
    root = min(range(48, 82, 3), key=lambda k: abs(k - n))
    return signal.resample_poly(sample(root), 1024, round(1024 * 2**((n-root)/12)))


def piano(n, length, velocity):
    # Preserve the RNG sequence and the original phrase dynamics. The dry
    # synth serves as a level reference, including for notes below sample C3.
    ref = struck(n, length, velocity)
    if args.original:
        return ref
    release = .48 if n < 50 else .63
    x = pitched(n)[:round((length + release) * SR)]
    t = np.arange(len(x), dtype="f") / SR
    # Round the hammer attack and let the upper partials recede first.
    cutoff = 1850 + 1600 * velocity
    soft = signal.sosfilt(signal.butter(2, cutoff, fs=SR, output="sos"), x)
    y = (soft + .18 * (x-soft) * np.exp(-8*t)) * ease(t/.007)
    y *= ease((length + release - t)/release)
    count = min(len(ref), int(.5*SR))
    gain = np.linalg.norm(ref[:count]) / max(1e-8, np.linalg.norm(y[:count]))
    return (y * gain * (1.02 if n < 50 else .94)).astype("f")


def render(bars):
    # Each bar has its own breath. The second dotted quarter pushes forward.
    durations = []
    for i in range(bars):
        base = 2.03 + .047*np.cos(i*.81)
        if i in (3, 11, 18, 27, 35, 39, 47, 55, 59):
            base += .16
        if 28 <= i < 35:
            base -= .14
        if i >= 60:
            base += (i - 59) * .19
        durations.extend(base / 6 * np.array([1.04, .99, 1, 1.016, .956, .998]))
    starts = np.r_[0, np.cumsum(durations)] + .32
    mix = np.zeros((2, int((starts[-1] + 3.5) * SR)), dtype="f")

    def put(sec, track, pan):
        i = int(sec * SR)
        end = min(i+len(track), mix.shape[1])
        for ch, side in enumerate((-1, 1)):
            mix[ch, i:end] += track[:end-i] * np.sqrt(1+pan*side)

    prev = None
    for i, (name, melody) in enumerate(SCORE[:bars]):
        bar = i*6
        dynamic = np.interp(i, [0, 4, 11, 14, 18, 20, 27, 32, 35, 36, 40, 48, 50, 55, 60, 63],
                            [.74, .91, .75, 1, .73, .8, .70, 1.17, .78, .57, .88, 1.04, 1.12, .74, .78, .43])
        chord = list(map(midi, CHORDS[name].split()))
        # Low piano and nylon arpeggio. Vary the placement of the thumb.
        patterns = [[1,2,3,4,3,2], [1,2,3,1,2,3], [1,2,-1,3,2,1], [1,2,3,2,1,-1]]
        pattern = patterns[i % 4]
        if i < 4 or 36 <= i < 40 or i >= 56:
            pattern = [1,2,-1,3,-1,-1]
        if i == 62:
            pattern = [1,2,3,4,-1,-1]
        elif i == 63:
            break
        bass = chord[0]
        put(starts[bar]-.011, piano(bass, 4.5 if i == 62 else 1.85, dynamic*.315), -.14)
        for j, idx in enumerate(pattern):
            if idx < 0:
                continue
            note = chord[idx]
            vel = [.39, .30, .28, .35, .24, .21][j] * dynamic * uniform(.88,1.12)
            put(starts[bar+j]+uniform(.005,.033), struck(note, min(1.28, starts[bar+6]-starts[bar+j]), vel*.85, True), -.40)
        for j, key, length in line(melody):
            if key == "-":
                continue
            note = midi(key)
            vel = [.80, .63, .66, .77, .60, .58][j] * dynamic * uniform(.93,1.07)
            duration = starts[bar+j+length] - starts[bar+j] + .11
            if i == 62:
                duration = 4.65
            when = starts[bar+j]+uniform(.013,.043)
            put(when, piano(note, duration, vel * min(1., 2**((75-note)/32))), .05 + (note-70)*.016)
            if (12 <= i <= 17 or 28 <= i < 36 or 48 <= i < 56) and j in (0,3) and length >= 2:
                lower = max(n for n in chord if n <= note-3)
                put(when-.017, piano(lower, duration, vel*.36), -.04)
        if i in CELLO:
            for j, key, length in line(CELLO[i]):
                if key == "-":
                    prev = None
                    continue
                note = midi(key)
                duration = starts[bar+j+length] - starts[bar+j]
                vel = dynamic * (.39 if 20 <= i < 36 else .24)
                put(starts[bar+j]-.066, bow(note, duration, vel, prev), .39)
                prev = note
        else:
            prev = None
    # Keep some headroom for a quiet reading room.
    y = room(mix)
    y = signal.sosfilt(signal.butter(2, 40, "high", fs=SR, output="sos"), y)
    y = np.tanh(y*.19)
    y *= .56 / np.max(np.abs(y))
    y[:, -SR*2:] *= np.linspace(1, 0, SR*2)
    return y.T.astype("f")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview", type=int, metavar="BARS")
    parser.add_argument("--original", action="store_true")
    args = parser.parse_args()
    ffmpeg = os.getenv("FFMPEG") or shutil.which("ffmpeg") or "D:/ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe"
    if args.original:
        FILE = WORK / "letters-original.mp3"
    WORK.mkdir(parents=True, exist_ok=True)
    wave = WORK / ("preview.wav" if args.preview else "letters.wav")
    data = render(args.preview or len(SCORE))
    wavfile.write(wave, SR, data)
    print(wave, len(data)/SR, "seconds", flush=True)
    if not args.preview:
        credits = [] if args.original else ["-metadata", "comment=Salamander Grand Piano v3 by Alexander Holm, CC BY 3.0. Soft samples adapted for InkRoom. See CREDITS.txt."]
        FILE.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(wave), "-c:a", "libmp3lame",
                        "-b:a", "192k", "-metadata", "title=檐下慢信", "-metadata", "artist=InkRoom", *credits, str(FILE)], check=True)
        assert FILE.stat().st_size < 4_000_000
        print(FILE, FILE.stat().st_size, "bytes")
