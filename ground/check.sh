#!/usr/bin/env bash
# Checks the game against the claims pinned in ground/claims.lock.json.
#   ground/check.sh [--json]
# The checker comes from ground/checker.sh (TANGENT_GROUND, or the version in
# ground/TANGENT_VERSION). Exit 0: no failure, 1: a finding failed, 2: bad input
# (for example a hand-edited lock), 3: the checker could not be obtained.
set -euo pipefail
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
checker=$("$here/checker.sh")
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
(CDPATH= cd -- "$(dirname -- "$here")" && node --import tsx ground/export.ts "$out")
"$checker" check --lock "$here/claims.lock.json" --facts "$out/facts.json" --bindings "$out/bindings.json" "$@"
