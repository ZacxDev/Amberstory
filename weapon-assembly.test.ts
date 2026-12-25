import assert from "node:assert/strict";
import test from "node:test";
import { world, site, command, tick } from "./world.ts";
import { smithRecipes, workingEnds } from "./smith-patterns.ts";
import { industryRecipes, industryReason, tickIndustry } from "./industry.ts";
import { benchParts, headMaterials } from "./workshop-parts.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { collect } from "./exchange-fixture.ts";
import { kitRecipes } from "./armory.ts";

test("every hafted implement requires its own prepared head or weight and a binding", () => {
  for (const [key, r] of Object.entries(smithRecipes)) {
    if (r.kind !== "haft") continue;
    assert.notEqual(r.material, "wildwood");
    const head =
      headMaterials[r.material as keyof typeof headMaterials][
        r.id as keyof typeof headMaterials.stone
      ];
    assert.equal(r.cost[head], 1, key);
    assert.equal(r.cost.binding, 1, key);
    const run = preset("smelting"),
      p = run.world.players[0],
      b = p.buildings.find((s) => s.kind === "haft")!;
    b.level = r.level;
    Object.assign(p, {
      x: b.x,
      y: b.y,
      activeWorkshop: b.uid,
      plantCord: 1,
      wood: 5,
      stone: 5,
      bronze: 5,
      copper: 5,
      binding: 1,
      plank: 1,
    });
    p[head] = p.storage[head] = 0;
    assert.match(industryReason(p, b, key, false), /Need/, key);
    p[head] = 1;
    assert.equal(industryReason(p, b, key, false), "", key);
    if (head !== "spearhead") assert.equal(workingEnds[head]?.level, r.level);
  }
});

test("bow and spear parts are real tray outputs and only a finished stave and string make a replacement bow", () => {
  const run = preset("bench-practice"),
    w = run.world,
    p = w.players[0],
    b = p.buildings.find((s) => s.kind === "bench")!;
  Object.assign(p, {
    activeWorkshop: b.uid,
    x: b.x,
    y: b.y + 40,
    wood: 10,
    flake:1,flightFeather:1,
    fiber: 8,
    ore: 5,
    leather: 1,
    plank: 2,
  });
  p.tutorial.legacy = true;
  const make = (key: string) =>
    command(w, p, { op: "industryQueue", key, y: b.uid });
  command(w, p, { op: "replaceBow" });
  assert.equal(p.craft, null);
  for (const key of Object.keys(benchParts) as (keyof typeof benchParts)[]) {
    make(key);
    for (let i = 0; i < industryRecipes[key].ticks; i++) {
      w.t++;
      tickIndustry(w, p);
    }
    assert.equal(b.finished?.[0]?.id, key, p.notice);
    decodeRun(encodeRun(run));
    collect(w, key);
    assert.equal(p[key], 1);
  }
  command(w, p, { op: "replaceBow" });
  assert.equal(w.players[0].craft?.id, "bow", p.notice);
  for (let i = 0; i < 80; i++) tick(w);
  assert.equal(b.finished?.[0]?.id, "bow");
  assert.equal(p.bowStave + p.bowstring, 0);
});

test("armory weapons reject raw substitutes and refund both old and new reservations", () => {
  for (const id of [
    "bow",
    "reinforcedBow",
    "woodenSpear",
    "ironSpear",
  ] as const) {
    const w = world(),
      p = w.players[0];
    p.customized = p.tutorial.legacy = true;
    p.buildings.push(site("bench", 0, 80), site("forge", 150, 50));
    Object.assign(p.storage, {
      wood: 6,
      ore: 4,
      plank: 6,
      fiber: 6,
      leather: 4,
    });
    const order = () => command(w, p, { op: "kitCraft", key: id });
    order();
    assert.equal(p.orders.length, 0);
    Object.assign(p.storage, kitRecipes[id].cost);
    const before = { ...p.storage };
    order();
    assert.equal(p.orders.length, 1, p.notice);
    command(w, p, { op: "cancelKit", i: 0 });
    assert.deepEqual({ ...p.storage }, before);
    p.orders.push({ id, remaining: 10 });
    command(w, p, { op: "cancelKit", i: 0 });
    assert.equal(p.storage.bowstring, before.bowstring);
    assert.equal(p.storage.spearShaft, before.spearShaft);
    assert.ok(p.storage.wood > before.wood || p.storage.plank > before.plank);
  }
});
