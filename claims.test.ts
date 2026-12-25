import { arrowKeys, arrowParts } from "./workshop-parts.ts";
import { rawBill } from "./progression-quantities.ts";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { contentTables } from "./claims-coverage.ts";
import { claimDigest, ledger, linkClaims, links, problems, registries, render } from "./claims-doc.ts";
import { exportClaims } from "./claims-export.ts";
import { gameTables, tablesIn } from "./claims-scan.ts";
import { industryRecipes } from "./industry.ts";
import { applyMarks, readReview, reviewFormat, type Mark } from "./claims-review.ts";
import { claimAdvice } from "./claims-advice.ts";
import { claims, coverage } from "./claims.ts";
import { leaveCarcass, speciesNames, type Species } from "./carcass.ts";
import { preset } from "./playtest.ts";

test("every material and recipe has a sourced claim or an honest label", (t) => {
  assert.deepEqual(problems(ledger()), []);
  const open = Object.values(claims).filter((c) => !c.reviewed).length;
  t.diagnostic(`${open} of ${Object.keys(claims).length} claims await the operator's review`);
});

test("every claim has a plain summary and one suggestion, written for its present text", () => {
  assert.deepEqual(Object.keys(claimAdvice).sort(), Object.keys(claims).sort());
  // Read the summary and suggestion again, fix them if needed, then copy the new digest.
  assert.deepEqual(Object.keys(claims).filter((id) => claimAdvice[id].on !== claimDigest(claims[id]))
    .map((id) => `${id} has changed since its advice was written: ${claimDigest(claims[id])}`), []);
  const titles = Object.values(claimAdvice).map((a) => a.title);
  assert.equal(new Set(titles).size, titles.length);
  for (const [id, a] of Object.entries(claimAdvice)) {
    assert.ok(a.title.length <= 45 && a.short.length <= 260 && a.advice.length >= 15 && a.advice.length <= 300, id);
    // A suggestion that sends the reader to another claim must name a real one.
    for (const [, name] of (a.short + a.advice).matchAll(/“([A-Z][^”]+)”/g))
      if (!["Smoke hides into leather and dry sinew"].includes(name)) assert.ok(titles.includes(name), `${id} names “${name}”`);
  }
});

test("the ledger reads real registries, not empty ones", () => {
  const live = registries();
  // Lower bounds only: growth is caught by the coverage check above.
  const least = { materials: 58, industry: 71, components: 7, assembly: 4, camp: 2, kit: 8,
    works: 9, goods: 20, projects: 8, plans: 18, items: 30, furnishings: 22, creatures: 35, animals: 25,
    species: 20, resources: 13, gems: 5, lamps: 6, paths: 3, publicWorks: 7, links: 332, planned: 1 };
  assert.deepEqual(Object.keys(live), Object.keys(least));
  for (const [k, n] of Object.entries(least)) assert.ok(live[k].length >= n, k);
});

test("the checker reports each kind of mistake", () => {
  const cases: [RegExp, (l: ReturnType<typeof ledger>) => void][] = [
    [/^materials\.mithril has no claim: add one to coverage in claims\.ts$/, (l) => l.registries.materials.push("mithril")],
    [/^materials\.wood has no claim: /, (l) => (l.coverage.materials.wood = [])],
    [/^goods\.honey is not in the game$/, (l) => l.registries.goods.splice(0, 1)],
    [/^kit\.bow uses unknown claim typo$/, (l) => (l.coverage.kit.bow = ["yew-bow", "typo"])],
    [/^spare is not used by any key$/, (l) => (l.claims.spare = l.claims["bow-plate"])],
    [/^yew-bow is historical but has no source$/, (l) =>
      (l.claims["yew-bow"] = { ...l.claims["yew-bow"], cites: [] } as never)],
    [/^flax is historical but source ditf has no URL$/, (l) => (l.sources.ditf.url = "")],
    [/^bow-plate is fiction but is presented as historical by its cites$/, (l) =>
      (l.claims["bow-plate"] = { ...l.claims["bow-plate"], cites: [] } as never)],
    [/^flax has an evidence verdict without a reason$/, (l) =>
      Object.assign(l.claims.flax, { check: { verdict: "disputed", summary: " " } })],
    [/^flax is called supported on one source/, (l) =>
      Object.assign(l.claims.flax, {
        check: { verdict: "supported", summary: "Test" },
        cites: [{ source: "ditf", quote: "Test" }],
      })],
    [/^gear\.ts:runes is a new data table: list it in contentTables/, (l) => l.found.push("gear.ts:runes")],
    [/^world\.ts:plans is listed in contentTables but is not in the game$/, (l) =>
      (l.found = l.found.filter((t) => t !== "world.ts:plans"))],
    [/^gear\.ts:gems names coverage group jewels, which does not exist$/, (l) =>
      (l.tables["gear.ts:gems"] = { claims: "jewels" })],
    [/^gear\.ts:gemStats follows gear\.ts:stats, which has no claims of its own$/, (l) =>
      (l.tables["gear.ts:gemStats"] = { same: "gear.ts:stats" })],
    [/^playtest\.ts:speeds needs no claims, but gives no reason$/, (l) =>
      (l.tables["playtest.ts:speeds"] = { none: " " })],
    [/^recipeLinks lists m:silver for flint-knapping, but no recipe there uses it$/, (l) =>
      (l.entries = [{ claims: ["flint-knapping"], needs: ["m:flintStone", "m:silver"], makes: ["m:flake"] }])],
    [/^source ditf has an unexpected archive link$/, (l) => (l.sources.ditf.archive = "https://example.org/")],
    [/^flax is reviewed but still asks for a change$/, (l) =>
      Object.assign(l.claims.flax, { reviewed: true, note: "Check the date" })],
  ];
  for (const [expected, spoil] of cases) {
    const l = structuredClone(ledger());
    spoil(l);
    assert.ok(problems(l).some((p) => expected.test(p)), String(expected));
  }
});

test("a new recipe, ingredient or table cannot arrive without claims", () => {
  const recipes = industryRecipes as Record<string, (typeof industryRecipes)[string]>;
  const before = recipes.bronze;
  try {
    recipes.goldAxe = { ...before, id: "axe", cost: { copper: 1, resin: 1 } } as never;
    recipes.bronze = { ...before, cost: { ...before.cost, stone: 1 } };
    const found = problems(ledger());
    for (const key of ["industry.goldAxe", "links.m:resin > t:axe", "links.m:copper > t:axe", "links.m:stone > m:bronze"])
      assert.ok(found.some((p) => p.startsWith(key + " has no claim")), key + "\n" + found.join("\n"));
  } finally {
    delete recipes.goldAxe;
    recipes.bronze = before;
  }
  assert.deepEqual(problems(ledger()), []);

  assert.deepEqual(tablesIn("new.ts", `
    export const runes = { frost: 1, fire: 2 };
    export const songs = ["a", "b"] as const;
    export const names = Object.keys(runes);
    export const one = { x: 1 }, size = 3, half = size / 2, name = "n" + size, on = true;
    export const alias: Record<string, number> = runes;
    export const later: Record<string, number> = {};
    export const pick = (n: number) => n;
    const hidden = { a: 1, b: 2 };
    export function f() {}`), ["new.ts:runes", "new.ts:songs", "new.ts:names", "new.ts:alias", "new.ts:later"]);
  assert.ok(gameTables().includes("inventory.ts:materials"));
  assert.equal(links().length, new Set(links()).size);
  assert.ok(Object.values(contentTables).filter((t) => "claims" in t).length >= 19);
});

test("known inventions stay labelled as fiction", () => {
  const invented = {
    materials: ["bowPlate"],
    industry: ["stoneFlail", "copperFlail", "bronzeFlail"],
    kit: ["reinforcedBow"],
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
  const own = ["atlas-desk.test.ts", "claims-doc.ts", "claims-export.ts", "claims-review.ts", "claims.test.ts"];
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
  const users = files.filter((f) =>
    /["'].*\/claims(-doc)?(\.ts)?["']/.test(readFileSync(new URL(f, dir), "utf8")));
  assert.deepEqual(users.sort(), own);
});

const mark = (id: string, verdict: Mark["verdict"], note = ""): Mark =>
  ({ id, digest: claimDigest(claims[id]), verdict, note });
const review = (...marks: object[]) =>
  JSON.stringify({ format: reviewFormat, version: 1, marks });

test("an exported review changes only the marked claims and can be revised later", async () => {
  const text = readFileSync(new URL("claims.ts", import.meta.url), "utf8");
  const dir = mkdtempSync(join(tmpdir(), "amber-claims-"));
  const load = async (name: string, source: string) => {
    writeFileSync(join(dir, name), source);
    return (await import(join(dir, name))) as typeof import("./claims.ts");
  };
  try {
    // Awkward punctuation has to survive the trip through source code.
    const note = 'Say "about 10%", not $& or `25`. See C:\\notes';
    const marks = readReview(review(mark("flax", "approved"), mark("bow-plate", "revise", "  " + note + " \n")));
    const once = applyMarks(text, marks);
    const first = await load("first.ts", once);
    const expected = structuredClone(claims);
    expected.flax.reviewed = true;
    delete expected.flax.note;
    Object.assign(expected["bow-plate"], { reviewed: false, note });
    assert.deepEqual(first.claims, expected);
    assert.deepEqual([first.coverage, first.sources], [coverage, ledger().sources]);
    assert.deepEqual(problems({ ...ledger(), claims: first.claims }), []);

    const second = await load("second.ts", applyMarks(once, [mark("bow-plate", "approved")]));
    assert.equal(second.claims["bow-plate"].reviewed, true);
    assert.equal(second.claims["bow-plate"].note, undefined);
    // Every claim can be found by the editor.
    const all = applyMarks(text, Object.keys(claims).map((id) => mark(id, "approved")));
    assert.ok(Object.values((await load("all.ts", all)).claims).every((c) => c.reviewed));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("a review is refused as a whole when any mark is stale, unknown or unclear", () => {
  const good = mark("flax", "approved");
  for (const [bad, reason] of [
    [{ ...mark("bow-plate", "approved"), digest: "0".repeat(16) }, /bow-plate has changed since/],
    [{ ...good, id: "mithril" }, /mithril is not in the ledger/],
    [good, /flax is marked twice/],
    [mark("bow-plate", "revise"), /bow-plate needs a note/],
    [{ ...mark("bow-plate", "approved"), verdict: "maybe" }, /bow-plate has no verdict/],
    [mark("bow-plate", "revise", "x".repeat(1001)), /over 1000 characters/],
  ] as const)
    assert.throws(() => readReview(review(good, bad)), reason);
  assert.throws(() => readReview(review()), /no marks/);
  assert.throws(() => readReview('{"marks":[]}'), /not a claim review/);
  // The verdict is not part of the text, but the sources are.
  const { flax } = claims;
  assert.equal(claimDigest({ ...flax, reviewed: !flax.reviewed, note: "x" }), claimDigest(flax));
  assert.notEqual(claimDigest({ ...flax, statement: flax.statement + "." }), claimDigest(flax));
});

test("SOURCES.md matches the claims", () => {
  assert.ok(
    readFileSync(new URL("SOURCES.md", import.meta.url), "utf8") === render(),
    "Run node --import tsx claims-doc.ts",
  );
});

test("the exported ledger carries every claim, its verdict and all its quotes", () => {
  const out = JSON.parse(JSON.stringify(exportClaims())) as ReturnType<typeof exportClaims>;
  assert.deepEqual(out.claims.map((c) => c.id), Object.keys(claims));
  for (const c of out.claims) {
    const from = claims[c.id];
    assert.equal(c.reviewed, from.reviewed, c.id);
    assert.equal(c.verdict, from.check?.verdict, c.id);
    assert.ok(c.usedBy.length + c.steps.length, `${c.id} names what uses it`);
    const quotes = from.kind === "historical" ? from.cites.map((q) => q.quote) : [];
    assert.deepEqual(c.sources.flatMap((s) => s.quotes).sort(), quotes.sort(), c.id);
    assert.ok(c.sources.every((s) => s.title && s.url.startsWith("https://")), c.id);
  }
});

test("Atlas traces the whole arrow batch to the find and distinguishes the adhesive substitution", () => {
  const recipe = industryRecipes.arrow;
  assert.equal(recipe.kind, "bench");
  assert.equal(recipe.amount, 10);
  assert.deepEqual(rawBill(recipe.cost), {
    wood: 1,
    flintStone: 1,
    flightFeather: 1,
    fiber: 1,
    treeResin: 1,
  });
  for (const key of [...Object.keys(arrowParts), "arrow"])
    for (const input of Object.keys(industryRecipes[key].cost))
      assert.ok(
        linkClaims("m:" + input + " > m:" + key).includes("bound-arrows"),
        input,
      );
  assert.deepEqual(Object.keys(recipe.cost), arrowKeys);
  assert.ok(linkClaims("m:treeResin > m:arrow").includes("pine-resin"));
  assert.match(claims["bound-arrows"].departs, /pine resin/i);
  assert.match(claims["bound-arrows"].departs, /birch-bark tar/i);
  const evidence = claims["bound-arrows"];
  assert.ok(evidence.kind === "historical");
  for (const source of ["icemanLithics", "icemanEquipment"])
    assert.ok(evidence.cites.some((c) => c.source === source));
});
