import { isWorkshopPart,partNames } from "./workshop-parts.ts";
import { paintedName } from "./material-art";
import { scenarios } from "./playtest.ts";
// Independent acceptance values. Change these with an intentional design change,
// never by deriving expected values from the implementation being checked.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { world, resources, plans, site } from "./world.ts";
import { toolSlots } from "./equipment.ts";
import {
  toolSpecs,
  workerTool,
  handYield,
  repairCost,
  upgradeCost,
} from "./tools.ts";
import {
  materialSprite,
  symbolFor,
  requirements,
  pickupSprite,
} from "./material-ui.ts";
import { materials } from "./inventory.ts";
import { animalPose, maskColumn } from "./sprite-rules.ts";
import { unlock, stages } from "./construction.ts";
import { tanTicks } from "./tanning.ts";
import { objective, questTargets } from "./journal.ts";
import { furnishings, roomArt } from "./rooms.ts";

const art = JSON.parse(readFileSync("art-source/reviewed.json", "utf8"));
const files = new Set(Object.keys({ ...art.originals, ...art.sprites }));
test("DESIGN · every object family resolves to registered art", () => {
  for (const name of [
    ...Object.keys(plans),
    ...Object.keys(resources),
    ...Object.values(materialSprite),
    ...Object.values(scenarios).map(([, , sprite]) => sprite),
  ])
    assert.ok(files.has(paintedName(roomArt(name)) + ".webp"), name);
  for (const [room, items] of Object.entries(furnishings))
    items.forEach((_, i) =>
      assert.ok(files.has(paintedName(roomArt(room + "-" + i)) + ".webp"), room + " " + i),
    );
  for (const kind of Object.keys(furnishings))
    assert.ok(files.has(paintedName(roomArt("room-" + kind)) + ".webp"), kind);
  for (const id of toolSlots)
    assert.ok("avatar-" + id + ".webp" in art.sprites, id);
  for (const species of ["boar", "rabbit", "deer"]) {
    const frames = Array.from(
      { length: 4 },
      (_, i) =>
        art.sprites[species + (species === "boar" && !i ? "" : i) + ".webp"],
    );
    assert.ok(frames.every(Boolean), species);
    assert.equal(new Set(frames).size, 4, species);
  }
});
test("DESIGN · distinct pickups and progress use the same material art", () => {
  const p = world().players[0];
  assert.ok(symbolFor("gold").includes("/art/gold.webp"));
  assert.equal(materialSprite.wood, "logs");
  assert.equal(materialSprite.fiber, "fiber");
  assert.notEqual(materialSprite.fiber, "grass");
  for (const k of materials) {
    const icon = symbolFor(k);
    assert.ok(icon.includes("/art/" + paintedName(materialSprite[k]) + ".webp"), k);
    const labels: Partial<Record<typeof k, string>> = {
      ore: "Ironstone", ironBloom: "Iron bloom", copperOre: "Copper ore", tinOre: "Tin ore", flintStone: "Flint",
      pickHead:"Pickaxe head", hammerHead:"Hammer head", spearPoint:"Flint spear point", flake: "Flint flake", axeHead: "Flint axe head", plantCord: "Plant cord",
      sinewCord: "Sinew cord", rawSinew: "Raw sinew", driedSinew: "Dried sinew",
      rackCrossbar: "Rack crossbar", flightFeather: "Feather", rawMeat: "Raw meat", huntingKnife: "Knife durability", treeResin:"Raw tree resin",
    };
    const label = isWorkshopPart(k) ? partNames[k] : labels[k] ?? k[0].toUpperCase() + k.slice(1);
    assert.ok(icon.includes('aria-label="'+label+'"'),k);
    p[k] = 1;
    const partial = requirements(p, { [k]: 6 });
    assert.ok(partial.includes(icon) && partial.includes("1/6"), k);
    p[k] = 9;
    assert.match(requirements(p, { [k]: 6 }), /6\/6/);
    assert.match(requirements(p, { [k]: 6 }, { [k]: 2 }), /2\/6/);
  }
});
test("DESIGN · empty hands, one accessible target per starter ingredient, four manual slots", () => {
  const w = world(),
    p = w.players[0],
    q = objective(p, w.t);
  assert.deepEqual(toolSlots, ["axe", "pickaxe", "hammer", "spear"]);
  assert.deepEqual(
    toolSlots.map((k) => [toolSpecs[k].cost, toolSpecs[k].hp]),
    [
      [{ wood: 1, axeHead: 1, plantCord: 1 }, 100],
      [{ wood:1, pickHead:1,plantCord:1 }, 100],
      [{wood:1,hammerHead:1,plantCord:1},150],
      [{wood:1,spearPoint:1,plantCord:1,treeResin:1},80],
    ],
  );
  assert.deepEqual(repairCost, { stone: 1, fiber: 1 });
  assert.deepEqual(upgradeCost, { plank: 2, stone: 3, fiber: 1 });
  assert.deepEqual(["wood", "stone", "build", "food", "plank"].map(job => workerTool(job, p)), [
    "axe",
    "pickaxe",
    "hammer",
    undefined,
    "axe",
  ]);
  assert.ok(toolSlots.every((k) => !p.equipped[k] && !p.crafted[k]));
  assert.equal(q.tool, "axe");
  assert.equal(q.hint, undefined);
  const targets = questTargets(w, p, q.gather, true);
  assert.equal(targets.size, 3);
  assert.deepEqual([...targets.keys()].map((n) => n.kind).sort(), [
    "branch",
    "flintStone",
    "grass",
  ]);
  for (const k of ["branch", "flintStone", "grass"] as const) {
    assert.deepEqual(
      [resources[k].hits, resources[k].seconds],
      [1, (k === "flintStone" ? 0 : 2) * 1800],
    );
    assert.ok(q.gather.includes(handYield(k)!));
  }
});
test("DESIGN · construction unlocks, plan stages and 15-second rack", () => {
  const p = world().players[0];
  const unlocked = () =>
    Object.keys(plans)
      .filter((k) => !unlock(p, k as keyof typeof plans))
      .sort();
  assert.deepEqual(unlocked(), ["crate", "rack"]);
  p.buildings.push(site("rack", 0, 0));
  assert.deepEqual(unlocked(), ["crate", "rack", "tent"]);
  p.buildings.push(site("tent", 0, 120));
  assert.deepEqual(unlocked(), ["bench", "crate", "rack", "tent"]);
  p.buildings.push(site("bench", 150, 0));
  assert.ok(unlocked().includes("house"));
  assert.deepEqual(
    stages("rack").map((s) => s.cost),
    [{ wood: 6, stone: 2 }],
  );
  assert.deepEqual(
    stages("tent").map((s) => s.cost),
    [{ wood: 6 }, { leather: 2 }],
  );
  assert.deepEqual(
    stages("storehouse").map((s) => s.cost),
    [{ stone: 8 }, { wood: 14 }, { plank: 6 }],
  );
  assert.deepEqual(furnishings.tent, ["Bedroll", "Pouch"]);
  assert.equal(roomArt("tent-0"), "bedroll");
  assert.equal(roomArt("house-0"), "house-0");
  assert.deepEqual(furnishings.storehouse, ["Shelf", "Storage rack"]);
  p.campaign = true;
  assert.ok(!unlocked().includes("crate"));
  p.townXP = 100;
  assert.ok(unlocked().includes("crate"));
  assert.ok(!unlocked().includes("storehouse"));
  p.questHistory.fletcher = 30;
  assert.ok(unlocked().includes("storehouse"));
  assert.equal(tanTicks, 15 * 20);
});
test("DESIGN · every animal uses all four left-facing poses, mirroring its hit mask and respecting reduced motion", () => {
  for (const kind of ["rabbit", "deer", "boar"] as const) {
    for (const frame of [0, 1, 2, 3]) {
      const left = animalPose(kind, true, frame / 4, false);
      const right = animalPose(kind, false, frame / 4, false);
      assert.equal(
        left.texture,
        kind === "boar" && !frame ? "boar" : kind + frame,
      );
      assert.equal(right.texture, left.texture);
      assert.equal(left.scaleX, 1);
      assert.equal(right.scaleX, -1);
      assert.ok(files.has(left.texture + ".webp"));
      for (const u of [0, 0.25, 0.8, 0.999]) {
        assert.equal(
          maskColumn(u, 101, right.scaleX),
          100 - maskColumn(u, 101, left.scaleX),
        );
      }
      assert.deepEqual(
        animalPose(kind, false, frame / 4, true),
        animalPose(kind, false, 0, false),
      );
    }
  }
  assert.ok(animalPose("rabbit", true, 0.5, false).lift > 0);
});
test("DESIGN · loot and pickup effects use the gathered material sprite", () => {
  assert.equal(pickupSprite("branch"), "branch");
  assert.equal(pickupSprite("tree"), materialSprite.wood);
  assert.equal(pickupSprite("pebble"), materialSprite.pebble);
  assert.equal(pickupSprite("grass"), materialSprite.fiber);
  for (const src of ["plank", "hide", "leather", "ore"] as const)
    assert.equal(pickupSprite(src), materialSprite[src]);
});

test("DESIGN · starter materials and the installed saw have distinct painted assets", async () => {
  const { worksArt } = await import("./works.ts");
  for (const [key, expected] of Object.entries({
    tent: "hide-tent",
    "room-tent": "room-hide",
    "tent-1": "hide-pouch",
    "kit-sickle": "flint-sickle",
    "kit-hoe": "flint-hoe",
    "kit-fletcherKnife": "flint-knife",
    furnace: "clay-furnace",
    handcart: "wood-handcart",
    wheel: "wood-wheel",
    bench: "split-bench",
  })) {
    assert.equal(paintedName(roomArt(key)), expected);
    assert.ok(files.has(expected + ".webp"));
  }
  const bench = site("bench", 0, 0);
  bench.level = 3;
  assert.equal(paintedName(worksArt(bench)), "split-bench");
  bench.bronzeSaw = true;
  assert.equal(paintedName(worksArt(bench)), "bronze-bench");
  assert.ok(files.has("bronze-bench.webp"));
});
