# TaskVault — Phase 2 report

Verified November 29, 2026. **The live Onyx lifecycle, MCP integration, video, submission copy, and local Git repository are complete. Public GitHub publication remains outstanding.**

- **Live realm:** https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault
- **Deployment:** `cczuKor4R0Y3v11WUq/suemxWrnZpWCy/0Jw+DALy4A=` at height **1494983**, package status **live**, chain **onyx-1**.
- **Bounty #1:** created with 8 GNOT, topped up by 2, applied/assigned/submitted/reviewed/resubmitted, then atomically paid **10 GNOT** with **5/5**. Payout `j113zgvBQEJjEbAThxhFyHcV9M990tkUNSjVjGPwIlg=` at **1495084**. Contributor balance **2,371,400 → 12,371,400 ugnot**, exactly +10 GNOT.
- **Bounty #2:** OPEN, **12 GNOT**, webhook/Telegram alerting, tags `mcp,nodejs,alerts`.
- **Bounty #3:** OPEN, **6 GNOT**, indexer analytics export, tags `indexer,analytics,go`.
- **Conservation:** 28 GNOT deposited = **18 locked + 10 paid + 0 refunded**; native realm bank balance equals tracked escrow. Open deadlines are block **1695075**.
- **Contributor:** `g1wg0w2feqxas0uam0x7pdf2u2y9yvweh430j8xu`, encrypted local key `taskvault-contributor`, initially funded with **3 GNOT**. Leaderboard/profile: **1 completion, 10 GNOT earned, streak 1, 5/5**.
- **Wallet balances:** deployer **94.3772 → 60.0551 GNOT**; contributor final **12.3714 GNOT**, including seed funds less its transaction fees/storage charges. All private wallet/config files are outside the repository and mode **600**.

## Verification

**19/19 Gno tests**, **11/11 Node tests**, **14/14 actual live tests** passed; realm lint passed. Live defaults target the deployed address-owned realm and Onyx RPC. An actual generated `gnokey -broadcast=false` command produced a transaction with zero signatures.

`evidence/live-transactions.json` records all **11 Phase 2 transactions**, plus deployment. `evidence/live-verification.json` independently matches all **12 hashes** to transaction bytes in the stated blocks, checks successful execution and the native 10 GNOT payout event, verifies **seven live HTTP 200 pages**, and compares deployed code with staged source. The chain-appended `gnomod.toml` deployment metadata is preserved separately.

## Ready-to-use artifacts

- **Video:** [demo/taskvault-demo.mp4](demo/taskvault-demo.mp4), **81.92 seconds**, **1280×720**, **25 fps**, **H.264/yuv420p**, **2,595,882 bytes** (2.596 MB), fast-start MP4. All **2,048 frames** decoded with zero errors. Silent, captioned actual Chromium navigation plus real captured test/CLI outputs. SHA-256: `0d7b1872dc753b85df30828b006321c189f6b29f234b9ee98396156d748eaba5`.
- **Submission copy:** [DORAHACKS_SUBMISSION.md](DORAHACKS_SUBMISSION.md), including the 90-character tagline, architecture, live proof links, security rules, MCP integration, and Builder Retention Prizes roadmap.
- **Funded milestone specs:** [ROADMAP.md](ROADMAP.md).
- **README:** all placeholders replaced; exact deployment and walkthrough transaction hashes, repository URL, and judge quick-check links included.
- **Git:** isolated repository at this project root, branch `main`, author `liub1989 <liub1989@users.noreply.github.com>`, origin `https://github.com/liub1989/taskvault.git`, strict ignores for wallet material, dependencies, caches, temporary files, and raw recordings. Use `git log -1` for the final commit ID. Gitleaks and the protected-value/all-blob audit verify no detected secrets in tracked files or history; results are in `evidence/`.

## Publication limitation

The requested repository **https://github.com/liub1989/taskvault** and PR **https://github.com/liub1989/taskvault/pull/1** return **HTTP 404** from this environment. No GitHub credentials or connector are available, so no repository push or public PR verification was possible. The supplied PR URL is the maintainer-specified on-chain reference; submission notes explicitly state that publication is pending. Both demo wallets are project-operated testnet accounts, not independent adoption. The repo/PR must become publicly accessible before judges can review those external links. The MP4 is ready for upload; no DoraHacks submission or external video upload was performed.
