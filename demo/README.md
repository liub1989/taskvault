# TaskVault demo

[taskvault-demo.mp4](taskvault-demo.mp4) is ready to upload: **81.92 seconds, 1280×720, 25 fps, H.264 / yuv420p, 2.596 MB**, fast-start MP4. It is a silent walkthrough with readable editorial captions.

| Time | Scene |
| --- | --- |
| 0:00–0:06 | TaskVault title and live Onyx summary |
| 0:06–0:18 | Actual HTTPS gnoweb dashboard, escrow totals, two open bounties, smooth scroll |
| 0:18–0:33 | Click paid filter and bounty #1, inspect ledger, review note, submission reference |
| 0:33–0:43 | Click bounty #2 and show 12 GNOT open escrow |
| 0:43–0:48 | Click live `txlink` into the chain's application form |
| 0:48–0:55 | Live leaderboard: one completion, 10 GNOT, 5/5 |
| 0:55–1:03 | Click contributor profile and public milestone history |
| 1:03–1:15 | Real captured `gno test` and live Node CLI outputs |
| 1:15–1:22 | Live deployment and repository links |

Browser sections were recorded in Chromium at 90% zoom while navigating the actual live site. Captions, title/closing cards, and terminal presentation are editorial. Terminal text comes from real command outputs, archived in `evidence/demo-realm-tests.txt`, `evidence/demo-live-tests.txt`, and `evidence/demo-cli-*.txt`. Both demo wallets are operated by the project author. The supplied GitHub repository/PR reference is publication pending and is disclosed in the video and submission pack.

Every one of the 2,048 frames was decoded successfully. MP4 atom boundaries, fast-start metadata order, duration, size, pixel format, and codec were checked with FFmpeg. See `evidence/demo-video-verification.json`, `evidence/demo-video-probe.txt`, and the [contact sheet](contact-sheet.jpg). `evidence/demo-capture.json` records scene timings, source log hashes, live URLs, and the video's SHA-256.

Reproduce from the repository root, with Python 3.9+, Node 22+, and the platform's Chromium libraries installed:

```bash
python3 -m pip install --user -r demo/requirements.txt
python3 -m playwright install chromium
# Refresh the read-only source evidence first if needed:
gno test -v ./r/taskvault > evidence/realm-tests.txt
npm run test:live --prefix mcp > evidence/mcp-live-tests.txt
python3 demo/record-demo.py
python3 demo/verify-video.py
```

The recorder aborts if the tests or expected live values do not match. Raw WebM and extracted frames stay in ignored `demo/.work/`; only the final MP4 and review images are tracked. Re-recording reflects current live page heights, so timings and file hashes may vary. No video hosting or external submission has been performed.
