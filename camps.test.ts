import { travel as moveFixture } from "./world.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { axeHits } from "./camps.ts";
import { command, player, restoreWorld, tick, type World } from "./world.ts";
import { treasures, openTreasure, refillTicks } from "./treasure.ts";
import { capacity } from "./inventory.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { tent, tentPoint } from "./tent.ts";

function setup(seed: number, kind: "camp" | "cache" = "camp") {
  const run = preset("loot"),
    w = run.world,
    p = w.players[0];
  const site = treasures(p, w).find((s) => s.kind === kind)!;
  Object.assign(p, {
    x: site.x - 65,
    y: site.y + 24,
    dryFinds: 4,
    lootSeed: seed,
  });
  return { run, w, p, site };
}
function exit(w: World) {
  const p = w.players[0];
  command(w, p, { op: "go", key: "Outside", x: 0, y: tent.exit });
  for (let i = 0; i < 40 && p.zone.endsWith("/tent"); i++) tick(w);
  assert.equal(p.zone, "Outskirts");
}
function chop(
  w: World,
  site: { key: string; x: number; y: number },
  n = axeHits,
) {
  const p = w.players[0];
  for (let i = 0; i < n; i++) {
    command(w, p, {
      op: "go",
      key: "demolish-" + site.key,
      x: site.x,
      y: site.y,
    });
    w.t = Math.max(w.t, p.cool);
  }
}

test("cache drops all five reward types for its finder; F picks them up individually, even after reload", () => {
  const { run, w, p, site } = setup(4, "cache");
  const before = p.gold;
  command(w, p, { op: "pickup" });
  assert.equal(p.gold, before);
  assert.equal(p.bag.filter(Boolean).length, 0);
  assert.equal(
    Object.values(p.gems).reduce((a, b) => a + b),
    0,
  );
  assert.equal(p.recipes.length, 0);
  assert.equal(p.skills.looting, 5);
  assert.equal(w.drops.length, 5);
  assert.ok(w.drops.every((d) => d.owner === p.id));
  const [gold, mat, gem, recipe, gear] = w.drops;
  assert.ok(
    gold.kind === "gold" &&
      gem.kind === "gem" &&
      recipe.kind === "recipe" &&
      gear.kind === "gear",
  );
  const copy = decodeRun(encodeRun(run)).world;
  assert.deepEqual(JSON.stringify(copy.drops), JSON.stringify(w.drops));
  assert.deepEqual(
    JSON.stringify(restoreWorld(JSON.parse(JSON.stringify(w))).drops),
    JSON.stringify(w.drops),
  );
  const q = player(2, false, 111);
  Object.assign(q, { zone: p.zone, x: p.x, y: p.y });
  w.players.push(q);
  for (const d of w.drops) command(w, q, { op: "pickup", i: d.id });
  assert.equal(w.drops.length, 5);
  assert.equal(q.gold, 0);
  const hero = copy.players[0];
  Object.assign(hero, { x: site.x, y: site.y });
  for (let i = 0; i < 5; i++) command(copy, hero, { op: "pickup" });
  assert.equal(copy.drops.length, 0);
  assert.equal(hero.gold, before + gold.amount);
  assert.equal(hero.gems[gem.gem], 1);
  assert.ok(hero.recipes.includes(recipe.recipe));
  assert.equal(hero.bag.find((s) => s?.gear)?.gear?.uid, gear.gear?.uid);
  assert.equal(hero.bag.find((s) => s?.id === mat.kind)?.amount, mat.amount);
  command(copy, hero, { op: "pickup", i: gold.id });
  assert.equal(hero.gold, before + gold.amount);
});
test("a full pack cannot hide valuable drops; malformed specials are rejected", () => {
  const { run, w, p, site } = setup(4, "cache");
  p.wood = capacity(p) * 20;
  openTreasure(w, p, site.key);
  const [gold, mat, gem, recipe] = w.drops;
  assert.ok(
    gold.kind === "gold" && gem.kind === "gem" && recipe.kind === "recipe",
  );
  Object.assign(p, { x: mat.x, y: mat.y });
  for (let i = 0; i < 3; i++) command(w, p, { op: "pickup" });
  assert.equal(w.drops.length, 2);
  assert.ok(w.drops.includes(mat));
  assert.ok(p.recipes.includes(recipe.recipe));
  assert.equal(p.gems[gem.gem], 1);
  w.drops.push({ ...gold, amount: -10 });
  assert.throws(() => decodeRun(encodeRun(run)), /loot/);
});
test("a tent rolls once, keeps its contents across retreats, and the axe spills only unclaimed items and salvage", () => {
  const { run, w, p, site } = setup(6);
  openTreasure(w, p, site.key);
  assert.equal(p.zone, "Outskirts/tent");
  assert.equal(w.camps.Outskirts.encounter, "loot");
  assert.equal(w.drops.length, 5);
  for (const d of w.drops)
    assert.deepEqual(tentPoint(d.x, d.y), { x: d.x, y: d.y });
  const copy = decodeRun(encodeRun(run)).world,
    hero = copy.players[0];
  assert.equal(
    restoreWorld(JSON.parse(JSON.stringify(w))).players[0].zone,
    p.zone,
  );
  command(copy, hero, { op: "pickup", i: w.drops[0].id });
  assert.equal(copy.drops.length, 4);
  const all = copy.drops.map((d) => d.id);
  exit(copy);
  copy.t += refillTicks;
  openTreasure(copy, hero, site.key);
  assert.equal(hero.skills.looting, 5);
  assert.equal(hero.lootSeed, p.lootSeed);
  assert.deepEqual(
    copy.drops.map((d) => d.id),
    all,
  );
  exit(copy);
  const hp = hero.toolCondition.axe!.hp;
  chop(copy, site);
  assert.ok(!treasures(hero, copy).some((s) => s.key === site.key));
  assert.equal(hero.toolCondition.axe!.hp, hp - axeHits);
  assert.equal(copy.drops.length, all.length + 2);
  assert.equal(copy.drops.at(-2)?.kind, "wood");
  assert.equal(copy.drops.at(-1)?.kind, "leather");
  assert.deepEqual(
    copy.drops.slice(0, 4).map((d) => d.id),
    all,
  );
  assert.ok(
    copy.drops.every((d) => d.zone === "Outskirts" && d.owner === hero.id),
  );
  copy.t += refillTicks;
  const loaded = decodeRun(encodeRun({ ...run, world: copy })).world;
  assert.ok(
    !treasures(loaded.players[0], loaded).some((s) => s.key === site.key),
  );
  chop(loaded, site);
  assert.equal(loaded.drops.length, 6);
});
test("an occupied tent cannot be demolished; guards are wounded once and released alive", () => {
  const { w, p, site } = setup(1500);
  const q = player(2, false, 323);
  q.lootSeed = 1500;
  Object.assign(q, { zone: p.zone, x: p.x, y: p.y });
  w.players.push(q);
  assert.equal(treasures(q, w).find((s) => s.kind === "camp")?.x, site.x);
  openTreasure(w, q, site.key);
  const monster = w.mobs.find((m) => m.zone === q.zone)!;
  assert.equal(q.zone, "Outskirts/tent");
  assert.ok(monster);
  monster.hp = 11;
  const hp = p.toolCondition.axe!.hp;
  chop(w, site);
  assert.equal(w.camps.Outskirts.hits, 0);
  assert.equal(p.toolCondition.axe!.hp, hp);
  moveFixture(q, q.name);
  openTreasure(w, p, site.key);
  assert.equal(w.mobs.filter((m) => m.zone === p.zone).length, 1);
  exit(w);
  chop(w, site);
  assert.equal(monster.zone, "Outskirts");
  assert.equal(monster.hp, 11);
  assert.equal(p.skills.looting, 0);
  assert.equal(q.skills.looting, 5);
});
test("unexplored demolition still resolves the encounter; walls require a working axe", () => {
  for (const [seed, encounter] of [
    [1000, "empty"],
    [1500, "monsters"],
    [6, "loot"],
  ] as const) {
    const { run, w, p, site } = setup(seed);
    p.equipped.axe = undefined;
    chop(w, site);
    assert.equal(Object.hasOwn(w.camps, "Outskirts"), false);
    p.equipped.axe = "axe";
    chop(w, site, 1);
    assert.equal(w.camps.Outskirts.hits, 1);
    const copy = decodeRun(encodeRun(run)).world;
    const before = copy.mobs.filter((m) => m.zone === p.zone).length;
    chop(copy, site, 2);
    assert.equal(copy.camps.Outskirts.encounter, encounter);
    assert.equal(copy.drops.length, seed === 6 ? 7 : 2);
    assert.equal(
      copy.mobs.filter((m) => m.zone === p.zone).length,
      before + (seed === 1500 ? 1 : 0),
    );
  }
});
