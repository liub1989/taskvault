# TaskVault

**Fund open-source milestones. Review real pull requests. Reward contributors on-chain.**

TaskVault is an independent bounty escrow realm for Gno.land, with a zero-JavaScript gnoweb dashboard and a small CLI/MCP server for developers and AI agents. Maintainers lock GNOT against an issue, select a contributor, request revisions, and release the reward in one atomic transaction. Every payout updates the public contributor leaderboard.

Built for the **Gnome Tavern Hackathon on DoraHacks**, deadline **December 18, 2026**. TaskVault has no official affiliation with Gno.land or the organizers.

## 30-Second Judge Quickstart

| Check | Direct link / verification |
| --- | --- |
| **Live Onyx Realm** | [Open TaskVault on `onyx-1`](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault) — **18 GNOT** locked in native escrow, **10 GNOT** paid atomically, **1** verified completion |
| **Voiced Demo Video** | [Watch 97-second English walkthrough (MP4)](https://cdn.jsdelivr.net/gh/liub1989/taskvault@main/demo/taskvault-demo.mp4) · [Local file](demo/taskvault-demo.mp4) — 720p H.264 + AAC narration covering live dashboard, paid lifecycle, `txlink`, leaderboard, and CLI/MCP |
| **Test Verification** | **19/19** Gno realm tests (`gno test -v ./r/taskvault`) · **11/11** Node CLI/MCP unit tests (`npm test --prefix mcp`) · **14/14** live Onyx RPC & HTTP checks captured at seeding (`evidence/mcp-live-tests.txt`) · live check: `node mcp/cli.mjs stats` |

## What works

- Native GNOT escrow, funded at creation and topped up while open.
- Applications, maintainer assignment, PR submission, review notes, and resubmission.
- Atomic payment of the entire milestone to its selected contributor, with a 1–5 maintainer rating.
- Refunds before assignment, or at/after the deadline for assigned work.
- AVL-backed contributor statistics, ranking, status filters, and per-address history.
- Live TVL, paid rewards, open bounties, detail pages, leaderboard, and contributor profiles in `Render`.
- Signed transaction links using the chain's actual `txlink/v0` package.
- Zero-dependency Node.js CLI and MCP server: search milestones, inspect exact balances, render pages, and build unsigned `gnokey` commands.

Each bounty is **one payable milestone**. Fund several bounties against the same issue to break a larger project into independent deliverables. The issue URL is the milestone specification; its repository remains the collaboration space.

## Architecture

```mermaid
flowchart LR
  M[Maintainer wallet] -->|Create / fund / select / review| T[TaskVault realm]
  C[Contributor wallet] -->|Apply / submit PR| T
  T -->|Atomic GNOT payout| C
  T --- B[Native chain banker]
  T --- A[AVL indexes: bounties, status, reputation, rank, history]
  W[gnoweb dashboard] -->|Read-only Render| T
  H[CLI and MCP agents] -->|vm/qrender and vm/qeval| R[Onyx RPC]
  R --> T
  H -->|Unsigned command for wallet review| M
```

```text
open ── select applicant ──► assigned ── submit PR ──► submitted
  │                            │                       │    ▲
  │                            │                       │    │ resubmit
  │                            │                       ▼    │
  │                            │                    revision
  │                            │
  │                       deadline reached
  │                            │
  └── maintainer refund ────────┴──────────────────► cancelled

submitted ── maintainer approves + rates ───────────► paid
```

A selected applicant who already supplied a PR moves directly from `open` to `submitted`. Submission and revision deadlines use **block height**, with expiry at `currentHeight >= deadlineHeight`. Approval remains available for an existing submission after expiry; the maintainer can also refund it then. Agree review timelines before starting. `paid` and `cancelled` are terminal.

## Live deployment

**LIVE on `onyx-1`.** The realm is active, a complete two-wallet lifecycle has paid **10 GNOT**, and two open milestones hold **18 GNOT** in native escrow. Verified on November 29, 2026.

| Judge quick check | Live link / expected result |
| --- | --- |
| Dashboard | [Open TaskVault](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault) — 18 GNOT locked, 10 GNOT paid, 1 completion |
| Bounty #1 | [Paid lifecycle](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:bounty/1) — 8 + 2 GNOT funded, reviewed PR reference, zero remaining escrow |
| Bounty #2 | [Webhook & Telegram alerts](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:bounty/2) — OPEN, 12 GNOT, wallet transaction links |
| Bounty #3 | [Indexer analytics export](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:bounty/3) — OPEN, 6 GNOT |
| Filter | [Open Go work](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:?tag=go) |
| Leaderboard | [Builders who ship](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:leaderboard) — 1 completion, 10 GNOT, 5/5 |
| Contributor | [Public profile](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:u/g1wg0w2feqxas0uam0x7pdf2u2y9yvweh430j8xu) |
| Repository | https://github.com/liub1989/taskvault |
| Demo video | [97-second voiced walkthrough](https://cdn.jsdelivr.net/gh/liub1989/taskvault@main/demo/taskvault-demo.mp4) ([repo MP4](demo/taskvault-demo.mp4)) |

| Deployment item | Value |
| --- | --- |
| Chain | `onyx-1` |
| RPC | `https://rpc.onyx.testnets.gno.land:443` |
| Realm | `gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault` |
| Status | `live` |
| Deployment transaction | `cczuKor4R0Y3v11WUq/suemxWrnZpWCy/0Jw+DALy4A=` |
| Deployment height | [1494983](https://rpc.onyx.testnets.gno.land:443/block?height=1494983) |
| Deployer | `g17c2963j3y2w0rg77wslrakf4updw6qr2paerff` |
| Contributor | `g1wg0w2feqxas0uam0x7pdf2u2y9yvweh430j8xu` |
| Open milestone deadlines | Block `1695075`, approximately 200,000 blocks after seeding |
| Matching toolchain | Gno `v1.8.0-rc.1`, release commit `fc79041f4cd1a7b3ed4b316dc5ac14162eb78730` |

The contributor received exactly **10,000,000 ugnot**: **2,371,400 → 12,371,400 ugnot** across the approval transaction. Its own application/submission fees and storage charges were paid before that comparison. The realm's native bank balance and tracked escrow both equal **18,000,000 ugnot**. Total deposits are 28 GNOT = 18 locked + 10 paid + 0 refunded.

**Demo disclosure:** both encrypted testnet wallets are operated by the project author to prove real chain execution and GNOT transfers on `onyx-1`. The public open-source repository is live at `https://github.com/liub1989/taskvault`; Bounty #1's on-chain PR URL (`https://github.com/liub1989/taskvault/pull/1`) was a seeded reference recorded during the initial walkthrough before repository publication. No independent external contributor adoption is claimed.

### Live transaction walkthrough

Every row is a real successful transaction. Hashes are chain-native base64; their hex equivalents and exact arguments are in [live-transactions.json](evidence/live-transactions.json). Onyx disables its transaction index, so the links use independently checked block results.

| Action | Height | Transaction hash (base64) | Proof |
| --- | ---: | --- | --- |
| fund-contributor | 1495076 | `ald64VirN5BykfB3JHr0uIEff+iU6niW+1ageTBeSgk=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495076) |
| bounty-1-create | 1495077 | `2g8u9mPoRi350LQpt2Y0fVhahXrHRiXIt1SuicEFyqY=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495077) |
| bounty-1-top-up | 1495078 | `z7KpLmFpa9xIfTN0ZTd+euZf4F8O6uo59H/EkzkXcZo=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495078) |
| bounty-1-apply | 1495079 | `soxRaqWfDIBh+URRVGmcDjoL36bqH9tE1e3WHGeLYg8=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495079) |
| bounty-1-assign | 1495080 | `HidapJqyVPX29WB1q/xH3w7ow/DiaX4lQYTX9TybwTw=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495080) |
| bounty-1-submit | 1495081 | `tqnFqnadtPFQ0emwVDe/g+e85TdoxjCepNXu6SUlYtQ=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495081) |
| bounty-1-request-revision | 1495082 | `osqAUHnLYl4jUo/jDIxacSEwBCRkp6eOq9bbEGINxVY=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495082) |
| bounty-1-resubmit | 1495083 | `9XGRc6Q0oKpX23X6WP8fZwrZvdsiYvmPye4eCszrZpQ=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495083) |
| bounty-1-approve-payout | 1495084 | `j113zgvBQEJjEbAThxhFyHcV9M990tkUNSjVjGPwIlg=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495084) |
| bounty-2-create | 1495116 | `n5TlZJCSCHjIM0OiVIk/9U+dV8ddY/mjG+BsxzVUO7s=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495116) |
| bounty-3-create | 1495134 | `n1O1na10RclEhbFDjU9ZemfWjO6mbTAz6SPInVmimbM=` | [Block results](https://rpc.onyx.testnets.gno.land:443/block_results?height=1495134) |

[Independent verification](evidence/live-verification.json) matches each hash against the SHA-256 of transaction bytes in its block, checks successful execution, verifies the 10 GNOT bank transfer event, checks live HTTP pages, and compares deployed `.gno` source with the staged source. The chain appends `[addpkg]` metadata to `gnomod.toml`.

```bash
# Read-only; no wallet required.
node scripts/verify-live.mjs
npm run test:live --prefix mcp
```

Wallet files remain outside the repository with mode 600. `scripts/seed-live.mjs --execute` is the explicit live-write seeding script; it checkpoints confirmed receipts and is not part of the normal test suite. Do not discard its receipts and rerun it against an already seeded realm.

The package uses the wallet's authorized address namespace. `scripts/prepare-deployment.mjs` stages the same realm under that path; render links use the actual deployed location. Onyx's package-submission policy is `inert`, but this deployed package has been verified **live**. Bootstrap/preflight and unsigned deployment/activation scripts remain available for reproducing a deployment; they are not necessary to view or query the running project.

## Run locally

Prerequisites: Python 3, Git, Node.js 22+, a C compiler for the optional local node, and the matching Go/Gno toolchain. The bootstrap script verifies the Go archive checksum, chooses the host CPU architecture, installs into `~/.local/go`, and installs `gno`/`gnokey` into `~/go/bin`.

```bash
bash scripts/bootstrap.sh
export PATH="$HOME/.local/go/bin:$HOME/go/bin:$HOME/.local/bin:$PATH"

# Download packages from the actual target chain.
gno mod download -C r/taskvault \
  -remote-overrides gno.land=https://rpc.onyx.testnets.gno.land:443
node scripts/verify-packages.mjs

gno test -v ./r/taskvault
gno lint ./r/taskvault
npm test --prefix mcp
npm run test:live --prefix mcp
```

`make test` runs realm and Node tests. `npm run test:live --prefix mcp` runs 14 read-only checks against the actual seeded TaskVault realm, including paid-state escrow, live leaderboard, filters, unsigned commands, and six HTTP pages. Captured results: **19/19 realm tests, 11/11 Node tests, 14/14 live integration tests**. Raw logs are in `evidence/`. These live assertions intentionally describe the seeded snapshot and will need updating if later bounties change its totals.

For a real local chain and gnoweb:

```bash
cd "$HOME/.local/share/taskvault/gno/contribs/gnodev"
go install .
cd /path/to/taskvault-gno
gnodev local -web-listener 127.0.0.1:8888 ./r/taskvault
```

Open `http://127.0.0.1:8888/r/taskvault`. This local node is separate from Onyx. The automated local transaction walkthrough starts its own isolated node and protected temporary wallets, then cleans them up:

```bash
node scripts/local-e2e.mjs
```

## CLI

```bash
npm install --global --prefix "$HOME/.local" ./mcp
taskvault-cli status

# Defaults already target the live Onyx realm:
# Optional explicit configuration: source deployment/client.env
taskvault-cli search open go
taskvault-cli bounty 1
taskvault-cli stats
taskvault-cli render 'bounty/1'
taskvault-cli render '?status=paid'

# Generate an exact unsigned top-up transaction:
taskvault-cli command '{"fn":"AddFunding","args":["2"],"send":"1000000"}'
```

Use `TASKVAULT_RPC=http://127.0.0.1:26657 TASKVAULT_REALM=gno.land/r/taskvault` for local reads. The command builder targets `onyx-1`; use `-chainid dev` if manually adapting a generated command to a local dev chain. No `cur realm` argument is passed to `gnokey`; the runtime supplies it.

Amounts, IDs, cursors, and block heights are decimal strings. **1 GNOT = 1,000,000 ugnot.** Amounts never pass through JavaScript floating-point arithmetic. `SearchJSON` returns up to 20 items plus `next_after`; pass that cursor as the CLI's third search argument. Filtered pages scan at most 200 entries and can be empty with a nonzero cursor. A zero cursor means no further records were scanned.

The CLI never reads keys, asks for a passphrase, signs, broadcasts, or executes a generated command. It validates inputs and shell-quotes every argument, including quotes, newlines, and command-substitution text.

## MCP

Configure an MCP-compatible client with this stdio server:

```json
{
  "mcpServers": {
    "taskvault": {
      "command": "node",
      "args": ["/absolute/path/to/taskvault-gno/mcp/server.mjs"],
      "env": {
        "TASKVAULT_RPC": "https://rpc.onyx.testnets.gno.land:443",
        "TASKVAULT_REALM": "gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault"
      }
    }
  }
}
```

The server implements newline-delimited JSON-RPC over stdio, initialization, notifications, ping, tool discovery, structured errors, and these tools:

| Tool | Purpose |
| --- | --- |
| `taskvault_status` | Chain identity, height, synchronization, release |
| `taskvault_search` | Status/tag filters and pagination |
| `taskvault_bounty` | Spec, escrow, assignment, submissions, review |
| `taskvault_stats` | Locked, deposited, paid, refunded, completion counters |
| `taskvault_render` | Read a dashboard route as markdown |
| `taskvault_call_command` | Construct an unsigned `gnokey maketx call` command |

Try: “Find open Go milestones, inspect the first one's escrow and review requirements, then prepare an application command.”

## Public realm API

| Function | Ordered `-args` values | Payment |
| --- | --- | --- |
| `CreateBounty` | title, repoURL, issueURL, tags, difficulty, deadlineHeight | Positive `ugnot` |
| `AddFunding` | id | Positive `ugnot`; maintainer, open only |
| `ApplyOrSubmit` | id, prURL, note | None; empty PR applies |
| `Assign` | id, contributor | None; maintainer |
| `RequestRevision` | id, note | None; maintainer |
| `ApproveAndPayout` | id, rating | None; maintainer, rating 1–5 |
| `CancelBounty` | id | None; maintainer |

Difficulty is `starter`, `intermediate`, or `advanced`. Tags are comma-separated, lowercase letters/digits/hyphens, up to six tags. Metadata has explicit length limits. Read functions `StatsJSON()`, `BountyJSON(id)`, and `SearchJSON(status, tag, afterID)` return JSON strings. `StatsJSON` also reports `bank_balance_ugnot` for reconciliation; direct unsolicited transfers can exceed tracked escrow. `vm/qrender` takes `package:path`; `vm/qeval` takes `package.Expression()` and returns a typed Gno value, which the client decodes.

gnoweb routes: `""`, `"?status=open"`, `"?status=paid"`, `"?tag=go"`, `"bounty/1"`, `"leaderboard"`, and `"u/<address>"`. Tables, profiles, transaction links, and pagination all work without realm JavaScript.

## Escrow and reputation rules

Caller identity comes from a crossing function's `cur.Previous()`. Mutations require a direct user call, and payable calls pair that guard with the exact positive `ugnot` envelope. Ephemeral scripts and wrapper realms are rejected. Nonpayable actions reject attached funds. Checked integer arithmetic prevents overflowing accounting; terminal states and zeroed escrow prevent repeated payouts/refunds.

All top-ups belong to the original maintainer, who receives refunds. Third-party funding is deliberately outside this version's ownership model. The accounting invariant is:

```text
deposited = locked + paid + refunded
locked    = sum of every active milestone's escrow
```

Native banker failures abort the entire transaction. Mutable bounty, AVL, banker, and reputation objects never leave the realm. Render sanitizes untrusted content and limits dashboard/history pages to 20 rows, leaderboard to 50, and applicants to 50 per milestone.

Rank is completed milestones, then total earnings, then address for deterministic ties. A win streak counts successful assigned milestones since the contributor's last assigned expiry refund. Ratings average maintainer feedback across paid milestones. These are transparent payment-history signals; independent identity and collusion resistance are outside this submission's scope.

## Judge walkthrough

1. Open the [live dashboard](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault): 18 GNOT escrow, 10 GNOT paid, two open tasks.
2. Open [paid bounty #1](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:bounty/1): inspect 10 GNOT total funding, the selected contributor, review note, and resubmitted PR reference. All eight lifecycle transactions are listed above.
3. Open [bounty #2](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:bounty/2): 12 GNOT is still locked; follow “Apply / submit PR” to the chain's transaction form. It requires a wallet signature.
4. Open the [leaderboard](https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault:leaderboard) and contributor profile: one completion, 10 GNOT earned, 5/5.
5. Run `node mcp/cli.mjs search open go` and `npm run test:live --prefix mcp` to query and verify the live realm. Watch [the demo](demo/taskvault-demo.mp4) for the browser and terminal walkthrough.

The older `evidence/demo-*` files come from the separate local signed-transaction E2E. Current Onyx proof uses `evidence/live-*` and `evidence/cli-live-*`. Funded next steps and acceptance criteria are in [ROADMAP.md](ROADMAP.md).

## Repository

```text
r/taskvault/          Realm, render UI, and Gno tests
mcp/                  CLI, MCP server, RPC client, Node tests
scripts/              Bootstrap, source verification, preflight, staging, local E2E
deployment/           Address-owned deployment bundle and unsigned command
evidence/             Live receipts, block proofs, HTTP captures, tests, local demo
demo/                 Final MP4, storyboard, and reproducible recording script
DORAHACKS_SUBMISSION.md Ready-to-paste submission fields
CODEX_PHASE2_REPORT.md Verified Phase 2 outcomes and remaining publication task
```

MIT license. No wallet material belongs in this repository.
