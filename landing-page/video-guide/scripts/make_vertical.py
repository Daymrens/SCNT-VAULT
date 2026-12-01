#!/usr/bin/env python3
"""Build native vertical Reels (EN + Filipino), covers and ad cutdowns."""
import asyncio
import json
import os
import subprocess

import edge_tts

from make_audio import BASE, MUSIC_DIR, make_music, probe, run

RAW = os.path.join(BASE, "source", "raw-webm")
SILENT = os.path.join(BASE, "source", "silent-mp4")
NARR = os.path.join(BASE, "source", "audio", "narration")
REELS = os.path.join(BASE, "deliverables", "reels-9x16")
COVERS = os.path.join(BASE, "deliverables", "covers")
CUTDOWNS = os.path.join(BASE, "deliverables", "ad-cutdowns")

FLOWS = {
    "customer": {
        "first_caption_old": 4.64,
        "en": [
            (700, "Your signature scent, ordered in under a minute."),
            (4900, "Start in the vault. Browse over seventy-six scents or search by name."),
            (13800, "Tap a bottle to see the details."),
            (16600, "Add it to your bag. Easy."),
            (19300, "Check your items and total."),
            (21900, "Head to checkout. No payment is taken yet."),
            (24600, "Fill in your name and delivery details so we can confirm with you."),
            (30000, "Place your order. Well email you to confirm and send your invoice."),
            (35500, "Order requested. Well contact you shortly. Happy sniffing!"),
            (37800, "Shop now at scnt-vault dot web app."),
        ],
        "fil": [
            (700, "Hanap mo ba ang signature scent mo? Order lang, isang minuto."),
            (4900, "Pumili sa vault. Pitumpu't anim na scents, o mag-search lang."),
            (13800, "I-tap ang bottle para makita ang details."),
            (16600, "Idagdag sa bag. Easy lang."),
            (19300, "I-check ang items at total mo."),
            (21900, "Sa checkout, walang babayaran ngayon."),
            (24600, "Ilagay ang pangalan at address mo para ma-confirm namin."),
            (30000, "I-place ang order. Mag-e-email kami para sa invoice."),
            (35500, "Order requested! Makikipag-ugnayan kami sa'yo. Salamat!"),
            (37800, "Shop now sa scnt-vault dot web app."),
        ],
    },
    "reseller": {
        "first_caption_old": 4.57,
        "en": [
            (700, "Want to resell SCNT Vault? Heres how it works."),
            (4800, "Take a look at the reseller options."),
            (11200, "Already a reseller? Sign in with your email."),
            (14100, "A magic link, no password needed."),
            (17200, "New here? Tap ask about reselling and send us an inquiry. Well walk you through the packages."),
            (27100, "Add your details and send the message."),
            (30300, "Well be in touch soon. Make fragrance your next thing."),
        ],
        "fil": [
            (700, "Gusto mo bang mag-resell? Heto ang guide."),
            (4800, "Tingnan ang reseller options."),
            (11200, "May account ka na? Mag-sign in sa email mo."),
            (14100, "Magic link lang, walang password."),
            (17200, "Bago? Pindutin ang ask about reselling at magpadala ng inquiry. Ipapakita namin ang packages."),
            (27100, "Ilagay ang details at ipadala ang message."),
            (30300, "Makikipag-ugnayan kami sa'yo. Salamat!"),
        ],
    },
}

VOICES = {"en": "en-US-JennyNeural", "fil": "fil-PH-BlessicaNeural"}


async def make_narration(name, lang, segments):
    out = []
    for i, (start, text) in enumerate(segments):
        path = os.path.join(NARR, f"vertical-{name}-{lang}-{i:02d}.mp3")
        if not os.path.exists(path):
            await edge_tts.Communicate(text, VOICES[lang], rate="+4%").save(path)
        out.append({"path": path, "start_ms": start, "text": text, "duration": round(probe(path), 2)})
    return out


def silent_master(name):
    dest = os.path.join(SILENT, f"{name}-vertical.mp4")
    run(["ffmpeg", "-y", "-v", "error", "-i", os.path.join(RAW, f"{name}-vertical.webm"),
         "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
         "-an", dest])
    return dest


def mix(name, lang, cfg, narration, silent):
    music = os.path.join(MUSIC_DIR, f"{name}-vertical-music.wav")
    make_music(cfg["duration"], music)
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", silent, "-i", music]
    for seg in narration:
        cmd += ["-i", seg["path"]]
    parts = [f"[1:a]atrim=0:{cfg['duration']},asetpts=PTS-STARTPTS,volume=1.0[music]"]
    labels = ["[music]"]
    for i, seg in enumerate(narration):
        ms = seg["start_ms"]
        if i + 1 < len(narration):
            allowed = (narration[i + 1]["start_ms"] - ms - 200) / 1000.0
        else:
            allowed = cfg["duration"] - ms / 1000.0 - 0.1
        tempo = 1.0
        if seg["duration"] > allowed > 0:
            tempo = min(seg["duration"] / allowed, 1.30)
        chain = f"[{i + 2}:a]"
        if tempo > 1.005:
            chain += f"atempo={tempo:.3f},"
        chain += f"adelay={ms}|{ms},volume=1.15[v{i}]"
        parts.append(chain)
        labels.append(f"[v{i}]")
    parts.append("[0:v]fps=60[v60]")
    parts.append("".join(labels) + f"amix=inputs={len(labels)}:duration=longest:normalize=0[mix]")
    parts.append("[mix]loudnorm=I=-14:TP=-1.5:LRA=7,aresample=48000[a]")
    out = os.path.join(REELS, f"{name}-reels-{lang}.mp4")
    cmd += ["-filter_complex", ";".join(parts), "-map", "[v60]", "-map", "[a]",
            "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
            "-r", "60", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
            "-movflags", "+faststart", "-shortest", out]
    run(cmd)
    return out


def make_covers():
    for name, t in (("customer", 3.0), ("reseller", 3.0)):
        src = os.path.join(SILENT, f"{name}-vertical.mp4")
        run(["ffmpeg", "-y", "-v", "error", "-ss", str(t), "-i", src, "-frames:v", "1",
             os.path.join(COVERS, f"{name}-cover-reels-1080x1920.png")])
        run(["ffmpeg", "-y", "-v", "error", "-ss", str(t), "-i", src, "-frames:v", "1",
             "-vf", "crop=1080:1350:0:200", os.path.join(COVERS, f"{name}-cover-feed-1080x1350.png")])


def make_cutdowns():
    """6s price-led, 15s speed-led (two hooks) for each flow, English."""
    for name in FLOWS:
        src = os.path.join(REELS, f"{name}-reels-en.mp4")
        run(["ffmpeg", "-y", "-v", "error", "-t", "6", "-i", src,
             "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-c:a", "aac",
             os.path.join(CUTDOWNS, f"{name}-ad-6s-price.mp4")])
        run(["ffmpeg", "-y", "-v", "error", "-ss", "4.5", "-t", "15.5", "-i", src,
             "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-c:a", "aac",
             os.path.join(CUTDOWNS, f"{name}-ad-15s-speed.mp4")])


async def main():
    for d in (SILENT, NARR, MUSIC_DIR, REELS, COVERS, CUTDOWNS):
        os.makedirs(d, exist_ok=True)
    for name, cfg in FLOWS.items():
        raw = os.path.join(RAW, f"{name}-vertical.webm")
        duration = round(probe(raw), 2)
        timing_path = os.path.join(BASE, "source", "timings", f"timeline-vertical-{name}.json")
        with open(timing_path, encoding="utf-8") as fh:
            timeline = json.load(fh)
        delta_ms = int(round((timeline[0]["t"] - cfg["first_caption_old"]) * 1000))
        silent = silent_master(name)
        for lang in ("en", "fil"):
            segments = [(start + delta_ms, text) for start, text in cfg[lang]]
            narration = await make_narration(name, lang, segments)
            mix(name, lang, {"duration": duration}, narration, silent)
            print(f"Built {name} ({lang}) at {duration}s, offset {delta_ms}ms")
    make_covers()
    make_cutdowns()
    print("DONE")


if __name__ == "__main__":
    asyncio.run(main())
