#!/usr/bin/env bash
# Mint an API key for an MCP agent. The key is printed once; only its SHA-256 hash is stored.
#
# Usage: scripts/new-agent-key.sh <agent-name> [outputs-file] [comma-separated-tools]
#   Keys expire after 90 days. Tools default to all of them except the Net worth ones, record_balance (records,
#   shows no amounts) and get_net_worth (shows the figures), which a key gets only when named; narrow them, e.g.
#   get_today,add_summary, or add one, e.g. get_today,record_balance.
#   outputs-file defaults to amplify_outputs.json (the sandbox). For production, fetch its outputs first:
#   npx ampx generate outputs --app-id <app-id> --branch main --format json --out-dir /tmp/prod-outputs
#   scripts/new-agent-key.sh Grokbot /tmp/prod-outputs/amplify_outputs.json
set +x # Never expose the generated credential through shell tracing.
set -euo pipefail

agent=${1:?usage: scripts/new-agent-key.sh <agent-name> [outputs-file] [comma-separated-tools]}
outputs=${2:-amplify_outputs.json}
scopes=${3-add_summary,add_task,add_note,get_research_requests,post_research,get_orders,add_order,update_order,get_house,add_house,update_house,house_action,postpone_house,get_home_profile,save_home_fact,save_vendor,record_house_service,book_house,get_today,publish_briefing}

if [[ ! "$agent" =~ ^[A-Za-z0-9][A-Za-z0-9._\ -]{0,39}$ ]]; then
  echo "Agent name must be 1-40 characters: letters, numbers, spaces, . _ -" >&2
  exit 1
fi
# "Fidelity file" (any case or spacing) marks Balances read from Fidelity's positions file, so no agent can have it.
if [[ "$(printf '%s' "$agent" | tr -s ' ' | sed 's/^ //; s/ $//' | tr '[:upper:]' '[:lower:]')" == "fidelity file" ]]; then
  echo "\"Fidelity file\" is kept for Balances from Fidelity's positions file. Pick another name." >&2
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
item=$(node - "$hash" "$agent" "$scopes" <<'NODE'
const [hash, agent, rawScopes] = process.argv.slice(2)
const allowed = ['add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_orders', 'add_order', 'update_order', 'get_house', 'add_house', 'update_house', 'house_action', 'postpone_house', 'get_home_profile', 'save_home_fact', 'save_vendor', 'record_house_service', 'book_house', 'get_today', 'publish_briefing', 'record_balance', 'get_net_worth']
const scopes = rawScopes.split(',')
if (!scopes.length || scopes.some(scope => !allowed.includes(scope)) || new Set(scopes).size !== scopes.length) {
  console.error('Choose valid tool permissions without duplicates: ' + allowed.join(', '))
  process.exit(1)
}
const now = Date.now()
console.log(JSON.stringify({
  keyHash: { S: hash }, agent: { S: agent }, createdAt: { S: new Date(now).toISOString() },
  scopes: { SS: scopes }, expiresAt: { S: new Date(now + 90 * 24 * 60 * 60_000).toISOString() },
}))
NODE
)

aws dynamodb put-item \
  --region "$region" \
  --table-name "$table" \
  --item "$item" \
  --condition-expression 'attribute_not_exists(keyHash)'

echo
echo "Agent:    $agent"
echo "MCP URL:  ${url}"
echo "Tools:    $scopes"
echo "Expires:  90 days from now"
echo "API key:  $key"
echo
echo "Send the key as:  Authorization: Bearer <key>"
echo "Store it now. It can't be shown again."
