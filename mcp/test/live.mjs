import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TaskVaultClient, callCommand, DEFAULT_REALM, DEFAULT_RPC } from '../lib.mjs';

// Read-only integration tests against the actual seeded TaskVault deployment.
const realm = 'gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault';
const web = 'https://onyx.testnets.gno.land/' + realm.slice('gno.land/'.length);
const client = new TaskVaultClient({ realm, rpc: DEFAULT_RPC });
const contributor = 'g1wg0w2feqxas0uam0x7pdf2u2y9yvweh430j8xu';

test('defaults target the deployed TaskVault realm on synced onyx-1', async () => {
  assert.equal(DEFAULT_REALM, realm);
  assert.equal(new TaskVaultClient().realm, realm);
  const status = await client.status();
  assert.equal(status.node_info.network, 'onyx-1');
  assert.equal(status.sync_info.catching_up, false);
  assert(BigInt(status.sync_info.latest_block_height) >= 1494983n);
  const meta = JSON.parse(await client.query('vm/qpkgmeta_json', realm));
  assert.equal(meta.status, 'live');
  assert.equal(meta.creator, 'g17c2963j3y2w0rg77wslrakf4updw6qr2paerff');
});

test('native bank balance reconciles with escrow and conservation', async () => {
  const stats = await client.stats();
  assert.equal(stats.escrow_ugnot, '18000000');
  assert.equal(stats.bank_balance_ugnot, stats.escrow_ugnot);
  assert.equal(stats.paid_ugnot, '10000000');
  assert.equal(stats.completed, '1');
  assert.equal(stats.bounties, '3');
  assert.equal(BigInt(stats.deposited_ugnot), BigInt(stats.escrow_ugnot) + BigInt(stats.paid_ugnot) + BigInt(stats.refunded_ugnot));
});

test('search returns both actual open and funded milestones', async () => {
  const found = await client.search();
  assert.deepEqual(found.items.map(b => [b.id, b.status, b.escrow_ugnot]), [['2', 'open', '12000000'], ['3', 'open', '6000000']]);
});

test('live exact tag filters and pagination select different bounties', async () => {
  for (const [tag, id] of [['mcp', '2'], ['alerts', '2'], ['go', '3'], ['analytics', '3']]) {
    assert.deepEqual((await client.search({ tag })).items.map(b => b.id), [id]);
  }
  assert.deepEqual((await client.search({ tag: 'node' })).items, []);
  assert.deepEqual((await client.search({ after: '2' })).items.map(b => b.id), ['3']);
});

test('bounty #1 is paid with a reviewed PR, zero escrow, and 10 GNOT funded', async () => {
  const bounty = await client.bounty('1');
  assert.equal(bounty.status, 'paid');
  assert.equal(bounty.funded_ugnot, '10000000');
  assert.equal(bounty.escrow_ugnot, '0');
  assert.equal(bounty.winner, contributor);
  assert.match(bounty.revision, /paid-state escrow is zero/);
  assert.equal(bounty.applicants[0].pr, 'https://github.com/liub1989/taskvault/pull/1');
  assert.deepEqual((await client.search({ status: 'paid' })).items.map(b => b.id), ['1']);
});

test('live leaderboard and profile show completion, earnings, streak, and 5/5', async () => {
  const ranking = await client.render('leaderboard');
  assert(ranking.includes(contributor));
  assert.match(ranking, /\| 1 \| 10\.000000 GNOT \| 1 \| 5\.0 \/ 5 \|/);
  const profile = await client.render('u/' + contributor);
  assert.match(profile, /\| 1 \| 10\.000000 GNOT \| 1 \| 5\.0 \/ 5 \|/);
  assert.match(profile, /paid/);
});

test('live bounty #2 renders actionable txlink with the deployed realm and ID', async () => {
  const rendered = await client.render('bounty/2');
  assert.match(rendered, /12\.000000 GNOT/);
  assert.match(rendered, /Apply \/ submit PR/);
  assert.match(rendered, /ApplyOrSubmit/);
  assert(rendered.includes(`${realm.slice('gno.land'.length)}$help&func=ApplyOrSubmit&id=2`));
});

test('unsigned application command targets our live realm without signing or broadcasting', async () => {
  const bounty = await client.bounty('2');
  const command = callCommand({ fn: 'ApplyOrSubmit', args: [bounty.id, '', 'I will add webhook delivery with retries and tests.'], key: 'taskvault-contributor', realm: client.realm, rpc: client.rpc });
  assert.equal(command.mode, 'unsigned');
  assert(command.argv.includes('-broadcast=false'));
  assert.equal(command.argv[command.argv.indexOf('-pkgpath') + 1], realm);
  assert.equal(command.argv[command.argv.indexOf('-chainid') + 1], 'onyx-1');
  assert.equal(command.send_ugnot, '0');
});

for (const [route, expected] of [
  ['', ['TaskVault', '18.000000 GNOT', '10.000000 GNOT', 'Webhook', 'Snapshot']],
  [':bounty/1', ['PAID', '10.000000 GNOT', 'Maintainer review', 'Review pull request']],
  [':bounty/2', ['OPEN', '12.000000 GNOT', 'Apply / submit PR', 'Top up escrow']],
  [':bounty/3', ['OPEN', '6.000000 GNOT', 'Snapshot']],
  [':leaderboard', [contributor, '10.000000 GNOT', '5.0 / 5']],
  [':u/' + contributor, ['Contributor profile', contributor, '10.000000 GNOT', '5.0 / 5']],
]) {
  test(`live gnoweb HTTP 200 with expected data: ${route || 'home'}`, async () => {
    const response = await fetch(web + route, { signal: AbortSignal.timeout(20000) });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    const html = await response.text();
    for (const text of expected) assert(html.includes(text), `Missing rendered content: ${text}`);
  });
}
