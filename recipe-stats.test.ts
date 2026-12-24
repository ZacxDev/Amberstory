import test from "node:test";
import assert from "node:assert/strict";
import { preset, encodeRun } from "./playtest.ts";
import { recipeStats } from "./recipe-stats.ts";
import { smithRecipes } from "./smith-patterns.ts";
import { forgeItems, rollGear, craftedGear, gearStats } from "./gear.ts";
import { kitRecipes } from "./armory.ts";
import { weaponDamage } from "./weapons.ts";

test("every equipment recipe can be inspected without changing RNG, item UIDs, discovery or inventory", () => {
  const run = preset("forge"),
    p = run.world.players[0],
    before = encodeRun(run);
  for (const key of [
    ...Object.keys(smithRecipes),
    ...forgeItems,
    "axe",
    "hammer",
    "pickaxe",
    "spear",
    "bow",
    ...Object.keys(kitRecipes).map((k) => "kit-" + k),
  ]) {
    const preview = recipeStats(p, key);
    assert.ok(preview?.name, key);
    assert.ok(preview.rows.length || preview.note, key);
    if ((forgeItems as readonly string[]).includes(key))
      assert.ok(preview.ranges.length > 3);
  }
  assert.equal(encodeRun(run), before);
});
test("crafted weapon preview compares equipped damage with the candidate at current proficiency", () => {
  const p = preset("artisans").world.players[0];
  const preview = (key: string) =>
    recipeStats(p, key)!.rows.find((r) => r.label === "Damage with skill")!;
  const value = preview("copperFlail");
  const flail = craftedGear(p, "flail", "copper");
  assert.equal(
    Number(value.now),
    Math.round(weaponDamage(p, "flail", gearStats(flail).damage)),
  );
  assert.equal(Number(value.old), Math.round(weaponDamage(p, "spear")));
  p.weaponXP.flail = 240;
  assert.ok(Number(preview("copperFlail").now) > Number(value.now));
});
test("forge preview lists guaranteed properties and possible modifier ranges without guessing its roll", () => {
  const p = preset("forge").world.players[0];
  const preview = recipeStats(p, "beret")!;
  assert.match(preview.note, /2–3/);
  assert.equal(preview.rows.find((r) => r.label === "Sockets")?.now, "1");
  const result = rollGear(p, 16, "rare", "Example", { id: "beret" });
  assert.equal(
    preview.rows.find((r) => r.label === "Luck")?.now,
    result.base.value + "%",
  );
  assert.equal(
    preview.rows.find((r) => r.label === "Durability")?.now,
    String(result.durability),
  );
});

test("the assembly comparison follows the chosen binding and salvaged head", () => {
  const p = preset("flint-axe").world.players[0];
  const read = (label:string) => recipeStats(p,"axe","sinewCord")!.rows.find(r=>r.label===label)!.now;
  assert.equal(read("Durability"),"130");
  assert.equal(read("Plank speed"),"110%");
  p.recoveredAxe = {head:{id:"axeHead",hp:35,max:160}};
  assert.equal(read("Durability"),"35");
  assert.equal(recipeStats(p,"axe")!.rows.find(r=>r.label==="Durability")!.now,"100");
});
