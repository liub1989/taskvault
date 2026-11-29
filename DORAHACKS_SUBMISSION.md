# DoraHacks submission — TaskVault

## Project Name

TaskVault

## Tagline

Fund open-source work. Review real PRs. Pay builders on-chain and build public reputation.

## Full Project Description

### The problem

Open-source maintainers struggle to turn funding into clearly scoped contributions, and contributors struggle to trust that completed work will be rewarded. Payment records and contributor reputation often remain disconnected from the work itself.

TaskVault makes each bounty one funded, payable milestone. The maintainer commits GNOT up front, chooses an applicant, reviews a linked pull request, requests revisions when needed, and approves the full reward in one atomic transaction. The payout also updates the contributor's public completion count, earnings, streak, and maintainer rating.

### Live on Onyx

TaskVault is deployed and **live on `onyx-1`**, with a genuine two-wallet testnet walkthrough:

- [Live dashboard](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault): **18 GNOT locked**, **10 GNOT paid**, **1 milestone completed**.
- [Paid bounty #1](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:bounty/1): funded with 8 GNOT, topped up by 2, applied to by a second wallet, assigned, submitted, reviewed, revised, and paid with a 5/5 rating.
- [Open bounty #2](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:bounty/2): **12 GNOT**, webhook and Telegram alerts for the MCP integration.
- [Open bounty #3](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:bounty/3): **6 GNOT**, an indexer snapshot export for contributor analytics.
- [Live leaderboard](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:leaderboard) and [contributor profile](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:u/g1wg0w2feqxas0uam0x7pdf2u2y9yvweh430j8xu).

Deployment transaction: `cczuKor4R0Y3v11WUq/suemxWrnZpWCy/0Jw+DALy4A=` at [height 1494983](https://rpc.onyx.testnets.gno.land:443/block?height=1494983).

Approval and payout transaction: `j113zgvBQEJjEbAThxhFyHcV9M990tkUNSjVjGPwIlg=` at [height 1495084](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495084). Contributor balance increased **2,371,400 → 12,371,400 ugnot**, exactly 10 GNOT. The block's bank transfer event independently confirms it.

The repository contains every transaction hash and height in `evidence/live-transactions.json`, transaction-byte hash checks and HTTP proof in `evidence/live-verification.json`, and the complete live integration log. The demo shows actual live Chromium navigation and captured terminal output.

**Demo provenance:** both testnet wallets are operated by the project author. The walkthrough demonstrates actual on-chain execution and payouts; it is seeded activity. The maintainer-specified repository and PR #1 currently return HTTP 404 from the build environment. The on-chain submission notes label PR publication pending. The local source, tests, video, and clean Git commit are prepared; public GitHub publication remains a final distribution task. No independent contributor adoption is claimed.

### Architecture

The Gno realm uses native chain banker transfers for custody and payouts, AVL indexes for bounty status, contributor history, and rankings, and bounded read functions for clients. A zero-JavaScript `Render` dashboard supplies status and tag filters, bounty ledgers, review notes, transaction links through the chain's `txlink/v0` package, a leaderboard, and public profiles.

Amounts, IDs, and block heights are exact integers. The Node.js CLI and MCP server expose them as decimal strings, preserving values beyond JavaScript's safe integer range. There are no production Node dependencies.

### MCP and AI agents

Agents can search live funded work by status and tag, inspect a bounty's escrow, read the dashboard and leaderboard, query chain status, and generate an unsigned application or maintainer command. The MCP interface supports JSON-RPC initialization, tool discovery, structured errors, and stdio transport.

The CLI and MCP server do not load wallets, sign, or broadcast transactions. Agents prepare an exact `gnokey` command with `-broadcast=false`; the user reviews and signs using their own wallet. This supports AI-assisted contribution discovery while preserving explicit wallet control.

### Security invariants and verification

- Mutations enforce direct user calls; intermediary realms and ephemeral payment spoofing are rejected.
- Maintainer actions check ownership. The maintainer cannot claim their own bounty.
- Payable actions accept one positive `ugnot` payment; nonpayable actions reject attached funds.
- Payout closes the bounty, clears escrow, transfers the entire reward, and updates reputation atomically. A bank failure rolls everything back.
- Closed states prevent repeated payouts or refunds. Arithmetic checks prevent overflow.
- `deposited = locked + paid + refunded`; native bank balance is separately exposed for reconciliation.
- Unassigned tasks can be refunded; assigned tasks can be refunded only at/after their block deadline. Review timelines must be agreed in advance.
- Rendering sanitizes untrusted metadata and bounds pagination and applicant lists.

Validation: **19/19 Gno realm tests**, **11/11 Node tests**, **14/14 actual live integration tests**. Independent verification checks all 12 transactions including deployment, seven live HTTP pages, exact payout transfer events, and deployed source identity.

Ratings reflect maintainer feedback on paid work. Identity verification, collusion resistance, and dispute adjudication are future work; reputation is a public payment history signal.

### Builder Retention Prizes roadmap

Keep shipping after the hackathon through concrete, already funded milestones. First publish the repository and PR reference, onboard an independent maintainer/contributor pair, and deliver alerts and analytics with reviewed code and recorded payouts. Publish tagged releases and weekly retention snapshots that distinguish project-operated wallets from independent builders.

Track repeat contributors, active maintainers, funded milestones, review latency, and payout latency. Use contributor feedback to improve milestone templates and onboarding. Explore mediation and stronger reputation signals through explicit new designs and security reviews. Detailed acceptance criteria for the funded work are in `ROADMAP.md`.

TaskVault is an independent open-source project with an MIT-licensed local repository. It has no official affiliation with Gno.land or the hackathon organizers. Onyx rewards are testnet GNOT.

## Live Deployment URL

https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault

## GitHub Repo URL

https://github.com/liub1989/taskvault

## Demo Video path

`demo/taskvault-demo.mp4`

Upload this MP4 directly to DoraHacks or the chosen video host; no hosted video URL has been created by this task. The local video is the ready-to-upload artifact.
