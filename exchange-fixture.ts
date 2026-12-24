import assert from "node:assert/strict";
import { command, type World } from "./world.ts";
import { stationAddress, stackKey } from "./exchanges.ts";
import { isMaterial, type Stack } from "./inventory.ts";
import { awaitingPickup } from "./craft-site.ts";
export function collect(w: World, id: Stack["id"]) {
  const p = w.players[0],
    b = awaitingPickup(p, id);
  assert.ok(b, "Expected " + id + " at its workstation");
  const i = b.finished!.findIndex((s) => s?.id === id);
  const s = b.finished![i]!;
  const n = isMaterial(id) ? p[id] + s.amount : 0;
  command(w, p, {
    op: "collectCraft",
    key: stackKey(s),
    i,
    x: -1,
    y: stationAddress(p, b),
  });
  assert.equal(b.finished![i], null);
  if (isMaterial(id)) assert.equal(p[id], n);
  else
    assert.ok(
      p.bag.some((item) => item?.id === id && item.gear?.uid === s.gear?.uid),
    );
}
