import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { TaskVaultClient, callCommand, decodeGnoString, integer, CALLS } from '../lib.mjs';

const envelope = data => ({ result: { response: { ResponseBase: { Error: null, Data: Buffer.from(data).toString('base64') } } } });
const typed = value => `(${JSON.stringify(value)} string)`;

test('RPC round trip: qrender colon input, qeval dot input, exact integers and filters', async t => {
  const requests = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    requests.push(url);
    const data = Buffer.from((url.searchParams.get('data') || '').slice(2), 'hex').toString();
    const path = JSON.parse(url.searchParams.get('path') || 'null');
    let body;
    if (url.pathname === '/status') body = { result: { node_info: { network: 'onyx-1' } } };
    else if (path === 'vm/qrender') { assert.equal(data, 'gno.land/r/taskvault:bounty/3'); body = envelope('# TaskVault'); }
    else if (data.endsWith('.StatsJSON()')) body = envelope(typed('{"escrow_ugnot":"9007199254740993"}'));
    else if (data.endsWith('.BountyJSON(3)')) body = envelope(typed('{"id":"3","escrow_ugnot":"50"}'));
    else { assert.equal(data, 'gno.land/r/taskvault.SearchJSON("open","go",20)'); body = envelope(typed('{"items":[],"next_after":"21"}')); }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const client = new TaskVaultClient({ rpc: `http://127.0.0.1:${server.address().port}`, realm: 'gno.land/r/taskvault' });
  assert.equal((await client.status()).node_info.network, 'onyx-1');
  assert.equal(await client.render('bounty/3'), '# TaskVault');
  assert.equal((await client.stats()).escrow_ugnot, '9007199254740993');
  assert.equal((await client.bounty('3')).id, '3');
  assert.equal((await client.search({ tag: 'go', after: '20' })).next_after, '21');
  assert.equal(requests.length, 5);
});

test('typed string decoding handles Go escapes without changing literal backslashes', () => {
  assert.equal(decodeGnoString(typed('hello "world"\n\\x41\\U00000041')), 'hello "world"\n\\x41\\U00000041');
  assert.equal(decodeGnoString('("\\x41\\a\\v\\U0001f600" string)'), 'A\x07\x0b😀');
  assert.throws(() => decodeGnoString('(10 int64)'), /typed string/);
});

test('RPC reports ABCI, JSON-RPC, HTTP and malformed response errors', async () => {
  for (const [body, pattern] of [
    [{ result: { response: { ResponseBase: { Error: { '@type': '/vm.InvalidPkgPathError' }, Log: 'not deployed' } } } }, /Check that.*deployed/],
    [{ error: { message: 'denied' } }, /denied/], [{}, /missing result/], [{ result: {} }, /missing ABCI/],
  ]) {
    const client = new TaskVaultClient({ fetchImpl: async () => ({ ok: true, json: async () => body }) });
    await assert.rejects(client.stats(), pattern);
  }
  const client = new TaskVaultClient({ fetchImpl: async () => ({ ok: false, status: 503 }) });
  await assert.rejects(client.stats(), /503/);
});

test('client rejects expression injection and lossy integers before any network request', async () => {
  let called = false;
  const client = new TaskVaultClient({ fetchImpl: () => { called = true; throw new Error('network'); } });
  for (const id of ['1);CancelBounty(1)', -1, '9223372036854775808', 9007199254740992]) await assert.rejects(client.bounty(id));
  await assert.rejects(client.search({ tag: '");panic("injected")' }));
  await assert.rejects(client.search({ status: 'nonsense' }));
  await assert.rejects(client.render('x'.repeat(1025)));
  assert.equal(called, false);
  assert.throws(() => new TaskVaultClient({ realm: 'gno.land/r/foo.Render("")' }));
  assert.throws(() => new TaskVaultClient({ rpc: 'file:///tmp/socket' }));
  assert.equal(integer('9223372036854775807'), '9223372036854775807');
});

test('command builder covers all public actions and never enables broadcast', () => {
  const values = {
    CreateBounty: ['Parser', 'https://example.com/repo', 'https://example.com/issue', 'go,parser', 'advanced', '2000000'],
    AddFunding: ['1'], ApplyOrSubmit: ['1', 'https://example.com/pr', 'Ready'],
    Assign: ['1', 'g17c2963j3y2w0rg77wslrakf4updw6qr2paerff'], RequestRevision: ['1', 'Please add tests'], ApproveAndPayout: ['1', '5'], CancelBounty: ['1'],
  };
  for (const fn of Object.keys(CALLS)) {
    const value = callCommand({ fn, args: values[fn], send: ['CreateBounty', 'AddFunding'].includes(fn) ? '1000000' : '0' });
    assert.equal(value.mode, 'unsigned'); assert(value.argv.includes('-broadcast=false'));
    assert.equal(value.argv.filter(x => x === '-args').length, CALLS[fn].length);
    assert.equal(value.argv.includes('cross'), false);
    assert(value.command.includes('"$HOME"/\'.gnokey_taskvault\''));
  }
  assert.throws(() => callCommand({ fn: 'DestroyEverything', args: [] }), /Unknown/);
  assert.throws(() => callCommand({ fn: 'AddFunding', args: ['1'], send: '0' }));
  assert.throws(() => callCommand({ fn: 'CancelBounty', args: ['1'], send: '1' }), /does not accept/);
  assert.throws(() => callCommand({ fn: 'ApproveAndPayout', args: ['1', '6'] }), /Rating/);
});

test('shell command preserves quotes, command substitution, and newlines as inert arguments', () => {
  const note = "Reviewer said 'great'; $(printf injected) `whoami`\nNext line";
  const result = callCommand({ fn: 'RequestRevision', args: ['1', note] });
  // A shell function captures the real shell-parsed argument vector. No gnokey
  // process or signing happens, and malicious command text must stay literal.
  const script = 'gnokey() { python3 -c \'import sys,json; print(json.dumps(sys.argv[1:]))\' "$@"; }\n' + result.command;
  const parsed = spawnSync('bash', ['-c', script], { encoding: 'utf8' });
  assert.equal(parsed.status, 0, parsed.stderr);
  const argv = JSON.parse(parsed.stdout);
  assert.equal(argv[argv.length - 2], note);
  assert.equal(argv[argv.indexOf('-home') + 1], process.env.HOME + '/.gnokey_taskvault');
  assert.equal(argv[argv.indexOf('-args') + 1], '1');
});
