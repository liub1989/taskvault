# TaskVault demo

[taskvault-demo.mp4](taskvault-demo.mp4) is ready to watch or upload: **97.2 seconds, 1280×720, 25 fps, H.264 / yuv420p + AAC 128k / 44.1 kHz English narration, 4.241 MB**, fast-start MP4.

| Time | Scene |
| --- | --- |
| 0:00–0:08 | TaskVault title and live Onyx summary |
| 0:08–0:22 | Actual HTTPS gnoweb dashboard, escrow totals, two open bounties, smooth scroll (`1 / 6`) |
| 0:22–0:36 | Click paid filter and bounty #1, inspect ledger, review note, submission reference (`2 / 6`) |
| 0:36–0:46 | Click bounty #2 and show 12 GNOT open escrow (`3 / 6`) |
| 0:46–0:57 | Live `txlink` native call form with bounty ID 2 prefilled (`4 / 6`) |
| 0:57–1:04 | Live leaderboard: one completion, 10 GNOT, 5/5 (`5 / 6`) |
| 1:04–1:12 | Click contributor profile and public milestone history (`6 / 6`) |
| 1:12–1:26 | Real captured `gno test` and live Node CLI outputs |
| 1:26–1:37 | Live deployment and MIT-licensed repository links |

Browser sections were recorded in Chromium at 90% zoom while navigating the actual live site. Captions (`1 / 6`–`6 / 6`), title/closing cards, terminal presentation, and MiniMax `speech-02-hd` English voiceover narration are editorial. Terminal text comes from real command outputs, archived in `evidence/demo-realm-tests.txt`, `evidence/demo-live-tests.txt`, and `evidence/demo-cli-*.txt`. Both demo wallets are operated by the project author, and the open-source repository is published at `https://github.com/liub1989/taskvault`.

Every video and audio frame was decoded successfully with zero errors. MP4 atom boundaries, fast-start metadata order, duration, size, pixel format, H.264 video stream, and AAC audio stream were checked with FFmpeg. See `evidence/demo-video-verification.json`, `evidence/demo-video-probe.txt`, and the [contact sheet](contact-sheet.jpg). `evidence/demo-capture.json` records scene timings, narration clip timings, source log hashes, live URLs, and the video's SHA-256.

Reproduce from the repository root, with Python 3.9+, Node 22+, MiniMax TTS credentials (`MINIMAX_API_KEY` and `MINIMAX_GROUP_ID` in environment or `~/.config/minimax.env`), and the platform's Chromium libraries installed:

```bash
python3 -m pip install --user -r demo/requirements.txt
python3 -m playwright install chromium
# Refresh the read-only source evidence first if needed:
gno test -v ./r/taskvault > evidence/realm-tests.txt
npm run test:live --prefix mcp > evidence/mcp-live-tests.txt
python3 demo/record-demo.py
python3 demo/verify-video.py
```

The recorder aborts if the tests or expected live values do not match. Raw WebM, synthesized TTS clips, and extracted frames stay in ignored `demo/.work/`; only the final MP4 and review images are tracked. Re-recording reflects current live page heights, so timings and file hashes may vary.
