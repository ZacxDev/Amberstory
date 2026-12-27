// Runs Tangent's checker on the game, and on planted violations of each kind of
// check the game uses. node --import tsx --test ground/ground.test.ts
// Needs the checker: TANGENT_GROUND, or Go to build the pinned version. Without
// it every test here fails; none is skipped.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { ledger } from "../claims-doc.ts";
import { bindings, facts, readConfig } from "./export.ts";

const here = fileURLToPath(new URL("./", import.meta.url));
const lockPath = join(here, "claims.lock.json");
const dir = mkdtempSync(join(tmpdir(), "amber-ground-"));
after(() => rmSync(dir, { recursive: true, force: true }));

let checker: string | undefined;
function tangentGround() {
  if (checker) return checker;
  const got = spawnSync(join(here, "checker.sh"), { encoding: "utf8" });
  if (got.status !== 0)
    throw Error("The checker could not be obtained, so the claims were not checked.\n" + got.stderr);
  return (checker = got.stdout.trim());
}

type Finding = { severity: string; claim: string; subject: string; code: string; message: string };
type Report = { exit: number; summary: { fail: number }; findings: Finding[] };
let n = 0;
function check(f: object = facts(), b: object = bindings(), lock = lockPath) {
  const tag = String(n++);
  const fp = join(dir, tag + "-facts.json"), bp = join(dir, tag + "-bindings.json");
  writeFileSync(fp, JSON.stringify(f));
  writeFileSync(bp, JSON.stringify(b));
  const run = spawnSync(tangentGround(), ["check", "--lock", lock, "--facts", fp, "--bindings", bp, "--json"], { encoding: "utf8" });
  const report = run.status === 2 ? undefined : (JSON.parse(run.stdout) as Report);
  if (report) assert.equal(report.exit, run.status);
  return { status: run.status, report, stderr: run.stderr };
}
const fails = (r?: Report) => (r?.findings ?? []).filter((x) => x.severity === "fail");
const has = (r: Report | undefined, code: string, claim: string, subject?: string) =>
  fails(r).some((x) => x.code === code && x.claim === claim && (subject === undefined || x.subject === subject));

test("the bindings are the coverage the game declares, less only the held-back claims", () => {
  const { coverage } = ledger(), b = bindings(), { pending } = readConfig();
  const keys = Object.entries(coverage).flatMap(([g, links]) => Object.keys(links).map((k) => `${g}.${k}`));
  assert.deepEqual([...Object.keys(b.bind), ...Object.keys(b.exempt)].sort(), [...keys].sort());
  for (const [g, links] of Object.entries(coverage))
    for (const [k, ids] of Object.entries(links)) {
      const kept = ids.filter((id) => !(id in pending)).map((id) => "amberstory/" + id);
      if (kept.length) assert.deepEqual(b.bind[`${g}.${k}`], kept, `${g}.${k}`);
      else assert.match(b.exempt[`${g}.${k}`], /pending operator decision/);
    }
  // Every live key is an item, so a key that loses its coverage shows as unbound.
  assert.deepEqual(facts().items.map((i) => i.key), [...keys].sort());
});

test("the game agrees with every claim it uses (exit 0)", () => {
  const { status, report } = check();
  assert.deepEqual(fails(report), []);
  assert.equal(status, 0);
  // Each form is applied: only the furnace's crucible claim names something the game lacks.
  const skipped = report!.findings.filter((x) => x.code === "not-applicable").map((x) => `${x.claim} ${x.subject}`);
  assert.deepEqual(skipped, ["amberstory/crucible-smelting crucible"]);
  // The material ladder and recipe forms are all checked.
  const checked = bindings().check;
  for (const id of ["stone-before-copper", "copper-before-bronze", "bronze-before-iron", "bronze-alloy", "tin-smelting"])
    assert.ok(checked.includes("amberstory/" + id), id);
});

test("bronze made before copper fails copper-before-bronze (not-before, exit 1)", () => {
  const f = facts();
  assert.equal(check(f).status, 0);
  f.graph.recipes.push({ id: "planted:bronze", inputs: [], outputs: ["m:bronze"], where: "planted" });
  const { status, report } = check(f);
  assert.equal(status, 1);
  assert.ok(has(report, "not-before", "amberstory/copper-before-bronze", "copper<bronze"), JSON.stringify(fails(report)));
});

test("iron made without the bronze furnace fails bronze-before-iron (not-before, exit 1)", () => {
  const f = facts();
  const bloom = f.graph.recipes.find((r) => r.outputs.includes("m:ironBloom"))!;
  bloom.inputs = bloom.inputs.filter((x) => !x.startsWith("s:furnace"));
  const { status, report } = check(f);
  assert.equal(status, 1);
  assert.ok(has(report, "not-before", "amberstory/bronze-before-iron", "bronze<iron"), JSON.stringify(fails(report)));
});

test("bronze without tin fails bronze-alloy (missing-recipe, exit 1)", () => {
  const f = facts();
  const bronze = f.graph.recipes.filter((r) => r.outputs.includes("m:bronze"));
  assert.ok(bronze.length >= 1);
  for (const r of bronze) r.inputs = r.inputs.filter((x) => x !== "m:tin");
  const { status, report } = check(f);
  assert.equal(status, 1);
  assert.ok(has(report, "missing-recipe", "amberstory/bronze-alloy"), JSON.stringify(fails(report)));
});

test("a key whose coverage is removed is unbound (exit 1)", () => {
  const b = bindings();
  assert.ok(b.bind["materials.wood"]);
  delete (b.bind as Record<string, string[]>)["materials.wood"];
  const { status, report } = check(facts(), b);
  assert.equal(status, 1);
  assert.ok(has(report, "unbound", "", "materials.wood"), JSON.stringify(fails(report)));
});

test("a hand-edited lock is refused (exit 2)", () => {
  const lock = JSON.parse(readFileSync(lockPath, "utf8"));
  lock.claims.find((c: { id: string }) => c.id === "bronze-alloy").statement += " Edited.";
  const edited = join(dir, "edited.lock.json");
  writeFileSync(edited, JSON.stringify(lock, null, 2));
  const { status, stderr } = check(facts(), bindings(), edited);
  assert.equal(status, 2);
  assert.match(stderr, /sha256/);
});

test("every claim held back still fails when checked, so no exemption is stale", () => {
  const pending = Object.keys(readConfig().pending);
  assert.ok(pending.length);
  const b = bindings();
  b.check.push(...pending.map((id) => "amberstory/" + id));
  const { report } = check(facts(), b);
  for (const id of pending) assert.ok(fails(report).some((x) => x.claim === "amberstory/" + id), id);
  // Nothing else fails, so the exemptions hide only these.
  assert.deepEqual([...new Set(fails(report).map((x) => x.claim))].sort(), pending.map((id) => "amberstory/" + id).sort());
});
