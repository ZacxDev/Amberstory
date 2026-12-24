import test from "node:test";
import assert from "node:assert/strict";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { dayTicks } from "./clock.ts";
import { restingPlaces } from "./residents.ts";
import { nearResident } from "./exchanges.ts";
import { tick } from "./world.ts";

test("Fern rests on the second bedroll, stays through reload and leaves at dawn", () => {
  const run = preset("sleeping");
  for (let i = 0; i < 600; i++) tick(run.world);
  const w = decodeRun(encodeRun(run)).world,
    p = w.players[0];
  const tent = p.buildings.find((b) => b.uid === p.roomId)!;
  const fern = p.residents[0];
  assert.equal(fern.status, "Resting");
  const [spot] = restingPlaces(p, tent);
  assert.equal(spot.resident, fern);
  assert.equal(spot.x, tent.placed!.filter((f) => f.index === 0)[1].x);
  assert.equal(nearResident(p, fern), true);
  const other = { ...tent, uid: p.nextSite++ };
  p.buildings.push(other);
  p.roomId = other.uid;
  assert.deepEqual(restingPlaces(p, other), []);
  assert.equal(nearResident(p, fern), false);
  p.roomId = tent.uid!;
  w.t = dayTicks - 1;
  for (let i = 0; i < 5; i++) tick(w);
  assert.deepEqual(restingPlaces(p, tent), []);
});

test("A shared cottage keeps each person's sleeping place when a housemate is away", () => {
  const p = preset("town").world.players[0],
    house = p.buildings.find((b) => b.kind === "house")!;
  const household = p.residents.filter((r) => r.home === house.uid);
  assert.ok(household.length > 2);
  for (const r of household) r.status = "Resting";
  const spots = restingPlaces(p, house);
  assert.equal(
    new Set(spots.map((s) => s.x + "," + s.y)).size,
    household.length,
  );
  household[0].status = "Going home";
  assert.deepEqual(restingPlaces(p, house), spots.slice(1));
});
