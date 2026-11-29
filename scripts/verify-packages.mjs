#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { readFile, writeFile } from 'node:fs/promises';
import { TaskVaultClient } from '../mcp/lib.mjs';

const client = new TaskVaultClient();
const source = process.env.GNOROOT || `${homedir()}/.local/share/taskvault/gno`;
const cache = `${process.env.GNOHOME || `${homedir()}/.config/gno`}/pkg/mod`;
const paths = [
  'chain/runtime/native.gno', 'chain/runtime/frame.gno', 'chain/runtime/unsafe/unsafe.gno', 'chain/banker/banker.gno',
  'gno.land/p/nt/avl/v0/doc.gno', 'gno.land/p/nt/avl/v0/node.gno', 'gno.land/p/nt/avl/v0/tree.gno',
  'gno.land/p/moul/txlink/v0/txlink.gno', 'gno.land/p/nt/markdown/sanitize/v0/sanitize.gno',
];
const results = [];
for (const path of paths) {
  const live = await client.query('vm/qfile', path);
  const stdlib = path.startsWith('chain/');
  const local = await readFile(stdlib ? `${source}/gnovm/stdlibs/${path}` : `${cache}/${path}`, 'utf8');
  const release = await readFile(`${source}/${stdlib ? 'gnovm/stdlibs' : 'examples'}/${path}`, 'utf8');
  const entry = { path, sha256: createHash('sha256').update(live).digest('hex'), matches_test_source: local === live, matches_release_example: release === live };
  results.push(entry); console.log(`${entry.matches_test_source ? 'MATCH' : 'MISMATCH'} ${path}`);
}
await writeFile(new URL('../evidence/verified-test-dependencies.json', import.meta.url), JSON.stringify(results, null, 2) + '\n');
if (results.some(r => !r.matches_test_source)) process.exitCode = 1;
