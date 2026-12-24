import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Nix browser bundles may use a different Playwright revision. Keep an explicit
// executable override first and otherwise fall back to Playwright's default.
export function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const dir = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (!dir || !existsSync(dir)) return;
  for (const name of readdirSync(dir)
    .filter((n) => n.startsWith("chromium_headless_shell-"))
    .sort()
    .reverse()) {
    const shell = join(
      dir,
      name,
      "chrome-headless-shell-linux64",
      "chrome-headless-shell",
    );
    if (existsSync(shell)) return shell;
  }
}
