#!/usr/bin/env bash
set -euo pipefail

# Install the latest stable Go for the actual host CPU, checking its checksum.
# This workspace runs on ARM64; linux-amd64 binaries cannot execute here.
python3 - <<'PY'
import hashlib, json, pathlib, platform, tarfile, urllib.request
arch = {'aarch64':'arm64','arm64':'arm64','x86_64':'amd64'}.get(platform.machine())
if arch is None: raise SystemExit('Unsupported host CPU')
release = next(v for v in json.load(urllib.request.urlopen('https://go.dev/dl/?mode=json')) if v['stable'])
archive = next(f for f in release['files'] if f['os']=='linux' and f['arch']==arch and f['kind']=='archive')
target = pathlib.Path.home()/'.local'; target.mkdir(exist_ok=True)
if not (target/'go/bin/go').exists():
    path = pathlib.Path('/tmp')/archive['filename']
    urllib.request.urlretrieve('https://go.dev/dl/'+archive['filename'],path)
    if hashlib.sha256(path.read_bytes()).hexdigest()!=archive['sha256']: raise SystemExit('Go checksum mismatch')
    with tarfile.open(path) as tar: tar.extractall(target,filter='data')
    print('Installed',release['version'],arch,'(SHA256 verified)')
line='export PATH="$HOME/.local/go/bin:$HOME/go/bin:$HOME/.local/bin:$PATH"'
for name in ['.profile','.bashrc']:
    file=pathlib.Path.home()/name; body=file.read_text() if file.exists() else ''
    if line not in body: file.write_text(body+'\n'+line+'\n')
PY

export PATH="$HOME/.local/go/bin:$HOME/go/bin:$HOME/.local/bin:$PATH"
taskvault_source="$HOME/.local/share/taskvault/gno"
if [[ ! -d "$taskvault_source/.git" ]]; then
  mkdir -p "$(dirname "$taskvault_source")"
  git clone --depth 1 --branch v1.8.0-rc.1 https://github.com/gnolang/gno.git "$taskvault_source"
fi
[[ "$(git -C "$taskvault_source" rev-parse HEAD)" == fc79041f4cd1a7b3ed4b316dc5ac14162eb78730 ]]
cd "$taskvault_source"
go install -ldflags "-X github.com/gnolang/gno/tm2/pkg/version.Version=v1.8.0-rc.1 -X github.com/gnolang/gno/gnovm/pkg/gnoenv._GNOROOT=$taskvault_source" ./gnovm/cmd/gno ./gno.land/cmd/gnokey
gno version
gnokey version
