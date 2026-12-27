// Writes what Tangent's checker reads about the game: node --import tsx ground/export.ts DIR
//   DIR/facts.json     the progression graph (the wild start and every rule the
//                      game's own closure walks) and every live registry key
//   DIR/bindings.json  each key's claims, exactly the coverage claims.ts and
//                      claims-coverage.ts declare, less the claims held back in
//                      ground/ground.json
// Both are derived on every run and never committed. The hand-written part is
// ground/ground.json: how the claims' words name things in the graph, and the
// claims held back from the check until the operator decides.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ledger } from "../claims-doc.ts";
import { readLock, type Lock } from "../claims-lock.ts";
import { progressionGraph } from "../progression-rules.ts";

export const domain = "amberstory";
export type Config = {
  // A claim's word for a thing → its fact in the progression graph.
  subjects: Record<string, string>;
  // Claim id → why it is not checked yet. Every reason starts with
  // "pending operator decision".
  pending: Record<string, string>;
};
export const readConfig = (): Config =>
  JSON.parse(readFileSync(new URL("./ground.json", import.meta.url), "utf8"));

const byKey = <T>(entries: [string, T][]) =>
  Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
const unique = (list: string[], what: string) => {
  const seen = new Set<string>();
  for (const x of list) {
    if (seen.has(x)) throw Error(`${what} ${x} appears twice`);
    seen.add(x);
  }
  return list;
};

export type Recipe = { id: string; inputs: string[]; outputs: string[]; where: string };
export function facts(l = ledger(), graph = progressionGraph()) {
  unique(graph.rules.map((r) => r.id), "progression rule");
  const recipes: Recipe[] = graph.rules
    .map((r) => ({ id: r.id, inputs: [...new Set(r.needs)].sort(), outputs: [r.makes], where: "progression-rules.ts" }))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const items = unique(Object.entries(l.registries).flatMap(([group, keys]) => keys.map((k) => `${group}.${k}`)), "registry key")
    .sort().map((key) => ({ key, kind: key.split(".")[0] }));
  return {
    schema: 1, project: domain, facts: [], items,
    graph: { start: [...graph.start].sort(), recipes }, texts: [],
  };
}

export function bindings(config = readConfig(), lock: Lock = readLock(), l = ledger()) {
  const ids = new Set(lock.claims.map((c) => c.id));
  for (const id of Object.keys(config.pending)) {
    if (!ids.has(id)) throw Error(`ground.json holds back ${id}, which is not in the lock`);
    if (!/^pending operator decision\b/.test(config.pending[id]))
      throw Error(`ground.json holds back ${id} without "pending operator decision"`);
  }
  const bind: [string, string[]][] = [], exempt: [string, string][] = [];
  for (const [group, links] of Object.entries(l.coverage))
    for (const [key, claimIds] of Object.entries(links)) {
      const kept = claimIds.filter((id) => !Object.hasOwn(config.pending, id));
      const item = `${group}.${key}`;
      if (kept.length) bind.push([item, kept.map((id) => `${domain}/${id}`)]);
      else exempt.push([item, claimIds.map((id) => `${id}: ${config.pending[id]}`).join("; ")]);
    }
  return {
    schema: 1,
    domains: [domain],
    subjects: byKey(Object.entries(config.subjects).map(([w, fact]) => [`${domain}/${w}`, fact])),
    bind: byKey(bind),
    exempt: byKey(exempt),
    // Claims with a form are checked even where no key is bound to them.
    check: lock.claims.filter((c) => c.form && !Object.hasOwn(config.pending, c.id))
      .map((c) => `${domain}/${c.id}`).sort(),
  };
}

export function write(dir: string, f: object = facts(), b: object = bindings()) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "facts.json"), JSON.stringify(f, null, 1) + "\n");
  writeFileSync(join(dir, "bindings.json"), JSON.stringify(b, null, 1) + "\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  if (!dir) throw Error("usage: node --import tsx ground/export.ts DIR");
  write(dir);
}
