#!/usr/bin/env python3
"""Repurpose the 16:9 masters into 1080x1350 (4:5) Facebook feed ads."""
import os
from make_audio import BASE, run

SRC = os.path.join(BASE, "deliverables", "masters-16x9")
OUT = os.path.join(BASE, "deliverables", "feed-4x5")

JOBS = [
    ("customer-hd-vo.mp4", "customer-feed-4x5.mp4"),
    ("reseller-hd-vo.mp4", "reseller-feed-4x5.mp4"),
    ("scnt-order-guide-hd-vo.mp4", "scnt-order-guide-feed-4x5.mp4"),
]


def main():
    os.makedirs(OUT, exist_ok=True)
    for src, dest in JOBS:
        sf = os.path.join(SRC, src)
        df = os.path.join(OUT, dest)
        filt = ("[0:v]fps=60[vsrc];[vsrc]split=2[bg][fg];"
                "[bg]scale=1080:1350:force_original_aspect_ratio=increase,crop=1080:1350,"
                "gblur=sigma=24,eq=brightness=-0.10[bg2];"
                "[fg]scale=1080:608:force_original_aspect_ratio=decrease[fg2];"
                "[bg2][fg2]overlay=(W-w)/2:(H-h)/2[outv]")
        run(["ffmpeg", "-y", "-v", "error", "-i", sf,
             "-filter_complex", filt, "-map", "[outv]", "-map", "0:a:0",
             "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
             "-r", "60", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", df])
        print("Built", dest)


if __name__ == "__main__":
    main()
