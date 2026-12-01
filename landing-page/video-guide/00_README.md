# SCNT Vault — video production kit

Walkthrough guides for the **current glass-grain site** (`deployment/index.html`, live at scnt-vault.web.app).
The superseded `landing-page/index.html` videos are in `archive/old-website/`.

## Folder map

```
scripts/                     Recorders and mixers (all reproducible)
source/raw-webm/             Playwright originals
source/silent-mp4/           Video-only intermediates
source/audio/narration/      Generated EN + Filipino voice lines
source/audio/music/          Original synthesized music beds
source/timings/              Subtitle timing logs + mobile discovery dump
source/frames/               QC stills
deliverables/masters-16x9/   1920x1080 HD guides with EN narration
deliverables/reels-9x16/     1080x1920, EN + Filipino (primary deliverables)
deliverables/feed-4x5/       1080x1350 feed-ad cuts from the HD masters
deliverables/covers/         Reels + feed thumbnails
deliverables/ad-cutdowns/    6s / 15s paid variants
deliverables/post-copy.md    Meta-ready captions and headlines
archive/                     Old versions
```

## Regenerate

Start the local server from the deployment folder first:

```bash
cd "D:\PROJECTS\Projects\SCNT WEB\deployment"
python -m http.server 8100 --bind 127.0.0.1
```

Then from `video-guide/`:

```bash
# Native 1080p 16:9 masters — always rehearse first
node scripts/record-hd.cjs --rehearse
node scripts/record-hd.cjs

# Native 1080x1920 vertical (mobile layout) — always rehearse first
node scripts/record-vertical.cjs --rehearse
node scripts/record-vertical.cjs

cd scripts

# HD 16:9 masters + combined guide (EN narration, 60fps)
python make_audio.py

# Reels (EN + Filipino), covers, ad cutdowns (60fps)
python make_vertical.py

# Feed 4:5 cuts from the HD masters (60fps)
python make_feed.py
```

## Notes

- Submissions are **simulated** (Firebase/EmailJS stubbed) so no real orders are created. The confirmation screen's
  "Offline demo mode" sentence is removed in the vertical cuts by a DOM cleaner in the recorder.
- Music is synthesized locally with numpy — no licensed audio, safe for Reels ads.
- Reels captions sit at ~56% of frame height to stay inside Meta's safe zone (top 14% / bottom 35% clear).
- **Native sharpness:** `record-vertical.cjs` renders the mobile layout in a 432px-wide body scaled 2.5x inside a
  1080x1920 viewport (see `scripts/mobile-css.cjs`). `record-hd.cjs` does the same at 1280px scaled 1.5x in a
  1920x1080 viewport. Both capture at native resolution — no upscaling, so text stays crisp.
- **60fps:** Playwright records at 25fps; the mixers convert to a 60fps container with frame duplication
  (`fps=60`), preserving every original frame without interpolation ghosting. True motion remains capture-rate.
- Audio is mastered to -14 LUFS / -1.5 dBTP.
