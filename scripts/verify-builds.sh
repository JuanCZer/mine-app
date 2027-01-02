#!/usr/bin/env bash
# Disposable CI only. Never replace pre-existing local tags.
set -euo pipefail
docker info >/dev/null
for tag in a b; do
  if docker image inspect "mineapp-check:$tag" >/dev/null 2>&1; then
    echo 'El agente contiene etiquetas de una ejecución previa. Se requiere un agente limpio.' >&2
    exit 1
  fi
done
cleanup() {
  docker image rm mineapp-check:a mineapp-check:b >/dev/null 2>&1 || true
}
trap cleanup EXIT
for tag in a b; do
  docker build --pull --no-cache --build-arg MAPBOX_PUBLIC_TOKEN=pk.synthetic.test --tag "mineapp-check:$tag" .
done
python3 scripts/verify-images.py mineapp-check:a --compare mineapp-check:b --output "${GITHUB_OUTPUT:?}"
python3 server/tests/compose_recovery.py
