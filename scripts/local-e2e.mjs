#!/usr/bin/env node
// Real signed transactions against an isolated local node. Wallet material is
// captured in memory/protected temp storage and never written to test output.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, chmod, rm, writeFile, readFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { TaskVaultClient } from '../mcp/lib.mjs';
import { dispatch } from '../mcp/server.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const packageDir = resolve(project, process.argv[2] || './r/taskvault');
const moduleText = await readFile(packageDir + '/gnomod.toml', 'utf8');
const localRealm = moduleText.match(/^module\s*=\s*"([^"]+)"/m)?.[1];
assert(localRealm, 'Package must declare a realm module');
const wallet = await mkdtemp(tmpdir() + '/taskvault-local-e2e-');
await chmod(wallet, 0o700);
const passphrase = randomBytes(32).toString('base64url');
const binary = name => process.env[name.toUpperCase() + '_BIN'] || `${homedir()}/go/bin/${name}`;

function run(cmd, args, input = '') {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: project, stdio: ['pipe', 'pipe', 'pipe'] });
    let output = ''; child.stdout.on('data', data => { output += data; }); child.stderr.on('data', data => { output += data; });
    child.on('error', reject); child.on('close', code => resolve({ code, output })); child.stdin.end(input);
  });
}

async function port() {
  const server = createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port;
}

let node;
try {
  const accounts = {};
  for (const key of ['maintainer', 'contributor']) {
    const result = await run(binary('gnokey'), ['add', '-home', wallet, '-nobackup', '-insecure-password-stdin', key], `${passphrase}\n${passphrase}\n`);
    assert.equal(result.code, 0, 'Local wallet creation failed; sensitive output suppressed');
    accounts[key] = result.output.match(/\bg1[023456789acdefghjklmnpqrstuvwxyz]{38}\b/)?.[0];
    assert(accounts[key]);
  }
  const rpcPort = await port(), webPort = await port();
  const rpc = `http://127.0.0.1:${rpcPort}`;
  node = spawn(binary('gnodev'), ['local', '-home', wallet, '-interactive=false', '-no-examples', '-extra-root', `${homedir()}/.config/gno/pkg/mod`, '-node-rpc-listener', `127.0.0.1:${rpcPort}`, '-web-listener', `127.0.0.1:${webPort}`, packageDir], { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
  let logs = '';
  node.stdout.on('data', data => { logs += data; }); node.stderr.on('data', data => { logs += data; });
  node.on('error', () => {});
  const client = new TaskVaultClient({ rpc, realm: localRealm, timeoutMs: 3000 });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (node.exitCode !== null) {
      // Startup logs contain public chain information only; still do not print
      // raw subprocess output in case a future tool version includes key data.
      await writeFile(wallet + '/node.log', logs, { mode: 0o600 });
      throw new Error('Local node exited before readiness (raw logs suppressed)');
    }
    try { await client.render(); ready = true; break; } catch { await delay(300); }
  }
  assert(ready, 'Local node failed readiness');

  async function call(key, fn, args, send = '0', fails = false) {
    const argv = ['maketx', 'call', '-home', wallet, '-insecure-password-stdin', '-remote', rpc, '-chainid', 'dev', '-pkgpath', client.realm, '-func', fn, '-gas-wanted', '100000000', '-gas-fee', '1000000ugnot', '-max-deposit', '100000000ugnot', '-simulate', 'skip'];
    if (send !== '0') argv.push('-send', send + 'ugnot');
    for (const arg of args) argv.push('-args', String(arg));
    argv.push(key);
    const result = await run(binary('gnokey'), argv, passphrase + '\n');
    if (fails) assert.notEqual(result.code, 0, `${fn} should have failed`);
    else if (result.code !== 0) {
      await writeFile(wallet + '/transaction.log', result.output, { mode: 0o600 });
      throw new Error(`${fn} failed (raw signing output suppressed)`);
    }
  }
  const height = BigInt((await client.status()).sync_info.latest_block_height);
  await call('maintainer', 'CreateBounty', ['Ship a tested parser', 'https://github.com/example/project', 'https://github.com/example/project/issues/1', 'go,parser', 'intermediate', String(height + 1000n)], '2000000');
  await call('maintainer', 'AddFunding', ['1'], '1000000');
  assert.equal((await client.bounty('1')).escrow_ugnot, '3000000');
  const search = await dispatch({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'taskvault_search', arguments: { tag: 'go' } } }, client);
  assert.equal(JSON.parse(search.content[0].text).items[0].id, '1');
  await writeFile(project + '/evidence/demo-home.md', await client.render());
  await call('contributor', 'ApplyOrSubmit', ['1', '', 'I will implement the parser and tests.']);
  await call('maintainer', 'Assign', ['1', accounts.contributor]);
  // This failed DeliverTx receives a -send before entering the realm. Both
  // the native transfer and realm accounting must roll back when it rejects.
  const realmCoins = async () => (await client.stats()).bank_balance_ugnot;
  const escrowBeforeFailure = await realmCoins();
  await call('maintainer', 'AddFunding', ['1'], '777', true);
  assert.equal(await realmCoins(), escrowBeforeFailure, 'Rejected top-up must roll back native coins');
  assert.equal((await client.bounty('1')).escrow_ugnot, '3000000');
  await call('contributor', 'ApplyOrSubmit', ['1', 'https://github.com/example/project/pull/2', 'Ready for review']);
  await call('maintainer', 'RequestRevision', ['1', 'Please cover malformed input']);
  await writeFile(project + '/evidence/demo-bounty-review.md', await client.render('bounty/1'));
  await call('contributor', 'ApplyOrSubmit', ['1', 'https://github.com/example/project/pull/2', 'Added malformed input coverage']);
  const before = await client.bounty('1');
  await call('contributor', 'ApproveAndPayout', ['1', '5'], '0', true);
  assert.deepEqual(await client.bounty('1'), before, 'Unauthorized DeliverTx must preserve bounty');
  const accountBalance = async address => {
    const result = JSON.parse(await client.query(`auth/accounts/${address}`, ''));
    return BigInt(result.BaseAccount.coins.match(/(\d+)ugnot/)[1]);
  };
  const balanceBefore = await accountBalance(accounts.contributor);
  await call('maintainer', 'ApproveAndPayout', ['1', '5']);
  assert.equal(await accountBalance(accounts.contributor) - balanceBefore, 3000000n);
  assert.equal((await client.bounty('1')).status, 'paid');
  await call('maintainer', 'ApproveAndPayout', ['1', '5'], '0', true);
  await call('maintainer', 'CancelBounty', ['1'], '0', true);
  assert.equal(await accountBalance(accounts.contributor) - balanceBefore, 3000000n, 'No double payout');
  const edgeTitle = 'Write the next guide \u0007\u{e0001}\\x41 "quoted"\n';
  await call('maintainer', 'CreateBounty', [edgeTitle, 'https://github.com/example/project', 'https://github.com/example/project/issues/3', 'docs', 'starter', String(height + 1000n)], '1000000');
  assert.equal((await client.bounty('2')).title, edgeTitle, 'JSON must round-trip control characters and Unicode');
  await call('maintainer', 'CancelBounty', ['2']);
  await call('maintainer', 'CancelBounty', ['2'], '0', true);
  assert.equal((await client.bounty('2')).escrow_ugnot, '0');
  assert.equal((await client.stats()).escrow_ugnot, '0');
  assert.equal((await client.stats()).paid_ugnot, '3000000');
  assert.equal((await client.stats()).refunded_ugnot, '1000000');
  await writeFile(project + '/evidence/demo-leaderboard.md', await client.render('leaderboard'));
  await writeFile(project + '/evidence/demo-profile.md', await client.render('u/' + accounts.contributor));
  const web = await fetch(`http://127.0.0.1:${webPort}${client.realm.replace(/^gno\.land/, '')}:?status=paid`);
  assert.equal(web.status, 200);
  const html = await web.text(); assert.match(html, /Ship a tested parser/);
  await writeFile(project + '/evidence/demo-gnoweb.html', html);
  console.log(`Tested local realm: ${client.realm}`);
  assert.equal(await realmCoins(), '0', 'All escrow coins must be paid or refunded');
  console.log('PASS local signed-transaction E2E: create → top-up → MCP search → apply → assign → submit → revision → resubmit → payout → reputation; rejected payable DeliverTx rolls back native coins; unauthorized call, double payout and double refund rejected; escrow conservation verified; gnoweb paid filter rendered.');
} finally {
  if (node && node.exitCode === null) {
    node.kill('SIGTERM');
    await Promise.race([new Promise(resolve => node.once('close', resolve)), delay(2000)]);
    if (node.exitCode === null) node.kill('SIGKILL');
  }
  await rm(wallet, { recursive: true, force: true });
}
