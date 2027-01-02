#!/usr/bin/env bash
# Reuse Compose settings on a random loopback port. Do not replace the active service.
set -euo pipefail
expected=${1:?}
shift
dir=$(cd "$(dirname "$0")" && pwd)
id=$(docker compose "$@" run --detach --rm --pull never --no-deps --publish 127.0.0.1::8080 web)
[[ "$id" =~ ^[a-f0-9]{64}$ ]] || exit 1
trap 'docker rm --force "$id" >/dev/null' EXIT
address=$(docker port "$id" 8080/tcp)
python3 "$dir/verify-provisional.py" "$address"
python3 "$dir/verify-images.py" "$expected" --running "$id"
