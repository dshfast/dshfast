#!/usr/bin/env bash
# Provide a read-only SSH identity only while fetching the private GitHub base.
set -euo pipefail
if [[ -z "${DSHFAST_BASE_DEPLOY_KEY:-}" ]]; then exec "$@"; fi

# Submodule names may differ from their paths. Only match the initialized product's base.
registered=$(git config --file .gitmodules --get-regexp '^submodule\..*\.path$')
url_key=
while IFS= read -r entry; do
  if [[ "${entry##* }" == "__BASE_PATH__" ]]; then
    key=${entry% *}
    url_key="${key%.path}.url"
    break
  fi
done <<< "$registered"
[[ -n "$url_key" ]] || { echo 'The base path is missing from .gitmodules' >&2; exit 1; }
url=$(git config --file .gitmodules --get "$url_key")
if [[ ! "$url" =~ ^https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)$ ]]; then
  echo 'Private base checkout requires its canonical GitHub HTTPS URL in .gitmodules' >&2
  exit 1
fi
repository=${BASH_REMATCH[1]}

umask 077
auth_dir=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/dshfast-base-ssh.XXXXXXXX")
trap 'rm -rf -- "$auth_dir"' EXIT
printf '%s\n' "$DSHFAST_BASE_DEPLOY_KEY" > "$auth_dir/key"
unset DSHFAST_BASE_DEPLOY_KEY
# Published Ed25519 key: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints
printf '%s\n' 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' > "$auth_dir/known_hosts"
cat > "$auth_dir/config" <<CONFIG
Host dshfast-private-base
  HostName github.com
  HostKeyAlias github.com
  User git
  UserKnownHostsFile "$auth_dir/known_hosts"
  StrictHostKeyChecking yes
  IdentitiesOnly yes
  IdentityFile "$auth_dir/key"
  BatchMode yes
CONFIG

# Command-scoped config leaves the product's origin and checkout credentials intact.
index=${GIT_CONFIG_COUNT:-0}
export "GIT_CONFIG_KEY_${index}=url.ssh://git@dshfast-private-base/$repository.insteadOf"
export "GIT_CONFIG_VALUE_${index}=$url"
export GIT_CONFIG_COUNT=$((index + 1))
export DSHFAST_SSH_CONFIG="$auth_dir/config"
export GIT_SSH_COMMAND='ssh -F "$DSHFAST_SSH_CONFIG"'
"$@"
