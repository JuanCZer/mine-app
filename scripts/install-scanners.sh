#!/usr/bin/env bash
# Linux x64, disposable GitHub-hosted runner. No install on the deployment host.
set -euo pipefail
[[ $(uname -sm) == 'Linux x86_64' ]] || exit 1
dir=$(mktemp -d "${RUNNER_TEMP:?}/scanners.XXXXXXXX")
install_archive() {
  local file="$1" url="$2" sum="$3"
  curl --fail --silent --show-error --location --proto '=https' --retry 2 --max-time 180 "$url" -o "$dir/$file.tgz"
  printf '%s  %s\n' "$sum" "$dir/$file.tgz" | sha256sum --check --status
  tar -xzf "$dir/$file.tgz" -C "$dir" "$file"
  test -x "$dir/$file"
}
install_archive gitleaks https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz \
  551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
install_archive trivy https://github.com/aquasecurity/trivy/releases/download/v0.77.0/trivy_0.77.0_Linux-64bit.tar.gz \
  c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6
printf '%s\n' "$dir" >> "${GITHUB_PATH:?}"
