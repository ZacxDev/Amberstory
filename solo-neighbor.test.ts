import assert from "node:assert/strict";
import test from "node:test";
import {
  addSoloNeighbor,
  command,
  restoreWorld,
  site,
  tick,
  world,
} from "./world.ts";
import { dayTicks } from "./clock.ts";
import { forHosting, joinTown } from "./multiplayer.ts";
import { copyCampaign } from "./world-service.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { missingDefense } from "./raids.ts";

function solo() {
  const w = world(5174, true);
  w.players[0].customized = true;
  addSoloNeighbor(w, true);
  return w;
}

test("solo diplomacy keeps trade, gifts, hostility and defenses independent", () => {
  const w = solo(),
    [p, willow, briar] = w.players;
  assert.equal(briar.name, "Briar Glen");
  assert.equal(briar.bot, true);
  assert.equal(briar.terrain, w.terrain);
  assert.equal(missingDefense(briar), "");
  assert.equal(missingDefense(willow), "");
  p.food = 15;
  p.gold = 20;
  const wood = briar.storage.wood;
  command(w, p, { op: "trade", i: 2 });
  assert.equal(briar.storage.wood, wood - 10);
  assert.equal(p.wood, 10);
  assert.equal(briar.relations[0], 5);
  command(w, p, { op: "gift", i: 1 });
  command(w, p, { op: "attack", i: 2 });
  assert.deepEqual(p.relations.slice(1, 3), [20, -30]);
  assert.equal(briar.relations[0], -30);
  assert.equal(willow.relations[0], 20);
  assert.equal(p.food, 0);
  assert.equal(briar.raidAt, 400);
  assert.equal(willow.raidAt, 0);
  for (let n = 0; n < 1600 && !briar.defenses; n++) tick(w);
  assert.equal(briar.defenses, 1);
  assert.equal(willow.defenses, 0);
  const restored = restoreWorld(JSON.parse(JSON.stringify(w)));
  addSoloNeighbor(restored);
  assert.equal(restored.players[2].defenses, 1);
  assert.deepEqual(restored.players[0].relations.slice(1, 3), [20, -30]);
});

test("solo bots only launch raids against hostile towns and respect active pacts", () => {
  const w = solo(),
    [p, willow, briar] = w.players;
  p.buildings.push(
    site("house", 0, 0),
    site("forge", 125, 0),
    site("tower", 0, -100),
  );
  p.defenses = 1;
  tick(w);
  const stock = briar.food+briar.storage.food;
  willow.relations[0] = p.relations[1] = 20;
  command(w, willow, { op: "attack", i: 0 });
  command(w, briar, { op: "attack", i: 0 });
  assert.equal(p.raidAt, 0);
  briar.relations[0] = p.relations[2] = -30;
  p.pacts[2] = briar.pacts[0] = dayTicks;
  command(w, briar, { op: "attack", i: 0 });
  assert.equal(p.raidAt, 0);
  w.t = 1199;
  tick(w);
  assert.equal(briar.food, 15);
  assert.equal(briar.workers, 1);
  w.t = dayTicks - 1;
  tick(w);
  assert.equal(p.attacker, briar.name);
  assert.equal(p.raidAt, dayTicks + 400);
  assert.equal(briar.food+briar.storage.food,stock-15);
});

test("two-town imports keep existing players intact and playtest checkpoints stay separate", () => {
  const w = world(2, true);
  w.players[1].gold = 88;
  w.players[1].relations[0] = w.players[0].relations[1] = 15;
  const legacy = restoreWorld(JSON.parse(JSON.stringify(w)));
  const before = JSON.stringify(legacy.players);
  addSoloNeighbor(legacy);
  assert.equal(JSON.stringify(legacy.players.slice(0, 2)), before);
  assert.equal(legacy.players.length, 3);
  legacy.players[2].storage.wood = 1;
  addSoloNeighbor(legacy);
  assert.equal(legacy.players[2].storage.wood, 1);
  const run = preset("fresh");
  assert.equal(decodeRun(encodeRun(run)).world.players.length, 2);
});

test("hosting a solo copy releases Briar Glen's seat without transferring its town or diplomacy", () => {
  const w = solo(),
    [p, , briar] = w.players;
  p.food = 15;
  command(w, p, { op: "attack", i: 2 });
  for (let n = 0; n < 410; n++) tick(w);
  assert.ok(w.mobs.some((m) => m.zone === briar.name));
  const before = JSON.stringify(w);
  for (const source of [w, forHosting(w)]) {
    const room = copyCampaign(JSON.parse(JSON.stringify(source)));
    addSoloNeighbor(room);
    assert.equal(room.players.length, 2);
    assert.equal(room.players[0].relations[2], 0);
    assert.ok(room.mobs.every((m) => m.zone !== briar.name));
    const guest = joinTown(room, 2);
    assert.equal(guest.bot, false);
    assert.equal(guest.buildings.length, 0);
  }
  assert.equal(JSON.stringify(w), before);
});
