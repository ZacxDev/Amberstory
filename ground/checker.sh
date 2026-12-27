#!/usr/bin/env bash
# Prints the path of a tangent-ground binary: TANGENT_GROUND when set, otherwise
# the version pinned in ground/TANGENT_VERSION, built once with go install.
# go install rather than go run: go run reports every failing exit as 1, and
# the checker's 2 (bad input, such as a hand-edited lock) must stay 2.
set -euo pipefail
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if [[ -n "${TANGENT_GROUND:-}" ]]; then
  [[ -x "$TANGENT_GROUND" ]] || { echo "TANGENT_GROUND=$TANGENT_GROUND is not an executable file" >&2; exit 3; }
  echo "$TANGENT_GROUND"
  exit 0
fi
version=$(tr -d '[:space:]' < "$here/TANGENT_VERSION")
bin="${XDG_CACHE_HOME:-$HOME/.cache}/amberstory-ground/$version"
if [[ ! -x "$bin/tangent-ground" ]]; then
  mkdir -p "$bin"
  if ! GOBIN="$bin" go install "github.com/ZacxDev/tangent/server/cmd/tangent-ground@$version" >&2; then
    echo "Cannot obtain the checker: go install github.com/ZacxDev/tangent/server/cmd/tangent-ground@$version failed." >&2
    [[ "$version" == UNPUBLISHED ]] &&
      echo "ground/TANGENT_VERSION is still UNPUBLISHED: pin the public tangent commit that has cmd/tangent-ground, or set TANGENT_GROUND to a built binary." >&2
    exit 3
  fi
fi
echo "$bin/tangent-ground"
