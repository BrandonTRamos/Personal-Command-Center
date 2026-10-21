#!/usr/bin/env bash
# Mint an API key for an MCP agent. The key is printed once; only its SHA-256 hash is stored.
#
# Usage: scripts/new-agent-key.sh <agent-name> [outputs-file]
#   outputs-file defaults to amplify_outputs.json (the sandbox). For production, fetch its outputs first:
#   npx ampx generate outputs --app-id <app-id> --branch main --format json --out-dir /tmp/prod-outputs
#   scripts/new-agent-key.sh Grokbot /tmp/prod-outputs/amplify_outputs.json
set -euo pipefail

agent=${1:?usage: scripts/new-agent-key.sh <agent-name> [outputs-file]}
outputs=${2:-amplify_outputs.json}

if [[ ! "$agent" =~ ^[A-Za-z0-9][A-Za-z0-9._\ -]{0,39}$ ]]; then
  echo "Agent name must be 1-40 characters: letters, numbers, spaces, . _ -" >&2
  exit 1
fi

read_output() {
  node -e 'const o = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); console.log(process.argv[2].split(".").reduce((v, k) => v?.[k], o) ?? "")' "$outputs" "$1"
}

table=$(read_output custom.agentKeysTable)
url=$(read_output custom.mcpUrl)
region=$(read_output auth.aws_region)
if [[ -z "$table" || -z "$url" ]]; then
  echo "No MCP outputs in $outputs. Has the backend been deployed with the MCP function?" >&2
  exit 1
fi

key="ccm_$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n')"
hash=$(printf %s "$key" | sha256sum | cut -d' ' -f1)

aws dynamodb put-item \
  --region "$region" \
  --table-name "$table" \
  --item "{\"keyHash\":{\"S\":\"$hash\"},\"agent\":{\"S\":\"$agent\"},\"createdAt\":{\"S\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}}" \
  --condition-expression 'attribute_not_exists(keyHash)'

echo
echo "Agent:    $agent"
echo "MCP URL:  ${url}"
echo "API key:  $key"
echo
echo "Send the key as:  Authorization: Bearer <key>"
echo "Store it now. It can't be shown again."
