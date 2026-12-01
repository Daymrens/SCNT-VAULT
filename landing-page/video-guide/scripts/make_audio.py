#!/usr/bin/env python3
"""Generate narration + music bed and mix them into the current-site demo videos."""
import asyncio
import json
import math
import os
import subprocess
import sys

import numpy as np
import soundfile as sf
from scipy.signal import fftconvolve
import edge_tts

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(BASE, "source", "audio", "narration")
MUSIC_DIR = os.path.join(BASE, "source", "audio", "music")
REC = os.path.join(BASE, "source", "silent-mp4")
ROOT_RAW = os.path.join(BASE, "source", "raw-webm")
TIMINGS = os.path.join(BASE, "source", "timings")
DELIVER = os.path.join(BASE, "deliverables", "masters-16x9")
VOICE = "en-US-JennyNeural"
RATE = "+4%"

FLOWS = {
    "customer": {
        "first_caption_old": 2.16,
        "segments": [
            (1000, "Your signature scent is a few taps away."),
            (4400, "Start in the vault. Browse over seventy-six scents, or search by name or note."),
            (12400, "Tap a bottle to see the details and scent notes."),
            (16100, "Add it to your bag. Easy."),
            (19200, "Review your items and the total here."),
            (22200, "No payment is taken at checkout."),
            (25300, "Fill in your name, contact details and delivery address so we can confirm with you."),
            (31700, "Place your order. We check availability and email your invoice."),
            (37600, "That's it - we'll confirm by email soon. Happy sniffing!"),
        ],
    },
    "reseller": {
        "first_caption_old": 1.85,
        "segments": [
            (1000, "Want to resell SCNT Vault?"),
            (4000, "Here's how it works for resellers."),
            (8300, "Already a reseller? Sign in with your email."),
            (12250, "See your price, catalog and order history."),
            (15800, "New here? Tap ask about reselling and send us a quick inquiry. We'll walk you through the packages and pricing."),
            (24800, "Add your details and send the message."),
            (28700, "We'll be in touch soon - make fragrance your next thing."),
        ],
    },
}


def run(cmd):
    print("+", " ".join(str(c) for c in cmd))
    subprocess.run([str(c) for c in cmd], check=True)


def probe(path):
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=nw=1:nk=1", str(path),
    ], text=True)
    return float(out.strip())


async def make_narration(name, segments):
    paths = []
    for i, (start, text) in enumerate(segments):
        out = os.path.join(AUDIO, f"hd-{name}-{i:02d}.mp3")
        if not os.path.exists(out):
            await edge_tts.Communicate(text, VOICE, rate=RATE).save(out)
        paths.append({"path": out, "start_ms": start, "text": text,
                      "duration": round(probe(out), 2)})
    return paths


def make_music(duration, out_path):
    sr = 44100
    n = int(duration * sr)
    t = np.arange(n, dtype=np.float64) / sr
    left = np.zeros(n)
    right = np.zeros(n)

    bpm = 92.0
    beat = 60.0 / bpm
    bar = 4 * beat

    # Warm, luxurious 7th-chord loop: Am7 - Fmaj7 - Cmaj7 - G6
    chords = [
        ([220.00, 261.63, 329.63, 392.00], 110.00),
        ([174.61, 220.00, 261.63, 329.63], 87.31),
        ([261.63, 329.63, 392.00, 493.88], 130.81),
        ([196.00, 246.94, 293.66, 329.63], 98.00),
    ]
    rng = np.random.default_rng(7)

    def add(sig, start, stop, gain=1.0, pan=0.5):
        a, b = max(0, start), min(n, stop)
        if b <= a:
            return
        seg = sig[:(b - a)]
        left[a:b] += seg * (1.0 - pan) * gain
        right[a:b] += seg * pan * gain

    bar_count = int(math.ceil(duration / bar)) + 1
    for bi in range(bar_count):
        chord, bass_freq = chords[bi % len(chords)]
        s = int(bi * bar * sr)
        e = int((bi + 1) * bar * sr)
        if s >= n:
            break
        length = min(e, n) - s
        lt = np.arange(length, dtype=np.float64) / sr
        env = np.minimum(lt / 0.28, 1.0) * np.minimum((length / sr - lt) / 0.55, 1.0)
        env = np.clip(env, 0, 1)

        # Pad: detuned sine stack
        pad = np.zeros(length)
        for f in chord:
            for detune, amp in ((1.0, 1.0), (1.0025, 0.6), (0.9975, 0.6)):
                w = 2 * np.pi * f * detune * lt
                pad += amp * (np.sin(w) + 0.30 * np.sin(2 * w) + 0.10 * np.sin(3 * w))
        pad *= env * 0.045
        add(pad, s, e, pan=0.5)

        # Bass on beats 1 and 3
        for bnum in (0, 2):
            bs = s + int(bnum * beat * sr)
            blen = min(int(beat * 1.8 * sr), n - bs)
            if blen <= 0:
                continue
            bt = np.arange(blen) / sr
            w = 2 * np.pi * bass_freq * bt
            bass = (np.sin(w) + 0.22 * np.sin(2 * w)) * np.exp(-2.6 * bt)
            add(bass * 0.17, bs, bs + blen, pan=0.5)

        # Plucked arpeggio, 8ths, up/down
        for k in range(8):
            ns = s + int(k * beat / 2 * sr)
            nlen = min(int(0.34 * sr), n - ns)
            if nlen <= 0:
                continue
            nt = np.arange(nlen) / sr
            f = chord[k % 4] * (2 if k in (3, 7) else 1)
            w = 2 * np.pi * f * nt
            pluck = (np.sin(w) + 0.28 * np.sin(2 * w) + 0.12 * np.sin(3 * w)) * np.exp(-7.5 * nt)
            add(pluck * 0.055, ns, ns + nlen, pan=0.38 if k % 2 else 0.62)

        # Soft kick + hat
        for bnum in range(4):
            ks = s + int(bnum * beat * sr)
            klen = min(int(0.30 * sr), n - ks)
            if klen <= 0:
                continue
            kt = np.arange(klen) / sr
            freq = 125 * np.exp(-28 * kt) + 48
            kick = np.sin(2 * np.pi * freq * kt) * np.exp(-11 * kt)
            if bnum % 2 == 0:
                add(kick * 0.26, ks, ks + klen, pan=0.5)
            for sub in (0, 1):
                hs = ks + int(sub * beat / 2 * sr)
                hlen = min(int(0.07 * sr), n - hs)
                if hlen <= 0:
                    continue
                noise = rng.standard_normal(hlen)
                hp = np.diff(np.concatenate(([0.0], noise)))
                hat = hp * np.exp(-55 * np.arange(hlen) / sr)
                add(hat * 0.018, hs, hs + hlen, pan=0.62 if sub else 0.38)

    # Gentle plate-ish reverb on a copy of the whole bed
    ir_len = int(0.9 * sr)
    ir = rng.standard_normal(ir_len) * np.exp(-4.2 * np.arange(ir_len) / sr)
    ir /= np.linalg.norm(ir)
    wet_l = fftconvolve(left, ir)[:n] * 0.10
    wet_r = fftconvolve(right, ir)[:n] * 0.10
    left += wet_l
    right += wet_r

    # Fades and level (sits quietly under the voice)
    fi = int(1.4 * sr)
    fo = int(2.2 * sr)
    left[:fi] *= np.linspace(0, 1, fi)
    right[:fi] *= np.linspace(0, 1, fi)
    left[-fo:] *= np.linspace(1, 0, fo)
    right[-fo:] *= np.linspace(1, 0, fo)

    peak = max(np.max(np.abs(left)), np.max(np.abs(right))) or 1.0
    gain = 0.28 / peak
    stereo = np.stack([left * gain, right * gain], axis=1).astype(np.float32)
    sf.write(out_path, stereo, sr, subtype="PCM_16")
    return out_path


def mix(name, cfg, narration):
    silent_mp4 = os.path.join(REC, f"{name}-hd.mp4")

    music = os.path.join(MUSIC_DIR, f"{name}-hd-music.wav")
    make_music(cfg["duration"], music)

    cmd = ["ffmpeg", "-y", "-v", "error", "-i", silent_mp4, "-i", music]
    for seg in narration:
        cmd += ["-i", seg["path"]]

    filter_parts = [
        f"[1:a]atrim=0:{cfg['duration']},asetpts=PTS-STARTPTS,volume=1.0[music]"
    ]
    labels = ["[music]"]
    for i, seg in enumerate(narration):
        ms = seg["start_ms"]
        if i + 1 < len(narration):
            allowed = (narration[i + 1]["start_ms"] - ms - 250) / 1000.0
        else:
            allowed = cfg["duration"] - (ms / 1000.0) - 0.1
        tempo = 1.0
        if seg["duration"] > allowed > 0:
            tempo = min(seg["duration"] / allowed, 1.30)
        seg["tempo"] = round(tempo, 3)
        chain = f"[{i + 2}:a]"
        if tempo > 1.005:
            chain += f"atempo={tempo:.3f},"
        chain += f"adelay={ms}|{ms},volume=1.15[v{i}]"
        filter_parts.append(chain)
        labels.append(f"[v{i}]")
    n_inputs = len(labels)
    filter_parts.append("[0:v]fps=60[v60]")
    filter_parts.append("".join(labels) + f"amix=inputs={n_inputs}:duration=longest:normalize=0[mix]")
    filter_parts.append("[mix]loudnorm=I=-14:TP=-1.5:LRA=7,aresample=48000[a]")

    os.makedirs(DELIVER, exist_ok=True)
    out = os.path.join(DELIVER, f"{name}-hd-vo.mp4")
    cmd += ["-filter_complex", ";".join(filter_parts),
            "-map", "[v60]", "-map", "[a]",
            "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
            "-r", "60", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
            "-movflags", "+faststart", "-shortest", out]
    run(cmd)

    print(f"Narration timing for {name}:")
    for seg in narration:
        print(f"  {seg['start_ms']/1000:5.1f}s  {seg['duration']:4.1f}s  tempo={seg.get('tempo', 1.0):.2f}  {seg['text'][:55]}")
    return out


async def main():
    os.makedirs(AUDIO, exist_ok=True)
    os.makedirs(REC, exist_ok=True)
    outputs = []
    for name, cfg in FLOWS.items():
        raw = os.path.join(ROOT_RAW, f"{name}-hd.webm")
        duration = round(probe(raw), 2)
        timing_path = os.path.join(TIMINGS, f"timeline-hd-{name}.json")
        with open(timing_path, encoding="utf-8") as fh:
            timeline = json.load(fh)
        delta_ms = int(round((timeline[0]["t"] - cfg["first_caption_old"]) * 1000))
        silent = os.path.join(REC, f"{name}-hd.mp4")
        run(["ffmpeg", "-y", "-v", "error", "-i", raw,
             "-c:v", "libx264", "-preset", "medium", "-crf", "17",
             "-pix_fmt", "yuv420p", "-an", silent])
        segments = [(start + delta_ms, text) for start, text in cfg["segments"]]
        narration = await make_narration(name, segments)
        outputs.append(mix(name, {"duration": duration}, narration))
        print(f"Built HD master {name} at {duration}s, offset {delta_ms}ms")

    combined = os.path.join(DELIVER, "scnt-order-guide-hd-vo.mp4")
    run(["ffmpeg", "-y", "-v", "error",
         "-i", outputs[0], "-i", outputs[1],
         "-filter_complex", "[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[outv][outa]",
         "-map", "[outv]", "-map", "[outa]",
         "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
         "-r", "60", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", combined])
    print("DONE:", combined)


if __name__ == "__main__":
    asyncio.run(main())
