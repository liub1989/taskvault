#!/usr/bin/env node
// Independent read-only verification: block transaction bytes, execution results,
// balances, bank conservation, actual gnoweb HTML, and deployed source identity.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { TaskVaultClient } from '../mcp/lib.mjs';
const receipts = JSON.parse(await readFile('evidence/live-transactions.json', 'utf8'));
const client = new TaskVaultClient({ realm: receipts.realm, rpc: receipts.rpc });
const base = 'https://onyx.testnets.gno.land' + receipts.realm.slice('gno.land'.length);
const verified = [];
const all = [{ label: 'deployment', ...receipts.deployment }, ...receipts.transactions];
for (const tx of all) {
  const [block, results] = await Promise.all([
    client.request('/block', { height: tx.height }), client.request('/block_results', { height: tx.height }),
  ]);
  assert.equal(block.block.header.chain_id, 'onyx-1');
  assert.equal(block.block.header.height, tx.height);
  const txs = block.block.data.txs || [];
  const index = txs.findIndex(raw => createHash('sha256').update(Buffer.from(raw, 'base64')).digest('base64') === tx.hash_base64);
  assert(index >= 0, `Transaction ${tx.label} must occur in block ${tx.height}`);
  const delivered = results.results.deliver_tx[index];
  assert.equal(delivered.ResponseBase.Error, null, `Transaction ${tx.label} must succeed`);
  verified.push({ label: tx.label, height: tx.height, hash_base64: tx.hash_base64, transaction_index: index,
    block_hash_base64: block.block_meta.block_id.hash, block_time: block.block.header.time,
    transaction_bytes_sha256_match: true, deliver_error: delivered.ResponseBase.Error,
    events: delivered.ResponseBase.Events || [], gas_used: delivered.GasUsed,
    block_url: `${receipts.rpc}/block?height=${tx.height}`, results_url: `${receipts.rpc}/block_results?height=${tx.height}` });
}
const payout = verified.find(tx => tx.label === 'bounty-1-approve-payout');
assert(payout.events.some(event => event['@type'] === '/bank.TransferEvent' && event.to === receipts.contributor && event.coins === '10000000ugnot'), 'Bank event must prove 10 GNOT payout');
assert.equal(BigInt(receipts.payout_balance_after_ugnot) - BigInt(receipts.payout_balance_before_ugnot), 10000000n);
const stats = await client.stats();
assert.equal(stats.escrow_ugnot, '18000000'); assert.equal(stats.bank_balance_ugnot, '18000000');
assert.equal(stats.deposited_ugnot, '28000000'); assert.equal(stats.paid_ugnot, '10000000');
assert.equal(BigInt(stats.deposited_ugnot), BigInt(stats.escrow_ugnot) + BigInt(stats.paid_ugnot) + BigInt(stats.refunded_ugnot));
const pages = [];
for (const [name, route, expected] of [
  ['home', '', ['18.000000 GNOT', '10.000000 GNOT', 'Webhook', 'Snapshot']],
  ['bounty-1', 'bounty/1', ['PAID', '10.000000 GNOT', 'Maintainer review', 'Review pull request']],
  ['bounty-2', 'bounty/2', ['OPEN', '12.000000 GNOT', 'Apply / submit PR', 'Top up escrow']],
  ['bounty-3', 'bounty/3', ['OPEN', '6.000000 GNOT', 'Snapshot']],
  ['leaderboard', 'leaderboard', [receipts.contributor, '10.000000 GNOT', '5.0 / 5']],
  ['profile', 'u/' + receipts.contributor, ['Contributor profile', '10.000000 GNOT', '5.0 / 5']],
  ['tag-go', '?tag=go', ['6.000000 GNOT', 'Snapshot', 'Tag:']],
]) {
  const url = base + (route ? ':' + route : '');
  const response = await fetch(url, { signal: AbortSignal.timeout(20000), cache: 'no-store' });
  assert.equal(response.status, 200);
  const html = await response.text();
  for (const text of expected) assert(html.includes(text), `${name}: missing ${text}`);
  await writeFile(`evidence/live-${name}.html`, html);
  await writeFile(`evidence/live-${name}.md`, await client.render(route));
  pages.push({ name, url, http_status: response.status, expected_content: expected, content_verified: true, sha256: createHash('sha256').update(html).digest('hex') });
}
const source = [];
for (const name of ['taskvault.gno', 'render.gno', 'gnomod.toml']) {
  const live = await client.query('vm/qfile', receipts.realm + '/' + name);
  const local = await readFile('deployment/taskvault/' + name, 'utf8');
  // The chain appends deployment metadata to gnomod.toml; code bytes stay exact.
  const normalized = name === 'gnomod.toml' ? live.replace(/\n\[addpkg\][\s\S]*$/, '').trimEnd() + '\n' : live;
  assert.equal(normalized, local, `${name}: deployed source must match staged source`);
  if (name === 'gnomod.toml') await writeFile('evidence/live-gnomod.toml', live);
  source.push({ name, sha256: createHash('sha256').update(live).digest('hex'), deployed_matches_staged: true,
    normalization: name === 'gnomod.toml' ? 'Removed chain-appended [addpkg] deployment metadata only' : 'none' });
}
const metadata = JSON.parse(await client.query('vm/qpkgmeta_json', receipts.realm));
assert.equal(metadata.status, 'live');
await writeFile('evidence/live-verification.json', JSON.stringify({ checked_at: new Date().toISOString(), chain_id: 'onyx-1', realm: receipts.realm,
  package_metadata: metadata, transactions: verified, stats, payout_delta_ugnot: receipts.payout_delta_ugnot, pages, source,
  disclosure: 'Both wallets are locally controlled testnet demo accounts. The supplied GitHub PR reference is not publicly accessible at verification time.' }, null, 2) + '\n');
console.log(`PASS: ${verified.length} transaction hashes matched block bytes and successful execution; 10 GNOT bank payout event; ${pages.length} live HTTP 200 pages; staged/live source identical.`);
