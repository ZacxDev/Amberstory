#!/usr/bin/env bash
# Pulls the amberstory claims from Tangent into ground/claims.lock.json.
# Needs the Tangent MCP endpoint (TANGENT_MCP_URL, the checker's default when
# unset) and its token file (TANGENT_MCP_TOKEN_FILE, default
# ~/.config/tangent/mcp-token). The token is never printed or passed in argv.
# Afterwards rebuild SOURCES.md: node --import tsx claims-doc.ts
set -euo pipefail
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
checker=$("$here/checker.sh")
"$checker" pull --domain amberstory --out "$here/claims.lock.json"
