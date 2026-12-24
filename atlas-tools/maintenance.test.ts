import test from "node:test";
import assert from "node:assert/strict";
import { preset } from "../playtest.ts";
import { maintenance } from "./maintenance.ts";
import { addSoloNeighbor } from "../world.ts";
import { exerciseDiplomacy } from "./diplomacy.ts";
import { mend } from "../night-damage.ts";

test("a serviceable replacement counts once even after the tool slot clears", () => {
  const w = preset("town").world,
    p = w.players[0],
    r = p.residents[0],
    b = p.buildings[0];
  const original = { id: "basket", hp: 1, uid: "test", locked: false } as const;
  r.kit.tool = { ...original };
  b.raidDamage = 40;
  const observe = maintenance(p);
  r.kit.tool.hp = 0;
  delete r.kit.tool;
  assert.equal(observe().breaks, 1);
  assert.equal(observe().breaks, 0);
  r.kit.tool = { ...original, uid: "issued" };
  assert.equal(observe().replacements, 1);
  r.kit.tool.hp = 10;
  mend(w, p, b);
  assert.deepEqual(observe(), {
    breaks: 0,
    replacements: 0,
    toolRepairs: 1,
    buildingRepairs: 1,
  });
  assert.deepEqual(observe(), {
    breaks: 0,
    replacements: 0,
    toolRepairs: 0,
    buildingRepairs: 0,
  });
});
test("replaying diplomacy does not spend a second gift or send a second raid", () => {
  const w = preset("town").world,
    p = w.players[0];
  addSoloNeighbor(w, true);
  exerciseDiplomacy(w);
  assert.deepEqual(p.relations.slice(1, 3), [20, -30]);
  const stock = [p.gold, p.storage.food];
  exerciseDiplomacy(w);
  assert.deepEqual([p.gold, p.storage.food], stock);
});
