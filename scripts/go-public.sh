#!/usr/bin/env bash
#
# Walks Brandon through making this repo public (ticket 02 of the iPhone app spec,
# .scratch/iphone-app/issues/02-make-the-repo-public.md; decision in docs/adr/0004-the-repo-is-public.md).
#
#   scripts/go-public.sh
#
# Each step says what it is about to change, changes it, and reads it back. Safe to run again:
# a setting that is already right is left alone. The script never makes the repo public itself:
# that one step can't be undone, so Brandon does it in the browser when the script asks.
#
# Needs: bash 4.4 or newer (macOS ships 3.2: brew install bash), gh signed in as the repo's
# owner (an admin), and the AWS CLI signed in to the account that holds the Amplify app.
# Changes nothing in AWS except the Amplify branches' PR previews.
#
# Written as a small terminal wizard: a banner, then numbered stages, each explaining what it
# does before it does it, with a pause or a yes/no question between them.

if [[ -z "${BASH_VERSINFO:-}" ]] || (( BASH_VERSINFO[0] < 4 || (BASH_VERSINFO[0] == 4 && BASH_VERSINFO[1] < 4) )); then
  echo "This script needs bash 4.4 or newer (this is ${BASH_VERSION:-not bash})." >&2
  echo "On macOS: brew install bash, then run it as: \"\$(brew --prefix)/bin/bash\" scripts/go-public.sh" >&2
  exit 1
fi

set -euo pipefail

# ──────────────────────────────────────────────────────────────────────────
# Wizard library
# ──────────────────────────────────────────────────────────────────────────

if [[ -t 1 ]] && command -v tput >/dev/null 2>&1 && [[ "$(tput colors 2>/dev/null || echo 0)" -ge 8 ]]; then
  BOLD=$(tput bold); DIM=$(tput dim); RESET=$(tput sgr0)
  BLUE=$(tput setaf 4); GREEN=$(tput setaf 2); YELLOW=$(tput setaf 3)
else
  BOLD=""; DIM=""; RESET=""; BLUE=""; GREEN=""; YELLOW=""
fi

TOTAL_STAGES=0
_STAGE_INDEX=0

_clear() {
  [[ -t 1 ]] || return 0
  if command -v tput >/dev/null 2>&1 && tput clear 2>/dev/null; then return 0; fi
  printf '\033[2J\033[3J\033[H'
}

banner() {
  _clear
  printf '\n%s%s  %s%s\n' "$BOLD" "$BLUE" "$1" "$RESET"
  printf '%s  %s stages%s\n\n' "$DIM" "$TOTAL_STAGES" "$RESET"
  printf '%s  Each step says what it will change, changes it and reads it back. Stop any\n' "$DIM"
  printf '  time with Ctrl-C and run it again later: what is already right is left alone.%s\n' "$RESET"
  pause "Ready to start?"
}

stage() {
  _open_pending
  _clear
  _STAGE_INDEX=$((_STAGE_INDEX + 1))
  printf '\n%s%s▸ Stage %s/%s · %s%s\n' "$BOLD" "$BLUE" "$_STAGE_INDEX" "$TOTAL_STAGES" "$1" "$RESET"
}

say()  { printf '  %s\n' "$1"; }
step() { printf '  %s•%s %s\n' "$BLUE" "$RESET" "$1"; }
note() { printf '  %s%s%s\n' "$DIM" "$1" "$RESET"; }
warn() { printf '  %s⚠ %s%s\n' "$YELLOW" "$1" "$RESET"; }
ok()   { printf '  %s✓%s %s\n' "$GREEN" "$RESET" "$1"; }

# open_url URL names a page for this step. Nothing opens yet: the page is
# listed, and the step's instructions print first. The next question (or a
# new stage) asks for Enter, then opens every listed page. The opener runs
# detached, since on Linux xdg-open waits until the browser exits when it had
# to start the browser.
_PENDING_URLS=()
open_url() {
  _PENDING_URLS+=("$1")
  printf '  %s↗ page:%s %s\n' "$GREEN" "$RESET" "$1"
}

# _open_pending asks for Enter, then opens the pages open_url listed.
_open_pending() {
  (( ${#_PENDING_URLS[@]} )) || return 0
  local url opener="" n=${#_PENDING_URLS[@]}
  printf '\n  %sRead the steps above, then press Enter to open %s in your browser.%s ' \
    "$DIM" "$( (( n == 1 )) && echo "the page" || echo "the $n pages")" "$RESET"
  read -r _ || true
  for opener in wslview explorer.exe xdg-open open; do
    command -v "$opener" >/dev/null 2>&1 && break
    opener=""
  done
  for url in "${_PENDING_URLS[@]}"; do
    if [[ -z "$opener" ]]; then
      warn "couldn't open a browser, so visit it manually: $url"
    elif command -v setsid >/dev/null 2>&1; then
      setsid "$opener" "$url" >/dev/null 2>&1 < /dev/null &
    else
      nohup "$opener" "$url" >/dev/null 2>&1 < /dev/null &
    fi
  done
  disown -a 2>/dev/null || true
  _PENDING_URLS=()
  printf '\n'
}

pause() {
  _open_pending
  printf '  %s%s%s ' "$DIM" "${1:-Press Enter to continue}" "$RESET"
  read -r _ || true
}

confirm() {
  _open_pending
  local reply=""
  printf '  %s? %s [y/N] ' "$YELLOW" "$1"
  read -r reply || true
  [[ "$reply" =~ ^[Yy] ]]
}

# ──────────────────────────────────────────────────────────────────────────
# STAGES
# ──────────────────────────────────────────────────────────────────────────

REPO=BrandonTRamos/Personal-Command-Center
APP_ID=d2bie18ezxg8tg
REGION=us-east-1
RULESET_NAME='main only through pull requests'
TICKET=.scratch/iphone-app/issues/01-audit-the-repo-for-going-public.md

CHANGED=()   # what this run changed
DEFERRED=()  # settings GitHub refused while the repo is private, tried again after the flip
RESULTS=()   # each setting's final value, for ticket 02's comments
ERR=$(mktemp)
trap 'rm -f "$ERR"' EXIT

stop() { printf '\n'; warn "$1"; note "Nothing after this point was done. Fix it, then run this again."; exit 1; }
done_or_stop() { confirm "$1" || stop "Stopped here."; }
# The last failed call's error (GitHub's or AWS's), on one line.
github_said() { tr '\n' ' ' < "$ERR" | sed 's/ *$//' | cut -c1-300; }

visibility() { gh api "repos/$REPO" --jq .visibility 2>"$ERR"; }
# A failed read stops the script: it is never taken to mean "private".
is_private() {
  local v
  v=$(visibility) || stop "Couldn't read the repo's visibility ($(github_said))."
  [[ "$v" != public ]]
}

# put_json METHOD PATH JSON sends JSON to the GitHub API; its error, if any, is left in $ERR.
put_json() { gh api -X "$1" "$2" --input - <<< "$3" >/dev/null 2>"$ERR"; }

# ── Each setting: a read that prints its current value, the value wanted, and a write.

token_now()  { gh api "repos/$REPO/actions/permissions/workflow" --jq '"\(.default_workflow_permissions) \(.can_approve_pull_request_reviews)"' 2>"$ERR"; }
TOKEN_WANT='read false'
token_set()  { put_json PUT "repos/$REPO/actions/permissions/workflow" '{"default_workflow_permissions":"read","can_approve_pull_request_reviews":false}'; }

approval_now() { gh api "repos/$REPO/actions/permissions/fork-pr-contributor-approval" --jq .approval_policy 2>"$ERR"; }
APPROVAL_WANT=all_external_contributors
approval_set() { put_json PUT "repos/$REPO/actions/permissions/fork-pr-contributor-approval" '{"approval_policy":"all_external_contributors"}'; }

RULESET_JSON=$(cat <<JSON
{"name":"$RULESET_NAME","target":"branch","enforcement":"active","bypass_actors":[],
 "conditions":{"ref_name":{"include":["refs/heads/main"],"exclude":[]}},
 "rules":[{"type":"deletion"},{"type":"non_fast_forward"},
  {"type":"pull_request","parameters":{"required_approving_review_count":0,"dismiss_stale_reviews_on_push":false,
   "require_code_owner_review":false,"require_last_push_approval":false,"required_review_thread_resolution":false}}]}
JSON
)
ruleset_id() { gh api "repos/$REPO/rulesets" --jq ".[] | select(.name == \"$RULESET_NAME\") | .id" 2>"$ERR"; }
ruleset_now() {
  local id; id=$(ruleset_id) || return 1
  [[ -n "$id" ]] || { echo none; return 0; }
  gh api "repos/$REPO/rulesets/$id" 2>"$ERR" --jq '[.enforcement, (.conditions.ref_name.include | join(",")),
    ([.rules[].type] | sort | join(",")), (.rules[] | select(.type == "pull_request") | .parameters.required_approving_review_count),
    ((.bypass_actors // []) | length)] | map(tostring) | join(" ")'
}
RULESET_WANT='active refs/heads/main deletion,non_fast_forward,pull_request 0 0'
ruleset_set() {
  local id; id=$(ruleset_id) || return 1
  if [[ -n "$id" ]]; then put_json PUT "repos/$REPO/rulesets/$id" "$RULESET_JSON"
  else put_json POST "repos/$REPO/rulesets" "$RULESET_JSON"; fi
}

scanning_now() { gh api "repos/$REPO" --jq '"\(.security_and_analysis.secret_scanning.status) \(.security_and_analysis.secret_scanning_push_protection.status)"' 2>"$ERR"; }
SCANNING_WANT='enabled enabled'
scanning_set() { put_json PATCH "repos/$REPO" '{"security_and_analysis":{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"}}}'; }

# ensure LABEL NAME [defer]: reads NAME's setting, and when it isn't right says so, changes it and reads it back.
# With "defer", a setting GitHub refuses while the repo is private is put off until after the flip.
ensure() {
  local label="$1" name="$2" mode="${3:-}" want_var="${2^^}_WANT" want now after said
  want=${!want_var}
  if ! now=$("${name}_now"); then
    said=$(github_said)  # before is_private, which makes a call of its own
    if [[ "$mode" == defer ]] && is_private; then
      warn "$label: GitHub won't show this while the repo is private ($said)."
      note "  Put off until straight after the repo is public."
      DEFERRED+=("$label|$name"); return 0
    fi
    stop "$label: couldn't read it ($said)."
  fi
  if [[ "$now" == "$want" ]]; then
    ok "$label: already right ($now). Nothing changed."
    RESULTS+=("$label: $now"); return 0
  fi
  say "$label is now: $now"
  say "Changing it to: $want"
  if ! "${name}_set"; then
    said=$(github_said)
    if [[ "$mode" == defer ]] && is_private; then
      warn "$label: GitHub refused this while the repo is private ($said)."
      note "  Put off until straight after the repo is public."
      DEFERRED+=("$label|$name"); return 0
    fi
    stop "$label: GitHub refused the change ($said)."
  fi
  after=$("${name}_now") || stop "$label: changed, but couldn't read it back ($(github_said))."
  [[ "$after" == "$want" ]] || stop "$label: read back as \"$after\", not \"$want\"."
  ok "$label: read back as $after."
  CHANGED+=("$label → $after"); RESULTS+=("$label: $after")
}

# recheck LABEL NAME: reads NAME's setting again and stops unless it is still what it was set to.
recheck() {
  local label="$1" name="$2" want_var="${2^^}_WANT" now
  now=$("${name}_now") || stop "$label: couldn't read it ($(github_said))."
  [[ "$now" == "${!want_var}" ]] || stop "$label: reads \"$now\", not \"${!want_var}\": it changed since it was set."
  ok "$label: $now"
}

is_deferred() { # is_deferred NAME
  local entry
  for entry in "${DEFERRED[@]}"; do [[ "${entry##*|}" == "$1" ]] && return 0; done
  return 1
}

# Amplify: every branch's PR previews, one "branch True|False" a line; its error, if any, in $ERR.
amplify_previews() {
  aws amplify list-branches --app-id "$APP_ID" --region "$REGION" \
    --query 'branches[].[branchName,enablePullRequestPreview]' --output text 2>"$ERR"
}

run_wizard() {

TOTAL_STAGES=10
banner "Command Center: make the repo public"

# ── 1 ─────────────────────────────────────────────────────────────────────
stage "Check this computer"
for tool in gh aws; do command -v "$tool" >/dev/null 2>&1 || stop "$tool is not installed."; done
gh auth status >/dev/null 2>&1 || stop "Sign in to GitHub first: gh auth login"
local admin
admin=$(gh api "repos/$REPO" --jq .permissions.admin 2>"$ERR") || stop "Couldn't read $REPO ($(github_said))."
[[ "$admin" == true ]] || stop "This GitHub account is not an admin of $REPO."
aws sts get-caller-identity >/dev/null 2>&1 || stop "Sign in to AWS first (aws sso login, or your usual profile)."
aws amplify get-app --app-id "$APP_ID" --region "$REGION" >/dev/null 2>&1 || stop "Can't see the Amplify app $APP_ID in $REGION with these AWS credentials."
local vis
vis=$(visibility) || stop "Couldn't read the repo's visibility ($(github_said))."
say "GitHub and AWS access are fine. The repo is $vis now."
pause "Press Enter to go on."

# ── 2 ─────────────────────────────────────────────────────────────────────
stage "Read the audit first"
say "Ticket 01's findings say what becomes public, and what it recommends removing:"
note "  $TICKET (under ## Comments)"
say "Anything it recommends removing is dealt with, or accepted, before going on."
note "Write your choice for each in ticket 02's comments."
done_or_stop "Have you read the findings and decided on each recommendation?"

# ── 3 ─────────────────────────────────────────────────────────────────────
stage "GitHub: a workflow's default access is read-only"
say "A workflow's GITHUB_TOKEN gets read access to the repo by default, and can't approve pull requests."
ensure "Default workflow token" token
pause "Press Enter to go on."

# ── 4 ─────────────────────────────────────────────────────────────────────
stage "GitHub: outsiders' pull requests run no workflow unapproved, and get no secrets"
say "Workflows from any outside contributor's pull request wait for your approval."
ensure "Approval for outsiders' pull request workflows" approval defer
say "In a public repo, GitHub never hands secrets to workflows from a fork's pull request,"
say "except through pull_request_target or workflow_run triggers. Checking main's workflows for them:"
local workflows path encoded decoded risky=""
# Only a 404 means main has no workflows folder; any other failure stops here.
if ! workflows=$(gh api "repos/$REPO/contents/.github/workflows?ref=main" --jq '.[].path' 2>"$ERR"); then
  grep -q 'HTTP 404' "$ERR" || stop "Couldn't read main's workflows ($(github_said))."
  workflows=""
fi
while read -r path; do
  [[ -n "$path" ]] || continue
  encoded=$(gh api "repos/$REPO/contents/$path?ref=main" --jq .content 2>"$ERR") ||
    stop "Couldn't read $path ($(github_said))."
  decoded=$(printf '%s' "$encoded" | base64 -d 2>"$ERR") || stop "Couldn't decode $path ($(github_said))."
  if [[ "$decoded" =~ pull_request_target|workflow_run ]]; then risky+=" $path"; fi
done <<< "$workflows"
[[ -z "$risky" ]] || stop "These workflows use pull_request_target or workflow_run, which can hand secrets to a fork:$risky"
ok "No workflow on main uses pull_request_target or workflow_run."
RESULTS+=("Workflows using pull_request_target or workflow_run: none")
pause "Press Enter to go on."

# ── 5 ─────────────────────────────────────────────────────────────────────
stage "GitHub: main changes only through a pull request"
say "A ruleset, \"$RULESET_NAME\", on main: every change comes through a pull request"
say "(no approval needed, so you can merge your own), no force pushes, no deleting main,"
say "and nobody bypasses it."
note "Pull requests merged with gh pr merge, [skip-cd] ones included, work as before."
ensure "Ruleset on main" ruleset defer
pause "Press Enter to go on."

# ── 6 ─────────────────────────────────────────────────────────────────────
stage "GitHub: Issues, the wiki and discussions"
say "Anyone can write in these once the repo is public. They are turned off unless you keep one."
local state issues wiki discussions
state=$(gh api "repos/$REPO" --jq '"\(.has_issues) \(.has_wiki) \(.has_discussions)"' 2>"$ERR") ||
  stop "Couldn't read whether Issues, the wiki and discussions are on ($(github_said))."
read -r issues wiki discussions <<< "$state"
set_feature() { # set_feature KEY LABEL CURRENT
  local key="$1" label="$2" current="$3" after
  if [[ "$current" == false ]]; then
    ok "$label: already off. Nothing changed."; RESULTS+=("$label: off"); return 0
  fi
  if confirm "$label is on. Keep it on?"; then
    note "  Kept on, by your choice."; RESULTS+=("$label: on (kept by choice)"); return 0
  fi
  say "Turning $label off."
  put_json PATCH "repos/$REPO" "{\"$key\":false}" || stop "$label: GitHub refused ($(github_said))."
  after=$(gh api "repos/$REPO" --jq ".$key" 2>"$ERR") || stop "$label: changed, but couldn't read it back ($(github_said))."
  [[ "$after" == false ]] || stop "$label: read back as $after."
  ok "$label: read back as off."
  CHANGED+=("$label → off"); RESULTS+=("$label: off")
}
set_feature has_issues Issues "$issues"
set_feature has_wiki Wiki "$wiki"
set_feature has_discussions Discussions "$discussions"
pause "Press Enter to go on."

# ── 7 ─────────────────────────────────────────────────────────────────────
stage "Amplify: no builds for pull requests"
say "Amplify's pull request previews would build an outsider's pull request with the app's"
say "settings. Each branch's previews are turned off; production deploys from main are untouched."
local auto
auto=$(aws amplify get-app --app-id "$APP_ID" --region "$REGION" \
  --query 'app.[enableAutoBranchCreation,autoBranchCreationConfig.enablePullRequestPreview]' --output text 2>"$ERR") ||
  stop "Amplify: couldn't read the app's settings ($(github_said))."
if [[ "$auto" == True*True* ]]; then
  stop "Automatic branch creation is on with pull request previews. In the Amplify console, open
  the app → Hosting → Branch auto-detection (or App settings → General), turn previews off for
  new branches, then run this again."
fi
local branch preview after previews any=""
previews=$(amplify_previews) || stop "Amplify: couldn't read the app's branches ($(github_said))."
while read -r branch preview; do
  [[ -n "$branch" ]] || continue
  any=1
  if [[ "$preview" == False || "$preview" == None ]]; then
    ok "Amplify branch $branch: previews already off. Nothing changed."
  else
    say "Amplify branch $branch: previews are on. Turning them off."
    aws amplify update-branch --app-id "$APP_ID" --branch-name "$branch" --region "$REGION" \
      --no-enable-pull-request-preview >/dev/null 2>"$ERR" || stop "Amplify refused the change for $branch ($(github_said))."
    after=$(aws amplify get-branch --app-id "$APP_ID" --branch-name "$branch" --region "$REGION" \
      --query branch.enablePullRequestPreview --output text 2>"$ERR") ||
      stop "Amplify branch $branch: changed, but couldn't read it back ($(github_said))."
    [[ "$after" == False ]] || stop "Amplify branch $branch: previews read back as $after."
    ok "Amplify branch $branch: previews read back as off."
    CHANGED+=("Amplify $branch previews → off")
  fi
  RESULTS+=("Amplify pull request previews on $branch: off")
done <<< "$previews"
[[ -n "$any" ]] || stop "Amplify lists no branches for $APP_ID; expected main."
pause "Press Enter to go on."

# ── 8 ─────────────────────────────────────────────────────────────────────
stage "Read everything back before the flip"
recheck "Default workflow token" token
local entry
for entry in "Approval for outsiders' pull request workflows|approval" "Ruleset on main|ruleset"; do
  is_deferred "${entry##*|}" || recheck "${entry%%|*}" "${entry##*|}"
done
previews=$(amplify_previews) || stop "Amplify: couldn't read the app's branches ($(github_said))."
[[ -n "$previews" ]] || stop "Amplify lists no branches for $APP_ID; expected main."
[[ -z "$(awk '$2 == "True"' <<< "$previews")" ]] || stop "An Amplify branch has pull request previews on again."
ok "Amplify pull request previews: off on every branch"
if (( ${#DEFERRED[@]} )); then
  say "Put off until straight after the flip:"
  for entry in "${DEFERRED[@]}"; do note "  - ${entry%%|*}"; done
  note "Nothing can reach them in between: there are no workflows yet, and Amplify builds no pull request."
fi
pause "Press Enter to go on."

# ── 9 ─────────────────────────────────────────────────────────────────────
stage "Make the repo public (your step)"
if is_private; then
  warn "This can't be undone: anything public may be copied, even if it's made private again."
  done_or_stop "Make $REPO public now?"
  open_url "https://github.com/$REPO/settings"
  step "At the bottom, in the Danger Zone: Change repository visibility → Change to public."
  step "Read GitHub's warnings and confirm."
  while is_private; do
    pause "Press Enter once GitHub says the repo is public."
    if is_private; then warn "GitHub still says the repo isn't public."; fi
  done
  CHANGED+=("Visibility → public, $(date +%F)")
fi
ok "The repo is public."
RESULTS+=("Visibility: public")
pause "Press Enter to go on."

# ── 10 ────────────────────────────────────────────────────────────────────
stage "Straight after: secret scanning, push protection, and what was put off"
say "Secret scanning reads the whole history; push protection refuses a push that holds a secret."
ensure "Secret scanning and push protection" scanning
for entry in "${DEFERRED[@]}"; do ensure "${entry%%|*}" "${entry##*|}"; done
local alerts
alerts=$(gh api --paginate "repos/$REPO/secret-scanning/alerts?state=open" --jq length 2>"$ERR" | awk '{s += $1} END {print s + 0}') ||
  stop "Couldn't list secret scanning alerts ($(github_said))."
if [[ "$alerts" == 0 ]]; then
  ok "Secret scanning has raised nothing so far."
  note "Its first scan of the history can take a while. Run this again later to check."
else
  warn "Secret scanning raised $alerts alert(s): https://github.com/$REPO/security/secret-scanning"
  note "Rotate each secret first, then decide about the history (ADR 0004)."
fi
RESULTS+=("Open secret scanning alerts: $alerts")

_clear
printf '\n%s%s  ✓ Done%s\n\n' "$BOLD" "$GREEN" "$RESET"
if (( ${#CHANGED[@]} )); then
  say "Changed this run:"; for entry in "${CHANGED[@]}"; do note "  - $entry"; done
else
  say "Nothing needed changing: every setting was already right."
fi
printf '\n'
say "For ticket 02's comments ($(date +%F)):"
for entry in "${RESULTS[@]}"; do note "  - $entry"; done
printf '\n'
step "Say in AGENTS.md that the repo is public."
step "Check that the next ordinary merge to main deploys as usual."
printf '\n'
}

run_wizard "$@"; exit
