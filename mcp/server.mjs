#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TaskVaultClient, callCommand, CALLS } from './lib.mjs';

const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const schema = properties => ({ type: 'object', properties, additionalProperties: false });
const string = description => ({ type: 'string', description });
export const tools = [
  { name: 'taskvault_search', description: 'Search funded milestones, using status/tag filters and the next_after cursor.', inputSchema: schema({ status: string('open, assigned, submitted, revision, paid, cancelled'), tag: string('Exact lowercase tag'), after: string('Exclusive ID cursor, default 0') }), annotations },
  { name: 'taskvault_bounty', description: 'Inspect a milestone, its exact escrow, selected contributor, PRs, and revision note.', inputSchema: { ...schema({ id: string('Positive bounty ID') }), required: ['id'] }, annotations },
  { name: 'taskvault_stats', description: 'Read total locked, paid, refunded, and completed milestone statistics.', inputSchema: schema({}), annotations },
  { name: 'taskvault_render', description: 'Read the zero-JavaScript gnoweb page as markdown.', inputSchema: schema({ path: string('Empty, bounty/ID, leaderboard, u/ADDRESS, optionally ?status=open&tag=go') }), annotations },
  { name: 'taskvault_status', description: 'Inspect the configured chain RPC, including chain ID and block height.', inputSchema: schema({}), annotations },
  { name: 'taskvault_call_command', description: `Generate an exact unsigned gnokey call command, without executing it. Functions and ordered arguments: ${JSON.stringify(CALLS)}. Payments are positive integer ugnot strings for CreateBounty and AddFunding only.`, inputSchema: { ...schema({ fn: { type: 'string', enum: Object.keys(CALLS) }, args: { type: 'array', items: { type: 'string' } }, send: string('Integer ugnot, default 0'), key: string('Local key name, default taskvault-deployer') }), required: ['fn', 'args'] }, annotations: { ...annotations, openWorldHint: false } },
];

function invalid(message, code = -32602) { return Object.assign(new Error(message), { code }); }
function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }

export async function dispatch(request, client = new TaskVaultClient()) {
  if (!object(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string') throw invalid('Invalid JSON-RPC request', -32600);
  const params = request.params ?? {};
  if (!object(params)) throw invalid('params must be an object');
  switch (request.method) {
    case 'initialize': return { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'taskvault-mcp', version: '0.1.0' }, instructions: 'Read on-chain TaskVault bounties and generate unsigned gnokey commands. Amounts and IDs are decimal strings. This server does not access wallets or broadcast transactions.' };
    case 'ping': return {};
    case 'notifications/initialized': case 'notifications/cancelled': return undefined;
    case 'tools/list': return { tools };
    case 'tools/call': {
      const tool = tools.find(tool => tool.name === params.name);
      if (!tool) throw invalid('Unknown tool');
      const args = params.arguments ?? {};
      if (!object(args)) throw invalid('arguments must be an object');
      for (const key of Object.keys(args)) if (!Object.hasOwn(tool.inputSchema.properties, key)) throw invalid(`Unknown argument: ${key}`);
      for (const key of tool.inputSchema.required || []) if (!Object.hasOwn(args, key)) throw invalid(`Missing argument: ${key}`);
      try {
        let value;
        switch (params.name) {
          case 'taskvault_search': value = await client.search(args); break;
          case 'taskvault_bounty': value = await client.bounty(args.id); break;
          case 'taskvault_stats': value = await client.stats(); break;
          case 'taskvault_render': value = await client.render(args.path); break;
          case 'taskvault_status': value = await client.status(); break;
          case 'taskvault_call_command': value = callCommand({ ...args, realm: client.realm, rpc: client.rpc }); break;
        }
        return { content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] };
      } catch (error) { return { isError: true, content: [{ type: 'text', text: error.message }] }; }
    }
    default: throw invalid('Method not found', -32601);
  }
}

export function serve(input = process.stdin, output = process.stdout) {
  const client = new TaskVaultClient();
  const lines = createInterface({ input, crlfDelay: Infinity });
  let pending = Promise.resolve();
  const write = value => output.write(JSON.stringify(value) + '\n');
  lines.on('line', line => {
    pending = pending.then(async () => {
      let request;
      try {
        if (Buffer.byteLength(line) > 65536) throw invalid('Request too large', -32600);
        try { request = JSON.parse(line); } catch { throw invalid('Parse error', -32700); }
        const result = await dispatch(request, client);
        if (Object.hasOwn(request, 'id')) write({ jsonrpc: '2.0', id: request.id, result: result ?? {} });
      } catch (error) {
        if (request && object(request) && !Object.hasOwn(request, 'id')) return;
        write({ jsonrpc: '2.0', id: request?.id ?? null, error: { code: error.code || -32603, message: error.message } });
      }
    });
  });
  return { lines, done: () => pending };
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) serve();
