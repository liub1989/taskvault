#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { TaskVaultClient } from '../mcp/lib.mjs';

const address = (await readFile(new URL('../evidence/deployer-address.txt', import.meta.url), 'utf8')).trim();
if (!/^g1[023456789acdefghjklmnpqrstuvwxyz]{38}$/.test(address)) throw new Error('Invalid public deployer address');
const client = new TaskVaultClient();
const status = await client.status();
const namespace = await client.query('vm/qeval', `gno.land/r/sys/names.IsAuthorizedAddressForNamespace(${JSON.stringify(address)},${JSON.stringify(address)})`);
const namedNamespace = await client.query('vm/qeval', `gno.land/r/sys/names.IsAuthorizedAddressForNamespace(${JSON.stringify(address)},"taskvault")`);
const cla = await client.query('vm/qrender', 'gno.land/r/sys/cla:');
const accountText = await client.query(`auth/accounts/${address}`, '');
const account = accountText ? JSON.parse(accountText) : null;
const params = {};
for (const key of ['code_submission_policy', 'pkg_approvers', 'storage_price', 'default_deposit', 'inert_submission_charge']) {
  const text = await client.query(`params/vm:p:${key}`, '');
  params[key] = text ? JSON.parse(text) : null;
}
const plannedRealm = `gno.land/r/${address}/taskvault`;
const metadata = JSON.parse(await client.query('vm/qpkgmeta_json', plannedRealm));
const result = {
  checked_at: new Date().toISOString(), rpc: client.rpc,
  chain_id: status.node_info.network, height: status.sync_info.latest_block_height,
  release: status.build_version, synced: !status.sync_info.catching_up,
  public_deployer: address, account_exists: Boolean(account), account,
  funded: Boolean(account?.BaseAccount?.coins?.match(/[1-9][0-9]*ugnot/)),
  personal_namespace_authorized: namespace.trim() === '(true bool)',
  named_namespace_authorized: namedNamespace.trim() === '(true bool)',
  planned_realm: plannedRealm, package_metadata: metadata, chain_parameters: params,
  requires_package_approver: params.code_submission_policy === 'inert', cla_render: cla,
};
await mkdir(new URL('../evidence', import.meta.url), { recursive: true });
await writeFile(new URL('../evidence/deployment-preflight.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
if (result.chain_id !== 'onyx-1' || !result.personal_namespace_authorized) process.exitCode = 1;
