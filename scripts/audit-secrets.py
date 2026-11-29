#!/usr/bin/env python3
"""Check tracked files and every Git blob without echoing secret material.
Known wallet/passphrase bytes are read only from protected directories outside
this repository. Gitleaks supplies a separate broader credential-pattern scan.
"""
from pathlib import Path
import json, os, re, stat, subprocess, sys

ROOT = Path(__file__).resolve().parent.parent
os.chdir(ROOT)
protected = [Path.home()/'.gnokey_taskvault', Path.home()/'.config/taskvault']
known = []
permissions_ok = True
private_files = 0
for directory in protected:
    for path in directory.rglob('*'):
        if not path.is_file():
            continue
        private_files += 1
        if stat.S_IMODE(path.stat().st_mode) != 0o600:
            permissions_ok = False
        value = path.read_bytes().strip()
        if len(value) >= 8:
            known.append(value)
            if path.suffix == '.mnemonic':
                known.append(b' '.join(value.split()))
marker = re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED |TENDERMINT )?PRIVATE KEY-----')
findings = []

def scan(value, location):
    if any(secret in value for secret in known) or marker.search(value):
        findings.append(location)

files = subprocess.check_output(['git','ls-files','-z']).split(b'\0')
tracked_count = 0
for raw in files:
    if not raw:
        continue
    path = Path(os.fsdecode(raw))
    if path.is_file():
        scan(path.read_bytes(), str(path))
        tracked_count += 1
objects = subprocess.check_output(['git','cat-file','--batch-all-objects','--batch-check=%(objectname) %(objecttype)']).decode().splitlines()
blob_count = 0
for line in objects:
    object_id, kind = line.split()
    if kind == 'blob':
        scan(subprocess.check_output(['git','cat-file','blob',object_id]), 'git-blob:'+object_id)
        blob_count += 1
commits = subprocess.check_output(['git','rev-list','--all']).decode().splitlines()
for commit in commits:
    scan(subprocess.check_output(['git','cat-file','commit',commit]), 'git-commit:'+commit)
result = {'checked_at':__import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat(),
    'tracked_files_scanned':tracked_count,'git_blobs_scanned_including_unreachable':blob_count,'commits_scanned':len(commits),
    'protected_files_checked':private_files,'protected_file_modes_all_600':permissions_ok,
    'known_secret_and_private_key_marker_findings':len(findings),
    'scope':'Known protected wallet-file bytes and passphrase/mnemonic contents plus private-key markers; paired with independent Gitleaks scans.',
    'pass':not findings and permissions_ok}
if '--check' not in sys.argv:
    Path('evidence/secret-audit.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2))
if findings or not permissions_ok:
    raise SystemExit('Secret/permission audit failed; no sensitive content is printed.')
