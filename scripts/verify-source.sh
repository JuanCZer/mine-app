#!/usr/bin/env bash
# Only run on a clean checkout, before creating generated files.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/canary"
# Deliberately synthetic. Validate that the built-in detector actually runs.
python3 -c "import secrets,string; print('fixture = ghp_' + ''.join(secrets.choice(string.ascii_letters + string.digits) for _ in range(36)))" > "$work/canary/file.txt"
scan() {
  gitleaks dir --redact=100 --no-banner --ignore-gitleaks-allow --gitleaks-ignore-path "$work" \
    --exit-code 42 --report-format json --report-path "$work/report.json" "$1" >/dev/null 2>&1
}
code=0
scan "$work/canary" || code=$?
if [[ "$code" != 42 ]]; then
  echo 'Gitleaks no detectó la muestra sintética. Se bloquea la entrega.' >&2
  exit 1
fi
rm "$work/report.json"
if ! scan . || ! python3 -c 'import json,sys; sys.exit(json.load(open(sys.argv[1])) != [])' "$work/report.json" 2>/dev/null; then
  echo 'Gitleaks encontró alertas o no pudo completar el análisis. Informe reservado.' >&2
  exit 1
fi
echo 'Gitleaks · muestra detectada y árbol de entrega sin alertas.'
