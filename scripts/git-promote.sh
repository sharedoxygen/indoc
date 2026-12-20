#!/usr/bin/env bash
# Point development, publish, main, and in-progress at the work tip (same SHA).
# Fast-forward clean linked worktrees. Unchecked-out branches may be realigned
# across divergent history; remote updates use force-with-lease when needed.
# in-progress is pushed because it is this repo's GitHub default branch.
# Unsets GITHUB_TOKEN so gh/osxkeychain credentials win over invalid env tokens.
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

unset GITHUB_TOKEN

WORK_BRANCH="${GIT_WORK_BRANCH:-in-progress}"

if ! git show-ref --verify --quiet "refs/heads/${WORK_BRANCH}"; then
  echo "Missing work branch: ${WORK_BRANCH}" >&2
  exit 1
fi

TIP="$(git rev-parse "${WORK_BRANCH}")"
TIP_SHORT="$(git rev-parse --short "${TIP}")"

echo "Align promotion branches to ${WORK_BRANCH} @ ${TIP_SHORT}"

current="$(git branch --show-current)"
if [[ "${current}" != "${WORK_BRANCH}" ]]; then
  git checkout "${WORK_BRANCH}"
fi

# Preflight every checkout before moving any branch. Updating a checked-out
# ref directly leaves the old index and files looking like staged reversions.
branches=(development publish main)
worktrees=()
for b in "${branches[@]}"; do
  ref="refs/heads/${b}"
  if ! git show-ref --verify --quiet "$ref"; then
    echo "Missing required branch: ${b}" >&2
    exit 1
  fi
  path="$(git for-each-ref --format='%(worktreepath)' "$ref")"
  worktrees+=("$path")
  if [[ -n "$path" ]]; then
    changes="$(git -C "$path" status --porcelain --untracked-files=normal)"
    if [[ -n "$changes" ]]; then
      echo "Refusing to promote: ${b} worktree has local changes at $path" >&2
      exit 1
    fi
    if ! git merge-base --is-ancestor "$ref" "$TIP"; then
      echo "Refusing to promote: ${b} worktree cannot fast-forward to ${TIP_SHORT}" >&2
      exit 1
    fi
  fi
done

for i in "${!branches[@]}"; do
  b="${branches[$i]}"
  path="${worktrees[$i]}"
  if [[ -n "$path" ]]; then
    if [[ "$(git -C "$path" symbolic-ref -q HEAD)" != "refs/heads/${b}" ]]; then
      echo "Refusing to promote: $path is no longer on ${b}" >&2
      exit 1
    fi
    git -C "$path" merge --ff-only --no-autostash --no-overwrite-ignore --no-stat "$TIP"
  else
    git branch -f "$b" "$TIP"
  fi
  echo "  ${b} → ${TIP_SHORT}"
done

push_ref() {
  local branch="$1"
  if git rev-parse --verify "origin/${branch}" >/dev/null 2>&1 \
    && git merge-base --is-ancestor "origin/${branch}" "${TIP}" 2>/dev/null; then
    git push origin "${TIP}:refs/heads/${branch}"
  else
    echo "  ${branch}: history diverged — force-with-lease to match ${TIP_SHORT}"
    git push --force-with-lease="${branch}:origin/${branch}" origin "${TIP}:refs/heads/${branch}"
  fi
}

if git remote get-url origin >/dev/null 2>&1; then
  echo "Pushing aligned tips to origin…"
  git fetch origin
  for b in "${branches[@]}" "${WORK_BRANCH}"; do
    push_ref "$b"
  done
  git fetch origin
  for b in "${branches[@]}" "${WORK_BRANCH}"; do
    if [[ "$(git rev-parse "refs/remotes/origin/${b}")" != "$TIP" ]]; then
      echo "Promotion verification failed: origin/${b} does not match ${TIP_SHORT}" >&2
      exit 1
    fi
  done
else
  echo "No origin remote; local branches updated only." >&2
fi

echo "git-promote complete: ${TIP_SHORT} (${WORK_BRANCH}, development, publish, main aligned)"
