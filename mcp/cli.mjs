#!/usr/bin/env node
import { TaskVaultClient, callCommand } from './lib.mjs';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export async function main(argv = process.argv.slice(2)) {
  const [command, ...args] = argv;
  const client = new TaskVaultClient();
  switch (command) {
    case 'status': return client.status();
    case 'stats': return client.stats();
    case 'search': return client.search({ status: args[0] || 'open', tag: args[1] || '', after: args[2] || '0' });
    case 'bounty': return client.bounty(args[0]);
    case 'render': return client.render(args[0] || '');
    case 'command': {
      if (!args[0]) throw new Error('Usage: taskvault-cli command \'{"fn":"AddFunding","args":["1"],"send":"1000000"}\'');
      return callCommand({ ...JSON.parse(args[0]), realm: client.realm, rpc: client.rpc });
    }
    case 'help': case '--help': case undefined:
      return 'TaskVault CLI\n  status\n  stats\n  search [status] [tag] [after-id]\n  bounty <id>\n  render [path]\n  command <JSON: fn,args,send,key>\n\nTASKVAULT_RPC and TASKVAULT_REALM configure the deployment. Amounts use integer ugnot strings. Commands generate unsigned transactions.';
    default: throw new Error(`Unknown command: ${command}`);
  }
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) {
  main().then(result => process.stdout.write((typeof result === 'string' ? result : JSON.stringify(result, null, 2)) + '\n')).catch(error => { console.error(error.message); process.exitCode = 1; });
}
