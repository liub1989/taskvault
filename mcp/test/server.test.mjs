import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dispatch, tools } from '../server.mjs';

const request = (method, params = {}) => ({ jsonrpc: '2.0', id: 1, method, params });

test('MCP initialize, discover tools and ping', async () => {
  assert.equal((await dispatch(request('initialize'))).serverInfo.name, 'taskvault-mcp');
  assert.equal((await dispatch(request('tools/list'))).tools.length, 6);
  assert.deepEqual(await dispatch(request('ping')), {});
  assert(tools.every(t => t.annotations.readOnlyHint));
});

test('MCP invokes client and returns useful errors', async () => {
  const client = { search: async value => ({ items: [value] }), bounty: async () => { throw new Error('Bounty not deployed'); } };
  const result = await dispatch(request('tools/call', { name: 'taskvault_search', arguments: { tag: 'go' } }), client);
  assert.equal(JSON.parse(result.content[0].text).items[0].tag, 'go');
  const failed = await dispatch(request('tools/call', { name: 'taskvault_bounty', arguments: { id: '1' } }), client);
  assert.equal(failed.isError, true); assert.match(failed.content[0].text, /not deployed/);
  await assert.rejects(dispatch(request('tools/call', { name: 'taskvault_search', arguments: { executable: 'rm' } }), client), /Unknown argument/);
  await assert.rejects(dispatch(request('tools/call', { name: 'taskvault_bounty' }), client), /Missing argument/);
  await assert.rejects(dispatch(request('unknown')), /Method not found/);
});

test('MCP stdio emits one JSON line per request and ignores notifications', () => {
  const messages = [request('initialize'), { jsonrpc: '2.0', method: 'notifications/initialized' }, request('tools/list'), request('ping')];
  const child = spawnSync(process.execPath, ['mcp/server.mjs'], { cwd: new URL('../../', import.meta.url), input: messages.map(x => JSON.stringify(x)).join('\n') + '\n{bad json}\n', encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr); assert.equal(child.stderr, '');
  const lines = child.stdout.trim().split('\n').map(x => JSON.parse(x));
  assert.equal(lines.length, 4); assert.equal(lines[0].result.serverInfo.name, 'taskvault-mcp');
  assert.equal(lines[1].result.tools.length, 6); assert.equal(lines[3].error.code, -32700);
});

test('CLI runs as an executable and rejects unsafe command inputs', () => {
  const result = spawnSync(process.execPath, ['mcp/cli.mjs', 'command', JSON.stringify({ fn: 'AddFunding', args: ['1'], send: '1000000' })], { cwd: new URL('../../', import.meta.url), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(result.stdout).send_ugnot, '1000000');
  const failed = spawnSync(process.execPath, ['mcp/cli.mjs', 'bounty', '1);panic("oops")'], { cwd: new URL('../../', import.meta.url), encoding: 'utf8' });
  assert.equal(failed.status, 1); assert.match(failed.stderr, /positive int64/);
});

test('installed CLI and MCP symlink entry points execute', t => {
  const dir = mkdtempSync(tmpdir() + '/taskvault-bin-test-');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  symlinkSync(fileURLToPath(new URL('../cli.mjs', import.meta.url)), dir + '/taskvault-cli');
  symlinkSync(fileURLToPath(new URL('../server.mjs', import.meta.url)), dir + '/taskvault-mcp');
  const cli = spawnSync(process.execPath, [dir + '/taskvault-cli', 'help'], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr); assert.match(cli.stdout, /TaskVault CLI/);
  const mcp = spawnSync(process.execPath, [dir + '/taskvault-mcp'], { encoding: 'utf8', input: JSON.stringify(request('initialize')) + '\n' });
  assert.equal(mcp.status, 0, mcp.stderr); assert.equal(JSON.parse(mcp.stdout).result.serverInfo.name, 'taskvault-mcp');
});
