export const DEFAULT_RPC = 'https://rpc.onyx.testnets.gno.land:443';
export const DEFAULT_REALM = 'gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault';
const MAX_INT = 9223372036854775807n;
const statuses = ['open', 'assigned', 'submitted', 'revision', 'paid', 'cancelled'];

export function integer(value, { zero = false } = {}) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) throw new Error('Use a decimal string for large integers');
  const text = String(value);
  if (!/^(0|[1-9][0-9]*)$/.test(text) || BigInt(text) > MAX_INT || (!zero && text === '0')) throw new Error('Expected a positive int64 decimal string');
  return text;
}

export function realmPath(value) {
  if (typeof value !== 'string' || !/^gno\.land\/r\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/.test(value)) throw new Error('Invalid realm path');
  return value;
}

function rpcURL(value) {
  const url = new URL(value);
  if (url.username || url.password || !['https:', 'http:'].includes(url.protocol)) throw new Error('Expected an HTTP(S) RPC URL without credentials');
  return url;
}

export class RPCError extends Error {
  constructor(message, detail) { super(message); this.name = 'RPCError'; this.detail = detail; }
}

// qeval returns a typed Gno value, e.g. ("{\"id\":\"1\"}" string).
// strconv.Quote uses Go escapes; JSON shares most, with these extra forms.
export function decodeGnoString(raw) {
  const match = raw.trim().match(/^\(("(?:[^"\\]|\\.)*") string\)$/s);
  if (!match) throw new RPCError('Unexpected qeval result: expected a typed string');
  const compatible = match[1].replace(/\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}|x([0-9a-fA-F]{2})|a|v|U([0-9a-fA-F]{8}))/g, (escape, hex, unicode) => {
    if (hex) return '\\u00' + hex;
    if (unicode) return JSON.stringify(String.fromCodePoint(parseInt(unicode, 16))).slice(1, -1);
    if (escape === '\\a') return '\\u0007';
    if (escape === '\\v') return '\\u000b';
    return escape;
  });
  return JSON.parse(compatible);
}

export class TaskVaultClient {
  constructor({ rpc = process.env.TASKVAULT_RPC || DEFAULT_RPC, realm = process.env.TASKVAULT_REALM || DEFAULT_REALM, fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
    this.rpc = rpcURL(rpc).toString(); this.realm = realmPath(realm); this.fetch = fetchImpl; this.timeoutMs = timeoutMs;
  }

  async request(endpoint, params = {}) {
    const url = new URL(endpoint, this.rpc);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    const response = await this.fetch(url, { signal: AbortSignal.timeout(this.timeoutMs), cache: 'no-store', headers: { accept: 'application/json' } });
    if (!response.ok) throw new RPCError(`RPC HTTP ${response.status}`);
    const body = await response.json();
    if (body.error) throw new RPCError(body.error.message || 'JSON-RPC error', body.error);
    if (!body.result) throw new RPCError('RPC response missing result');
    return body.result;
  }

  async query(path, data) {
    const result = await this.request('/abci_query', { path: JSON.stringify(path), data: '0x' + Buffer.from(data, 'utf8').toString('hex') });
    const response = result.response;
    if (!response) throw new RPCError('RPC response missing ABCI response');
    const base = response.ResponseBase || response;
    if (base.Error || base.error || (base.code && base.code !== 0)) {
      const type = base.Error?.['@type'] || base.error || base.code;
      throw new RPCError(`ABCI query failed (${type}). Check that ${this.realm} is deployed and active on this chain.`, base.Log || base.log);
    }
    const data64 = base.Data ?? base.data;
    return data64 ? Buffer.from(data64, 'base64').toString('utf8') : '';
  }

  async status() { return this.request('/status'); }
  async render(path = '') {
    if (typeof path !== 'string' || path.length > 1024) throw new Error('Render path must be at most 1024 characters');
    return this.query('vm/qrender', `${this.realm}:${path}`);
  }
  async evalString(expression) { return decodeGnoString(await this.query('vm/qeval', `${this.realm}.${expression}`)); }
  async stats() { return JSON.parse(await this.evalString('StatsJSON()')); }
  async bounty(id) { return JSON.parse(await this.evalString(`BountyJSON(${integer(id)})`)); }
  async search({ status = 'open', tag = '', after = '0' } = {}) {
    if (!statuses.includes(status)) throw new Error('Invalid bounty status');
    if (typeof tag !== 'string' || (tag !== '' && !/^[a-z0-9-]{1,20}$/.test(tag))) throw new Error('Invalid tag');
    return JSON.parse(await this.evalString(`SearchJSON(${JSON.stringify(status)},${JSON.stringify(tag)},${integer(after, { zero: true })})`));
  }
}

export const CALLS = {
  CreateBounty: ['title', 'repoURL', 'issueURL', 'tags', 'difficulty', 'deadlineHeight'],
  AddFunding: ['id'], ApplyOrSubmit: ['id', 'prURL', 'note'], Assign: ['id', 'contributor'],
  RequestRevision: ['id', 'note'], ApproveAndPayout: ['id', 'rating'], CancelBounty: ['id'],
};

function validateCall(fn, args, amount) {
  if (!Object.hasOwn(CALLS, fn)) throw new Error('Unknown TaskVault function');
  const fields = CALLS[fn];
  if (!Array.isArray(args) || args.length !== fields.length) throw new Error(`${fn} expects arguments: ${fields.join(', ')}`);
  args = args.map((value, i) => {
    if (['id', 'deadlineHeight', 'rating'].includes(fields[i])) return integer(value);
    if (typeof value !== 'string' || value.includes('\0') || Buffer.byteLength(value, 'utf8') > 1000) throw new Error(`Invalid ${fields[i]}`);
    return value;
  });
  if (fn === 'ApproveAndPayout' && BigInt(args[1]) > 5n) throw new Error('Rating must be 1..5');
  if (fn === 'Assign' && !/^g1[023456789acdefghjklmnpqrstuvwxyz]{38}$/.test(args[1])) throw new Error('Invalid contributor address');
  const payable = fn === 'CreateBounty' || fn === 'AddFunding';
  if (payable) integer(amount);
  else if (amount !== '0') throw new Error('This function does not accept payment');
  if (fn === 'CreateBounty') {
    if (!args[0].trim() || Buffer.byteLength(args[0], 'utf8') > 120) throw new Error('Title must be 1..120 UTF-8 bytes');
    if (!['starter', 'intermediate', 'advanced'].includes(args[4])) throw new Error('Invalid difficulty');
    const tags = args[3].toLowerCase().split(',').map(s => s.trim());
    if (args[3].length > 120 || tags.length > 6 || tags.some(s => !/^[a-z0-9-]{1,20}$/.test(s))) throw new Error('Invalid tags');
  }
  for (const [i, field] of fields.entries()) {
    if (['repoURL', 'issueURL', 'prURL'].includes(field) && !(field === 'prURL' && args[i] === '')) {
      if (!/^https:\/\/[^\s<>\\"'`\[\]()]+$/.test(args[i]) || Buffer.byteLength(args[i], 'utf8') > 240) throw new Error(`Invalid HTTPS ${field}`);
    }
    if (field === 'note' && !args[i].trim()) throw new Error('Note must not be blank');
  }
  return args;
}

export function shellQuote(value) { return "'" + String(value).replaceAll("'", "'\\''") + "'"; }

// Produces an unsigned transaction only. This module never loads keys, signs,
// launches processes, or broadcasts a transaction.
export function callCommand({ fn, args, send = '0', key = 'taskvault-deployer', realm = DEFAULT_REALM, rpc = DEFAULT_RPC, home = '~/.gnokey_taskvault' }) {
  realmPath(realm); rpcURL(rpc);
  const amount = integer(send, { zero: true });
  args = validateCall(fn, args, amount);
  if (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(key)) throw new Error('Invalid local key name');
  if (typeof home !== 'string' || !home.length || home.includes('\0')) throw new Error('Invalid wallet directory');
  const argv = ['gnokey', 'maketx', 'call', '-broadcast=false', '-chainid', 'onyx-1', '-remote', rpc, '-home', home, '-pkgpath', realm, '-func', fn, '-gas-wanted', '10000000', '-gas-fee', '1000000ugnot', '-max-deposit', '10000000ugnot'];
  if (amount !== '0') argv.push('-send', `${amount}ugnot`);
  for (const arg of args) argv.push('-args', arg);
  argv.push(key);
  // Tilde inside shell quotes does not expand. Use the shell's HOME expansion
  // only for this exact supported prefix; all following characters stay quoted.
  const command = argv.map((arg, i) => i === 0 ? arg : (argv[i - 1] === '-home' && home.startsWith('~/') ? '"$HOME"/' + shellQuote(home.slice(2)) : shellQuote(arg))).join(' ');
  return { command, argv, mode: 'unsigned', function: fn, argumentNames: CALLS[fn], send_ugnot: amount };
}
