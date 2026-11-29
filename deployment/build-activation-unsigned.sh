#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
# For an authorized Onyx package approver AFTER reviewing this source.
taskvault_approver="${1:?Usage: build-activation-unsigned.sh APPROVER_KEY SUBMISSION_BLOCK_HEIGHT}"
taskvault_height="${2:?A reviewed submission block height is required}"
[[ "$taskvault_height" =~ ^[1-9][0-9]*$ ]]
gnokey maketx enablepkg -broadcast=false -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \
  -pkgpath 'gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault' -pkgdir ./deployment/taskvault -pkg-height "$taskvault_height" \
  -gas-wanted 20000000 -gas-fee 1000000ugnot "$taskvault_approver"
