# Amberstory

Read [DESIGN.md](DESIGN.md) for game changes. Run `npm run check` before editing and `npm run verify` before finishing. Exercise the affected playtest.

For artwork, inspect the original references first. Reuse painted sprites across views. Review the comparison and actual gameplay before recording a changed asset. Never regenerate approval hashes just to clear a failure.

For local equipment feedback, call Amberstory’s read-only `get_equipment` MCP tool or run `npm run --silent equipment` here to call it over stdio. Check the observation time and status. Only a recent report describes the last visible solo character. Keep local diagnostics private.
