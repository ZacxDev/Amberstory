import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { ledger, problems, registries, render } from "./claims-doc.ts";
import { claims, coverage } from "./claims.ts";
import { leaveCarcass, speciesNames, type Species } from "./carcass.ts";
import { preset } from "./playtest.ts";

test("every material and recipe has a sourced claim or an honest label", (t) => {
  assert.deepEqual(problems(ledger()), []);
  const open = Object.values(claims).filter((c) => !c.reviewed).length;
  t.diagnostic(`${open} of ${Object.keys(claims).length} claims await the operator's review`);
});

test("the ledger reads real registries, not empty ones", () => {
  const live = registries();
  // Lower bounds only: growth is caught by the coverage check above.
  const least = { materials: 58, industry: 71, components: 7, assembly: 4, camp: 2, kit: 8,
    works: 9, goods: 20, projects: 8, planned: 1 };
  assert.deepEqual(Object.keys(live), Object.keys(least));
  for (const [k, n] of Object.entries(least)) assert.ok(live[k].length >= n, k);
});

test("the checker reports each kind of mistake", () => {
  const cases: [RegExp, (l: ReturnType<typeof ledger>) => void][] = [
    [/^materials\.mithril has no claim$/, (l) => l.registries.materials.push("mithril")],
    [/^materials\.wood has no claim$/, (l) => (l.coverage.materials.wood = [])],
    [/^goods\.honey is not in the game$/, (l) => l.registries.goods.splice(0, 1)],
    [/^kit\.bow uses unknown claim typo$/, (l) => (l.coverage.kit.bow = ["yew-bow", "typo"])],
    [/^spare is not used by any key$/, (l) => (l.claims.spare = l.claims["blue-ore"])],
    [/^yew-bow is historical but has no source$/, (l) =>
      (l.claims["yew-bow"] = { ...l.claims["yew-bow"], cites: [] } as never)],
    [/^flax is historical but source ditf has no URL$/, (l) => (l.sources.ditf.url = "")],
    [/^blue-ore is fiction but is presented as historical by its cites$/, (l) =>
      (l.claims["blue-ore"] = { ...l.claims["blue-ore"], cites: [] } as never)],
  ];
  for (const [expected, spoil] of cases) {
    const l = structuredClone(ledger());
    spoil(l);
    assert.ok(problems(l).some((p) => expected.test(p)), String(expected));
  }
});

test("known inventions stay labelled as fiction", () => {
  const invented = {
    materials: ["ore", "ironPoint", "bowPlate"],
    industry: ["mail", "gauntlets", "greaves", "sabatons", "stoneFlail", "copperFlail", "bronzeFlail"],
    kit: ["ironSpear", "reinforcedBow"],
    goods: ["lily", "jelly", "elderwood", "glowcap", "vine", "resin", "moonstone"],
    projects: ["longbow", "tonic", "crystalpick", "rainboots", "lantern", "stocks"],
    planned: ["Embersteel", "moonsteel"],
  };
  for (const [group, keys] of Object.entries(invented))
    for (const key of keys)
      assert.equal(claims[coverage[group][key]?.[0]]?.kind, "fiction", `${group}.${key}`);
});

test("everything taken from an animal is a covered material or good", () => {
  const w = preset("build").world, p = w.players[0];
  const kinds = new Set<string>();
  for (const species of Object.keys(speciesNames) as Species[]) {
    leaveCarcass(w, p, p, species);
    const drop = w.drops.at(-1) as unknown as { portions: { key: string }[] };
    for (const part of drop.portions) kinds.add(part.key);
  }
  assert.ok(kinds.size >= 8, [...kinds].join());
  for (const k of kinds) assert.ok(coverage.materials[k] ?? coverage.goods[k], k);
});

test("the game never imports the ledger", () => {
  const dir = new URL("./", import.meta.url);
  const own = ["claims-doc.ts", "claims.test.ts"];
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
  const users = files.filter((f) =>
    /["'].*\/claims(-doc)?(\.ts)?["']/.test(readFileSync(new URL(f, dir), "utf8")));
  assert.deepEqual(users.sort(), own);
});

test("SOURCES.md matches the claims", () => {
  assert.ok(
    readFileSync(new URL("SOURCES.md", import.meta.url), "utf8") === render(),
    "Run node --import tsx claims-doc.ts",
  );
});
