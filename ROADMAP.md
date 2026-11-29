# TaskVault roadmap

These are the specifications linked from the two funded Onyx testnet bounties. GNOT rewards are testnet funds. Both initial demo wallets are operated by the project author; these are seeded demonstrations, not independent adoption metrics.

## Webhook & Telegram Alerting

**Live bounty #2 · 12 GNOT · tags `mcp,nodejs,alerts`**

Build an optional Node.js companion that polls TaskVault through the existing read-only RPC client. Emit events for new funded milestones, assignments, review requests, and payouts. Support generic HTTPS webhooks and Telegram delivery configured through environment variables outside the repository.

Acceptance criteria:

- Persist a cursor and deduplicate events across restarts; bounded polling and configurable backoff.
- Verify changed state against the live realm; distinguish confirmed state from transient RPC failures.
- Retry delivery with a bounded queue, redact tokens, and document local configuration.
- Provide mocked failure/retry tests plus an opt-in live read smoke test; external notifications require the operator's explicit configuration.
- Retain the MCP boundary: reads and unsigned command generation; no wallet custody or automatic signing.

## Indexer Snapshot Export

**Live bounty #3 · 6 GNOT · tags `indexer,analytics,go`**

Build a Go CLI that exports contributor and bounty snapshots from the Onyx realm for public analytics. The realm's existing bounded queries are the source of truth; signed block transactions provide an audit trail.

Acceptance criteria:

- Export versioned JSON and CSV with chain ID, realm, query height, capture timestamp, and native amounts as exact decimal strings.
- Walk status pages using exclusive cursors, handle empty filtered pages correctly, and deduplicate IDs.
- Reconcile deposited = escrow + paid + refunded; report any difference between native bank balance and tracked escrow.
- Add fixture-based tests for pagination, retries, large integers, and malformed RPC data.
- Document a read-only Onyx invocation and reproducible comparison with the live leaderboard.

## Builder Retention Prizes

After hackathon submission, aim for weekly improvements and public evidence:

1. Publish the repository and the maintainer-specified PR reference, then onboard an independent maintainer/contributor pair.
2. Ship the funded alerts and indexer milestones with reviewed PRs, recorded payouts, and tagged releases.
3. Publish weekly snapshots of unique active maintainers, independent contributors, repeat contributors, funded milestones, review time, and payout time. Label project-operated wallets separately.
4. Add opt-in milestone templates, documentation, and integration examples based on actual contributor feedback.
5. Explore dispute mediation, identity/collusion resistance, multi-maintainer review, and additional assets as separate designs with explicit security review; no claims that these features are already implemented.

Live deadlines use block height **1695075**, not wall-clock promises. Contributors should agree review timelines with the maintainer before applying.
