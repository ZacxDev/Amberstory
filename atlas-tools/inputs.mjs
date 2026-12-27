// Names everything a script's result can depend on: the files it imports,
// directly or not, the locked packages and the version of Node. CI keeps the
// results of the long simulations under this hash and plays them again only
// when it changes. Runs on main always play them.
import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { canonical, digest, root } from "./history.mjs";

const imported = /\b(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g;
export function inputs(...entries) {
  const found = new Map(),
    queue = [...entries];
  for (const file of queue) {
    if (found.has(file)) continue;
    const text = readFileSync(join(root, file), "utf8");
    found.set(file, digest(text));
    // Type-only edges never load at runtime. In particular the quantity
    // walker uses graph types without importing the Atlas file scanner.
    const runtime = text.replace(/^\s*import type\s*\{[^}]*\}\s*from\s*["'][^"']+["'];?/gm, "");
    for (const [, name] of runtime.matchAll(imported)) {
      const path = posix.join(posix.dirname(file), name);
      queue.push(/\.\w+$/.test(path) ? path : path + ".ts");
    }
  }
  return new Map([...found].sort(([a], [b]) => (a < b ? -1 : 1)));
}
export const inputHash = (...entries) =>
  digest(
    canonical([
      process.version,
      digest(readFileSync(join(root, "package-lock.json"), "utf8")),
      [...inputs(...entries)],
    ]),
  );

if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log(inputHash(...process.argv.slice(2)));
