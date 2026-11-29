#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
# gnokey may create new database log files; keep the complete wallet private.
trap 'find "$HOME/.gnokey_taskvault" -type f -exec chmod 600 {} +' EXIT
gnokey maketx addpkg -broadcast=false -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -home "$HOME/.gnokey_taskvault" \
  -pkgpath 'gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault' -pkgdir ./deployment/taskvault -gas-wanted 20000000 -gas-fee 1000000ugnot -max-deposit 100000000ugnot taskvault-deployer
