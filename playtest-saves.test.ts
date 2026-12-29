import { strict as assert } from "node:assert";
import test from "node:test";
import { bagTotal, materials } from "./inventory.ts";
import { activeKey, decodeRun, encodeRun, preset, protectActive, refusedKey } from "./playtest.ts";

// Adding the rack crossbar made every earlier playtest unreadable.
test("a playtest saved before an item existed still loads, whichever item it is", () => {
  const saved = encodeRun(preset("town"));
  for (const k of materials) {
    const run = JSON.parse(saved);
    let absent = true;
    for (const p of run.world.players) {
      if (bagTotal(p, k) || p.storage[k]) absent = false;
      else {
        delete p[k];
        delete p.storage[k];
      }
    }
    if (!absent) continue;
    const p = decodeRun(JSON.stringify(run)).world.players[0];
    assert.deepEqual([p[k], p.storage[k]], [0, 0], k);
  }
});

function store(entries: Record<string, string>, full = false) {
  return {
    entries,
    getItem: (k: string) => entries[k] ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw Error("full");
      entries[k] = v;
    },
  };
}

test("an unreadable active test is set aside before anything is saved over it", () => {
  const good = store({ [activeKey]: encodeRun(preset("town")) });
  assert.equal(protectActive(good), false);
  assert.deepEqual(Object.keys(good.entries), [activeKey]);
  assert.equal(protectActive(store({})), false);

  const bad = store({ [activeKey]: "first" });
  assert.equal(protectActive(bad), true);
  assert.equal(protectActive(bad), true);
  bad.entries[activeKey] = "second";
  assert.equal(protectActive(bad), true);
  assert.deepEqual(bad.entries, { [activeKey]: "second", [refusedKey]: "first", [refusedKey + ".2"]: "second" });

  assert.throws(() => protectActive(store({ [activeKey]: "only copy" }, true)), /full/);
});
