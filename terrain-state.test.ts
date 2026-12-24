import test from "node:test";
import assert from "node:assert/strict";
import { restoreWorld, world } from "./world.ts";
import { terrainAt, terrainCell } from "./terrain.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { joinTown } from "./multiplayer.ts";
import { copyCampaign } from "./world-service.ts";

test("terrain uses a persistent independent seed and one copy of the local edits", () => {
  const run = preset("riverbank"),
    w = run.world,
    p = w.players[0];
  const id = terrainCell(0, 0);
  w.terrain.edits[p.name] = { [id]: { height: 3, surface: "mud" } };
  w.seed = 17;
  const saved = encodeRun(run),
    q = decodeRun(saved).world;
  assert.equal(q.terrain.seed, 5174);
  assert.equal(q.seed, 17);
  assert.ok(q.players.every((a) => a.terrain === q.terrain));
  assert.equal(JSON.parse(saved).world.players[0].terrain, undefined);
  assert.equal(terrainAt(p.name, 0, 0, q.terrain).surface, "mud");
  assert.equal(terrainAt(q.players[1].name, 0, 0, q.terrain).surface, "grass");
  const hosted = copyCampaign(JSON.parse(JSON.stringify(q)));
  assert.deepEqual(hosted.terrain, w.terrain);
  assert.equal(joinTown(hosted, 2).terrain, hosted.terrain);
  assert.deepEqual(
    restoreWorld(JSON.parse(JSON.stringify(hosted))).terrain,
    w.terrain,
  );
});

test("legacy campaigns recover stable terrain and a depleted nodule stays depleted", () => {
  const original = world(77, true);
  const i = original.nodes.findIndex((n) => n.kind === "flintStone");
  Object.assign(original.nodes[i], { x: -60, y: -45, hits: 1, ready: 900 });
  const raw = JSON.parse(JSON.stringify(original));
  delete raw.terrain;
  delete raw.seed;
  const a = restoreWorld(structuredClone(raw)),
    b = restoreWorld(structuredClone(raw));
  assert.deepEqual(a.terrain, b.terrain);
  assert.deepEqual(a.nodes[i], b.nodes[i]);
  assert.ok(a.nodes[i].ready);
  const { zone, x, y } = a.nodes[i];
  assert.ok(terrainAt(zone, x, y, a.terrain).flint);
  assert.deepEqual(
    restoreWorld(JSON.parse(JSON.stringify(a))).nodes[i],
    a.nodes[i],
  );
});

test("invalid saved terrain never enters the simulation", () => {
  const save = JSON.parse(encodeRun(preset("fresh")));
  save.world.terrain.edits.Amberfall = { 0: { surface: "ocean" } };
  assert.throws(() => decodeRun(JSON.stringify(save)), /terrain/i);
  assert.throws(() => restoreWorld(save.world), /terrain/i);
});
