import assert from "node:assert/strict";
import test from "node:test";
import { world, command, tick, site } from "./world.ts";
import { drain } from "./feedback.ts";
import { itemsList, isTool, catalog } from "./equipment.ts";
import { gearStack } from "./treasure.ts";
import { rollGear } from "./gear.ts";
import { openContainer, syncStorage } from "./storage.ts";
import { ensureResidents } from "./residents.ts";
import { isHaftWeapon } from "./weapons.ts";

test("Each successful equipment change emits one private sound event and rejected changes stay silent", () => {
  const w = world(10, true),
    p = w.players[0];
  p.customized = true;
  for (const id of itemsList) {
    p.bag[0] = isHaftWeapon(id)
      ? gearStack(rollGear(p, 1, "common", "Test", { id }))
      : {
          id,
          amount: 1,
          ...(isTool(id) ? { tool: { hp: 10, reinforced: false } } : {}),
        };
    command(w, p, { op: "equip", key: id, i: 1 });
    assert.equal(drain(w).length, 0);
    command(w, p, { op: "equip", key: id, i: 0 });
    assert.equal(p.equipped[catalog[id].slot], id);
    for (const removing of [false, true]) {
      if (removing) command(w, p, { op: "unequip", key: id, x: 1 });
      assert.deepEqual(
        drain(w).filter((e) => e.type === "equip"),
        [
          {
            type: "equip",
            item: id,
            removing,
            zone: p.zone,
            x: p.x,
            y: p.y,
            owner: p.id,
          },
        ],
      );
    }
    p.bag[1] = null;
  }
});

test("A worn spare goes straight from a physical crate to a worker, preserving its condition", () => {
  const w = world(23, true),
    p = w.players[0];
  p.customized = true;
  p.workers = 1;
  p.buildings.push({ ...site("crate", p.x + 30, p.y), uid: 1 });
  ensureResidents(p);
  const r = p.residents[0];
  r.job = "wood";
  syncStorage(p);
  openContainer(w, p, 1, -1);
  const storage = p.openStorage;
  p.bag[0] = { id: "axe", amount: 1, tool: { hp: 47, reinforced: false } };
  command(w, p, { op: "stashItem", key: "axe", i: 0, x: 0 });
  assert.ok(p.bins[storage][0]?.stockKey);
  for (let i = 0; i < 20; i++) tick(w);
  assert.equal(r.kit.tool?.id, "axe");
  assert.equal(r.kit.tool && "tool" in r.kit.tool && r.kit.tool.tool?.hp, 47);
  assert.equal(p.gearChest.length, 0);
  assert.equal(p.bins[storage][0], null);
  assert.equal(p.bag[0], null);
});
