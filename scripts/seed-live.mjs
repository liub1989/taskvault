#!/usr/bin/env node
// Explicit opt-in only. Signing input stays in memory; only public receipts are saved.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, writeFile, chmod } from 'node:fs/promises';
import { homedir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { TaskVaultClient } from '../mcp/lib.mjs';

if (!process.argv.includes('--execute')) throw new Error('Live testnet writes require --execute');
process.umask(0o077);
const realm = 'gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault';
const rpc = 'https://rpc.onyx.testnets.gno.land:443';
const client = new TaskVaultClient({ realm, rpc });
const wallet = homedir() + '/.gnokey_taskvault';
const passfile = homedir() + '/.config/taskvault/passphrase';
await chmod(passfile, 0o600);
const pass = (await readFile(passfile, 'utf8')).trim();
const deployer = 'g17c2963j3y2w0rg77wslrakf4updw6qr2paerff';
const contributor = (await readFile('evidence/contributor-address.txt', 'utf8')).trim();
const receiptPath = 'evidence/live-transactions.json';
let evidence;
try { evidence = JSON.parse(await readFile(receiptPath, 'utf8')); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  evidence = { chain_id: 'onyx-1', rpc, realm, deployer, contributor, started_at: new Date().toISOString(),
    deployment: { hash_base64: 'cczuKor4R0Y3v11WUq/suemxWrnZpWCy/0Jw+DALy4A=', height: '1494983' }, transactions: [] };
}
const save = () => writeFile(receiptPath, JSON.stringify(evidence, null, 2) + '\n');
async function balance(address) {
  const account = JSON.parse(await client.query('auth/accounts/' + address, ''));
  return BigInt(account?.BaseAccount?.coins?.match(/(\d+)ugnot/)?.[1] || '0');
}
assert.equal((await client.status()).node_info.network, 'onyx-1');
assert.equal(JSON.parse(await client.query('vm/qpkgmeta_json', realm)).status, 'live');
if (!evidence.balances_before) {
  evidence.balances_before = { deployer_ugnot: String(await balance(deployer)), contributor_ugnot: String(await balance(contributor)) };
  assert((await balance(deployer)) > 40000000n, 'Require funding plus fee/storage headroom');
  await save();
}

async function transaction(label, key, fn, args, send = '0', transfer = false) {
  if (evidence.transactions.some(tx => tx.label === label)) return;
  const argv = ['maketx', transfer ? 'send' : 'call', '-home', wallet, '-insecure-password-stdin', '-remote', rpc, '-chainid', 'onyx-1',
    '-gas-wanted', '20000000', '-gas-fee', '200000ugnot'];
  if (transfer) argv.push('-to', contributor);
  else argv.push('-pkgpath', realm, '-func', fn, '-max-deposit', '5000000ugnot');
  if (send !== '0') argv.push('-send', send + 'ugnot');
  for (const arg of args) argv.push('-args', String(arg));
  argv.push(key);
  const result = await new Promise((resolve, reject) => {
    const child = spawn('gnokey', argv, { stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', data => { output += data; });
    child.stderr.on('data', data => { output += data; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, output }));
    child.stdin.end(pass + '\n');
  });
  // Never print raw signing output. Only these public receipt fields can escape.
  const hash = result.output.match(/TX HASH:\s*(\S+)/)?.[1];
  const height = result.output.match(/HEIGHT:\s*(\d+)/)?.[1];
  if (result.code !== 0 || !hash || !height || !result.output.includes('OK!')) {
    const errorTypes = [...result.output.matchAll(/(?:Error|error|panic|insufficient|gas|deposit)[^\r\n]{0,180}/g)].map(m => m[0]);
    // Do not echo an unknown tool's output or accidentally a future password prompt.
    evidence.last_failure = { label, exit_code: result.code, recorded_at: new Date().toISOString() };
    await save();
    throw new Error(`${label} failed (exit ${result.code}); signing output suppressed; error categories: ${errorTypes.map(s => s.split(/[:(]/)[0]).join(', ')}`);
  }
  const receipt = { label, signer: key, function: transfer ? 'bank.Send' : fn, args, send_ugnot: send,
    gas_fee_ugnot: '200000', hash_base64: hash, hash_hex: Buffer.from(hash, 'base64').toString('hex').toUpperCase(), height,
    gas_used: result.output.match(/GAS USED:\s*(\d+)/)?.[1], confirmed_at: new Date().toISOString() };
  evidence.transactions.push(receipt); delete evidence.last_failure;
  await save();
  console.log(`CONFIRMED ${label}: height ${height}, ${hash}`);
}
const call = (label, key, fn, args, send) => transaction(label, key, fn, args, send);
const owner = 'taskvault-deployer', worker = 'taskvault-contributor';
if (!evidence.deadline_height) { evidence.deadline_height = String(BigInt((await client.status()).sync_info.latest_block_height) + 200000n); await save(); }
const deadline = evidence.deadline_height;
await transaction('fund-contributor', owner, '', [], '3000000', true);
await call('bounty-1-create', owner, 'CreateBounty', ['Ship TaskVault MCP live realm integration and judge walkthrough', 'https://github.com/liub1989/taskvault', 'https://github.com/liub1989/taskvault#live-deployment', 'mcp,nodejs,testing', 'intermediate', deadline], '8000000');
await call('bounty-1-top-up', owner, 'AddFunding', ['1'], '2000000');
await call('bounty-1-apply', worker, 'ApplyOrSubmit', ['1', '', 'I will wire the CLI and MCP client to the deployed Onyx realm, add live query coverage, and document exact integer escrow and unsigned commands.']);
await call('bounty-1-assign', owner, 'Assign', ['1', contributor]);
await call('bounty-1-submit', worker, 'ApplyOrSubmit', ['1', 'https://github.com/liub1989/taskvault/pull/1', 'Live RPC integration is ready for review: status, search, bounty detail, and read-only rendering. Repository publication is pending; this is the maintainer-specified PR reference.']);
await call('bounty-1-request-revision', owner, 'RequestRevision', ['1', 'Please assert the paid-state escrow is zero, preserve ugnot values as decimal strings, cover tag-filtered open search, and prove generated commands use broadcast=false before merging.']);
await call('bounty-1-resubmit', worker, 'ApplyOrSubmit', ['1', 'https://github.com/liub1989/taskvault/pull/1', 'Addressed review: exact ugnot strings, zero-escrow paid state, tag-filter coverage, and unsigned command assertions. Local source and live test evidence are included in the submission pack; PR publication remains pending.']);
if (!evidence.payout_balance_before_ugnot) { evidence.payout_balance_before_ugnot = String(await balance(contributor)); await save(); }
await call('bounty-1-approve-payout', owner, 'ApproveAndPayout', ['1', '5']);
// Broadcast confirmation can precede a public query node's next state commit.
// Poll the actual balance rather than treating that stale read as a failed payout.
for (let attempt = 0; attempt < 30; attempt++) {
  evidence.payout_balance_after_ugnot = String(await balance(contributor));
  if (BigInt(evidence.payout_balance_after_ugnot) - BigInt(evidence.payout_balance_before_ugnot) === 10000000n) break;
  await delay(1000);
}
await save();
assert.equal(BigInt(evidence.payout_balance_after_ugnot) - BigInt(evidence.payout_balance_before_ugnot), 10000000n, 'Contributor must receive exactly 10 GNOT');
assert.equal((await client.bounty('1')).status, 'paid');
await call('bounty-2-create', owner, 'CreateBounty', ['Add Webhook & Telegram Alerting to TaskVault MCP Server', 'https://github.com/liub1989/taskvault', 'https://github.com/liub1989/taskvault/blob/main/ROADMAP.md#webhook--telegram-alerting', 'mcp,nodejs,alerts', 'intermediate', deadline], '12000000');
await call('bounty-3-create', owner, 'CreateBounty', ['Build Onyx Testnet Indexer Snapshot Export for Contributor Analytics', 'https://github.com/liub1989/taskvault', 'https://github.com/liub1989/taskvault/blob/main/ROADMAP.md#indexer-snapshot-export', 'indexer,analytics,go', 'advanced', deadline], '6000000');
let stats;
for (let attempt = 0; attempt < 30; attempt++) {
  stats = await client.stats();
  if (stats.escrow_ugnot === '18000000' && stats.bounties === '3') break;
  await delay(1000);
}
assert.equal(stats.escrow_ugnot, '18000000'); assert.equal(stats.bank_balance_ugnot, '18000000');
assert.equal(stats.paid_ugnot, '10000000'); assert.equal(stats.deposited_ugnot, '28000000');
assert.equal(stats.completed, '1'); assert.equal(stats.bounties, '3');
const leaderboard = await client.render('leaderboard');
assert(leaderboard.includes(contributor) && leaderboard.includes('10.000000 GNOT') && leaderboard.includes('5.0 / 5'));
evidence.stats = stats; evidence.balances_after = { deployer_ugnot: String(await balance(deployer)), contributor_ugnot: String(await balance(contributor)) };
evidence.payout_delta_ugnot = '10000000'; evidence.completed_at = new Date().toISOString(); await save();
await writeFile('evidence/live-leaderboard.md', leaderboard);
console.log('PASS: real on-chain lifecycle, exact 10 GNOT payout, 18 GNOT native escrow, leaderboard 5/5.');
