#!/usr/bin/env bash
# Run once per clone, and again when the hook below changes. Git shares its hooks directory across linked worktrees.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
command -v graphify >/dev/null || { echo "Install graphifyy first" >&2; exit 1; }
command -v rg >/dev/null || echo "ripgrep (rg) is missing. Install it: searches here use it, and graphify callers skips its text cross-check without it." >&2
if git config --get core.hooksPath >/dev/null; then
  echo "Custom core.hooksPath configured. Integrate Graphify manually." >&2
  exit 1
fi
common=$(git rev-parse --git-common-dir)
hooks=$common/hooks
events=(post-checkout post-commit post-merge post-rewrite)
mkdir -p "$hooks"
template=$(mktemp)
trap 'rm -f "$template"' EXIT
cat > "$template" <<'HOOK'
#!/bin/sh
# Graphify worktree refresh
# Git runs these hooks at the root of the affected working tree.
export PATH="$PATH:$HOME/.local/bin"
# A refresh after a change keeps a core busy for about 10 seconds, so do it once for each change, not for each step.
hook=${0##*/}
state=$(git rev-parse --git-dir)
case $hook in
  post-checkout)
    # Restoring files (0) is part of an edit. The same commit as before, as for a new branch, changes nothing.
    [ "$3" = 0 ] && exit 0
    [ "$1" = "$2" ] && [ -e graphify-out/graph.json ] && exit 0
    ;;
  post-rewrite)
    # Amending already ran post-commit.
    [ "$1" = amend ] && exit 0
    ;;
esac
# In the middle of a rebase. Its end runs post-rewrite.
if [ "$hook" != post-rewrite ] && { [ -d "$state/rebase-merge" ] || [ -d "$state/rebase-apply" ]; }; then
  exit 0
fi
if ! nice graphify update . </dev/null >/dev/null; then
  echo "Graphify refresh failed. Run graphify update . before querying." >&2
fi
exit 0
HOOK

# The hook as this script wrote it before, unedited: safe to replace.
earlier=8a6d7ebbb4681ddfa4ee6a78a170e72a02c7208e510916bf9f7fad8324a1c1bd
ours() { cmp -s "$template" "$1" || [[ $(sha256sum "$1" | cut -c 1-64) == "$earlier" ]]; }

for event in "${events[@]}"; do
  target=$hooks/$event
  if [[ -L $target ]] || { [[ -e $target ]] && ! ours "$target"; }; then
    echo "Existing hook left untouched: $target" >&2
    exit 1
  fi
done

graphify update .
for event in "${events[@]}"; do
  target=$hooks/$event
  cmp -s "$template" "$target" || cp "$template" "$target"
  chmod +x "$target"
done
