#!/usr/bin/env node
import { readFile, writeFile, mkdir, readdir, copyFile } from 'node:fs/promises';
import { callCommand } from '../mcp/lib.mjs';
const project = new URL('../', import.meta.url);
const address = (await readFile(new URL('evidence/deployer-address.txt', project), 'utf8')).trim();
if (!/^g1[023456789acdefghjklmnpqrstuvwxyz]{38}$/.test(address)) throw new Error('Invalid public deployer');
const realm = `gno.land/r/${address}/taskvault`;
const target = new URL('deployment/taskvault/', project);
await mkdir(target, { recursive: true });
for (const name of await readdir(new URL('r/taskvault/', project))) {
  if (name.endsWith('.gno') && !name.endsWith('_test.gno') && !name.endsWith('_filetest.gno')) await copyFile(new URL(`r/taskvault/${name}`, project), new URL(name, target));
}
await writeFile(new URL('gnomod.toml', target), `module = "${realm}"\ngno = "0.9"\n`);
const lines = [
  '#!/usr/bin/env bash', 'set -euo pipefail', 'umask 077', 'cd "$(dirname "$0")/.."',
  '# gnokey may create new database log files; keep the complete wallet private.',
  'trap \'find "$HOME/.gnokey_taskvault" -type f -exec chmod 600 {} +\' EXIT',
  'gnokey maketx addpkg -broadcast=false -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -home "$HOME/.gnokey_taskvault" \\',
  `  -pkgpath '${realm}' -pkgdir ./deployment/taskvault -gas-wanted 20000000 -gas-fee 1000000ugnot -max-deposit 100000000ugnot taskvault-deployer`, '',
];
await writeFile(new URL('deployment/build-unsigned.sh', project), lines.join('\n'), { mode: 0o755 });
const activation = [
  '#!/usr/bin/env bash', 'set -euo pipefail', 'umask 077', 'cd "$(dirname "$0")/.."',
  '# For an authorized Onyx package approver AFTER reviewing this source.',
  'taskvault_approver="${1:?Usage: build-activation-unsigned.sh APPROVER_KEY SUBMISSION_BLOCK_HEIGHT}"',
  'taskvault_height="${2:?A reviewed submission block height is required}"',
  '[[ "$taskvault_height" =~ ^[1-9][0-9]*$ ]]',
  'gnokey maketx enablepkg -broadcast=false -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \\',
  `  -pkgpath '${realm}' -pkgdir ./deployment/taskvault -pkg-height "$taskvault_height" \\`,
  '  -gas-wanted 20000000 -gas-fee 1000000ugnot "$taskvault_approver"', '',
];
await writeFile(new URL('deployment/build-activation-unsigned.sh', project), activation.join('\n'), { mode: 0o755 });
await writeFile(new URL('deployment/client.env', project), `export TASKVAULT_REALM='${realm}'\nexport TASKVAULT_RPC='https://rpc.onyx.testnets.gno.land:443'\n`);
const demo = callCommand({ realm, fn: 'CreateBounty', args: ['Ship the parser milestone', 'https://github.com/example/project', 'https://github.com/example/project/issues/1', 'go,parser', 'intermediate', '2000000'], send: '2000000' });
await writeFile(new URL('deployment/example-call.json', project), JSON.stringify(demo, null, 2) + '\n');
console.log(`Prepared ${realm}\nUnsigned deployment: bash deployment/build-unsigned.sh`);
