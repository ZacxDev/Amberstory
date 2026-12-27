import { arrowKeys, arrowParts } from "./workshop-parts.ts";
import { rawBill } from "./progression-quantities.ts";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { contentTables } from "./claims-coverage.ts";
import { claimDigest, ledger, linkClaims, links, problems, registries, render } from "./claims-doc.ts";
import { exportClaims } from "./claims-export.ts";
import { gameTables, tablesIn } from "./claims-scan.ts";
import { industryRecipes } from "./industry.ts";
import { readReview, reviewFormat, reviewSteps, type Mark } from "./claims-review.ts";
import { canonical, lockFile, lockHash, readLock } from "./claims-lock.ts";
import { claimAdvice } from "./claims-advice.ts";
import { claims, claimsFrom, coverage, fromLock, sourceIds, sources, sourcesFrom } from "./claims.ts";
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

// The claim records belong to Tangent. The game holds a pulled, hashed copy.
const lockText = () => readFileSync(lockFile, "utf8");

test("the claims are Tangent's, read from a lock whose hash verifies", () => {
  const lock = readLock();
  // Tangent's Go code wrote the sha256; recomputing it here is the cross-check.
  assert.equal(lockHash(lock.claims), lock.sha256);
  assert.deepEqual(lock.domains, ["amberstory"]);
  assert.deepEqual(Object.keys(claims).sort(), lock.claims.map((c) => c.id).sort());
  assert.deepEqual(claims, claimsFrom(lock));
  // The ledger keeps its own order, not the lock's alphabetical one.
  assert.equal(Object.keys(claims)[0], "flint-supply");

  // An edit after the pull is refused, the review mark included.
  const edited = JSON.parse(lockText());
  edited.claims[0].statement += ".";
  assert.throws(() => readLock(JSON.stringify(edited)), /edited by hand/);
  const marked = JSON.parse(lockText());
  marked.claims.find((c: { id: string }) => c.id === "flax").reviewed = true;
  assert.throws(() => readLock(JSON.stringify(marked)), /edited by hand/);
  // Formatting is not content.
  assert.doesNotThrow(() => readLock(JSON.stringify(JSON.parse(lockText()))));
});

test("the canonical JSON matches the Go checker's", () => {
  // Keys sorted by bytes, no spaces, no HTML escaping, and Go's escapes.
  assert.equal(canonical({ b: 1, a: [true, null, "<&>"], "é": "x", Z: 2 }), '{"Z":2,"a":[true,null,"<&>"],"b":1,"é":"x"}');
  assert.equal(canonical("\b\f\n\t\u2028\u2029\\b\\f"), '"\\u0008\\u000c\\n\\t\\u2028\\u2029\\\\b\\\\f"');
});

test("a Tangent record becomes the same claim the ledger always held", () => {
  const lock = readLock();
  const flax = lock.claims.find((c) => c.id === "flax")!;
  assert.deepEqual(Object.keys(fromLock(flax)), Object.keys(claims.flax));
  assert.equal(claims.flax.kind, "historical");
  // A cited page is filed under its id by URL, so a page with no id stops the load.
  const moved = { ...flax, cites: flax.cites.map((c) => ({ ...c, url: c.url + "x" })) };
  assert.throws(() => fromLock(moved), /cites https:\/\/\S+x, which has no id in sourceIds in claims\.ts/);
  assert.throws(() => fromLock({ ...flax, kind: "convention" }), /no convention claims/);
  assert.throws(() => fromLock({ ...flax, kind: "fiction", verdict: null }), /fiction but has a period, region or cites/);
  const tangentOnly = { ...flax, id: "zz-new" };
  assert.equal(Object.keys(claimsFrom({ ...lock, claims: [...lock.claims, tangentOnly] })).at(-1), "zz-new");
  assert.throws(() => claimsFrom({ ...lock, claims: lock.claims.filter((c) => c.id !== "flax") }), /Tangent has no claim flax/);
});

test("a cited page's title, extent read and archive are Tangent's; claims.ts only files its URL", () => {
  const lock = readLock();
  assert.equal(Object.keys(sourceIds).length, 256);
  assert.equal(new Set(Object.values(sourceIds)).size, 256);
  assert.deepEqual(Object.keys(sources).sort(), [...new Set(Object.values(sourceIds))].sort());
  // Exactly as the lock's cite has it, keys in the ledger's order, so digests stay put.
  const cite = (url: string) => {
    const { quote: _, ...rest } = lock.claims.flatMap((c) => c.cites).find((q) => q.url === url)!;
    return rest;
  };
  assert.deepEqual(Object.keys(sources.nmiCopper), ["title", "url", "read", "archive"]);
  assert.deepEqual(sources.nmiCopper, cite("https://microsites.museum.ie/BronzeAgeHandlingBox/object-copper.html"));
  assert.deepEqual(Object.keys(sources.nmiFlint), ["title", "url", "read"]);
  assert.deepEqual(sources.nmiFlint, cite("https://microsites.museum.ie/BronzeAgeHandlingBox/object-flint.html"));
  // A title changed in Tangent arrives with the pull; nothing here needs editing.
  const page = "https://archaeology.org/issues/november-december-2014/features/germany-recreating-neolithic-toolkit/";
  const retitle = (c: (typeof lock.claims)[number]) =>
    ({ ...c, cites: c.cites.map((q) => (q.url === page ? { ...q, title: "Renamed" } : q)) });
  assert.equal(sourcesFrom({ ...lock, claims: lock.claims.map(retitle) }).neolithicToolkit.title, "Renamed");
  // Two claims that describe one page differently stop the load.
  assert.deepEqual(lock.claims.filter((c) => c.cites.some((q) => q.url === page)).map((c) => c.id), ["bone-chisels", "split-timber"]);
  const split = lock.claims.map((c) => (c.id === "split-timber" ? retitle(c) : c));
  assert.throws(() => sourcesFrom({ ...lock, claims: split }),
    /describes https:\/\/archaeology\.org\/issues\/november-december-2014\/features\/germany-recreating-neolithic-toolkit\/ differently/);
  // An id no claim cites is reported.
  const l = structuredClone(ledger());
  l.sourceIds["https://example.org/unused"] = "unused";
  assert.ok(problems(l).includes("source unused is not cited"));
});

test("no claim record is written anywhere in the repository except the lock", () => {
  const root = new URL("./", import.meta.url);
  // Tracked files and new ones, so a copied record is caught before it is committed.
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: root, encoding: "utf8" })
    .split("\n").filter((f) => f && !/\.(png|jpe?g|webp|gif|ico|ogg|mp3|wav|glb|woff2?)$/.test(f));
  assert.ok(files.includes("claims.ts") && files.length > 500, "git lists the repository");
  // Source titles count too: they are Tangent's cite metadata, not the game's.
  // Options are left out: claims-advice.ts may suggest the same decision in the
  // same words.
  const prose = readLock().claims.flatMap((c) =>
    [c.statement, c.departs, c.verdict_reason, c.note, ...c.cites.flatMap((q) => [q.quote, q.title])])
    .filter((s): s is string => !!s && s.length >= 30);
  assert.ok(prose.length > 500);
  // SOURCES.md is generated from the lock and compared with it above.
  const allowed = ["ground/claims.lock.json", "SOURCES.md"];
  const copies = files.filter((f) => !allowed.includes(f)).flatMap((f) => {
    let text: string;
    try { text = readFileSync(new URL(f, root), "utf8"); } catch { return []; }
    return prose.filter((s) => text.includes(s)).map((s) => `${f}: ${s.slice(0, 60)}`);
  });
  assert.deepEqual(copies, []);
});

test("claims:review cannot mark a claim: it lists the marks to make in Tangent", () => {
  const good = mark("flax", "approved"), revise = mark("bow-plate", "revise", "Name the source");
  const steps = reviewSteps(readReview(review(good, revise)), "").join("\n");
  assert.match(steps, /reviewed in Tangent/);
  assert.match(steps, /claims\.html/);
  assert.match(steps, /domain amberstory/);
  assert.match(steps, /^ {2}flax: mark reviewed$/m);
  assert.match(steps, /^ {2}bow-plate: note: Name the source$/m);
  assert.match(steps, /ground\/pull\.sh/);
  const dir = mkdtempSync(join(tmpdir(), "amber-review-"));
  try {
    const file = join(dir, "review.json");
    writeFileSync(file, review(good));
    const before = [readFileSync(new URL("claims.ts", import.meta.url), "utf8"), lockText()];
    const run = spawnSync(process.execPath, ["--import", "tsx", "claims-review.ts", file],
      { cwd: new URL("./", import.meta.url), encoding: "utf8", env: { ...process.env, TANGENT_WEB_URL: "https://tangent.example" } });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /flax: mark reviewed/);
    assert.match(run.stdout, /^ {2}https:\/\/tangent\.example\/claims\.html\?domain=amberstory$/m);
    assert.deepEqual([readFileSync(new URL("claims.ts", import.meta.url), "utf8"), lockText()], before);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
