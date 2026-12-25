import assert from "node:assert/strict";
import test from "node:test";
import {
  world,
  command,
  tick,
  dist,
  mob,
  hitMob,
  restoreWorld,
  type World,
  type Player,
} from "./world.ts";
import { dayTicks, daylightTicks } from "./clock.ts";
import { nightTick, nightTurn, nocturnal } from "./night.ts";
import { ensureCrossing } from "./regional.ts";
import { joinTown, setPresence } from "./multiplayer.ts";
import {
  lightingCommand,
  placementReason,
  lightSources,
  lightCoverage,
  isLit,
  spawnPressure,
  nightFuel,
  lampWork,
} from "./lighting.ts";
import { ensureResidents } from "./residents.ts";
import { grantSpear } from "./armory.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { regionalDefense, validStolen } from "./regional-defense.ts";
import { type PublicSite } from "./public-works.ts";
import { trails, bridgeSite, bridgeOpen } from "./geography.ts";
import { stallFor } from "./commerce.ts";
import { gearStack } from "./treasure.ts";
import { rollGear } from "./gear.ts";
import { bounds } from "./terrain.ts";

const dusk = dayTicks + daylightTicks;
function site(
  w: World,
  kind: "bridge" | "stall" | "lamp" | "camp",
  x = 0,
  y = 0,
) {
  const hp = { bridge: 240, stall: 80, lamp: 40, camp: 60 }[kind];
  const s: PublicSite = {
    id: w.publicWorks.next++,
    x,
    y,
    owner: 0,
    kind,
    hp,
    maxHP: hp,
    zone: "Crossroads",
    rubble: false,
    built: true,
    stage: kind === "bridge" ? 3 : 1,
    progress: 0,
    stock: {},
    paid: {},
    contributions: {},
  };
  w.publicWorks.sites.push(s);
  return s;
}
function intruder(w: World, x = 0, y = 0) {
  const m = mob("Crossroads", "slime", x, y, 2);
  m.species = "duskrat";
  m.expires = dayTicks * 2;
  w.mobs.push(m);
  return m;
}
function stock() {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0],
    s = site(w, "stall");
  w.t = dusk;
  Object.assign(p, { zone: s.zone, x: s.x, y: s.y });
  const item = gearStack(rollGear(p, 3, "rare", "Test", { id: "workGloves" }));
  p.bag = [structuredClone(item)];
  command(w, p, { op: "stallList", i: s.id, key: item.gear!.uid, x: 0, y: 25 });
  assert.equal(stallFor(w, s.id)?.listings.length, 1);
  p.zone = p.name;
  return { run, w, p, s, item };
}

test("Crossing has one finite day pack away from exits, survives migration and never rebuilds a den", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  p.zone = "Crossroads";
  ensureCrossing(w);
  const pack = w.mobs.filter((m) => m.zone === p.zone);
  assert.equal(pack.length, 5);
  for (const m of pack) {
    assert.ok(!nocturnal(m) && m.den === undefined);
    assert.ok(trails.Crossroads.every((a) => dist(a, m) > 210));
    assert.ok(dist({ x: -145, y: 72 }, m) > 220);
    hitMob(w, m, 999, p);
  }
  const copy = decodeRun(encodeRun(run)).world;
  copy.t = dayTicks * 6;
  tick(copy);
  assert.ok(!copy.mobs.some((m) => m.zone === p.zone));
  const data = JSON.parse(JSON.stringify(copy));
  delete data.habitats.crossingSeeded;
  const old = restoreWorld(data);
  ensureCrossing(old);
  ensureCrossing(old);
  assert.equal(old.mobs.filter((m) => m.zone === p.zone).length, 5);
});
test("occupied outdoor areas draw local night visitors, including AI towns and King’s Crossing", () => {
  const w = world(12, true),
    p = w.players[0],
    ai = w.players[1];
  w.t = daylightTicks;
  nightTick(w, true);
  assert.ok(!w.mobs.some((m) => nocturnal(m)));
  assert.equal(ai.residents.filter((r) => r.militia && r.kit.weapon).length, 2);
  w.t = dusk;
  nightTick(w, true);
  assert.ok(w.mobs.some((m) => m.zone === ai.name && nocturnal(m)));
  for (const zone of [
    "Outskirts",
    "Willowfen",
    "Ridge",
    "Deepwood",
    "Crossroads",
  ]) {
    Object.assign(p, { zone, x: 0, y: 0 });
    nightTick(w, true);
    const m = w.mobs.find((m) => m.zone === zone && nocturnal(m))!;
    assert.ok(m, zone);
    assert.ok(dist(p, m) >= 195 && !isLit(w, zone, m));
  }
  assert.equal(ai.residents.filter((r) => r.militia && r.kit.weapon).length, 2);
});
test("coverage bands bound pressure, and the 5% residual arrives only beyond lit ground", () => {
  assert.deepEqual(
    [0, 24, 25, 49, 50, 74, 75, 99, 100].map(spawnPressure),
    [100, 100, 70, 70, 40, 40, 20, 20, 5],
  );
  const w = world(54, true),
    p = w.players[0];
  for (const x of [-400, 0, 400])
    for (const y of [-205, 125, 295])
      p.lighting.fixtures.push({
        uid: p.lighting.next++,
        kind: "moonlamp",
        x,
        y,
        fuel: 0,
      });
  assert.equal(lightCoverage(w, p), 100);
  let arrivals = 0;
  for (let d = 1; d <= 100; d++) {
    w.t = d * dayTicks + daylightTicks;
    w.mobs = [];
    nightTick(w);
    for (const m of w.mobs.filter((m) => m.zone === p.name)) {
      assert.ok(!isLit(w, p.name, m));
      assert.ok(
        m.y === bounds.north || m.x === bounds.west || m.x === bounds.east,
      );
      arrivals++;
    }
  }
  assert.equal(arrivals, 5);
});
test("shared lighting uses the carried supplies and zone, never home fuel or a remote Lamplighter", () => {
  const run = preset("priorities"),
    w = run.world,
    p = w.players[0];
  w.t = dusk;
  const wood = p.storage.wood;
  const at = { x: -490, y: -245 };
  const plan = { op: "placeLight", key: "campfire", ...at };
  p.zone = "Crossroads";
  p.wood = p.stone = 0;
  lightingCommand(w, p, plan);
  assert.equal(p.lighting.fixtures.length, 0);
  p.wood = 3;
  p.stone = 1;
  assert.equal(placementReason(w, p, "campfire", at), "");
  command(w, p, plan);
  const f = p.lighting.fixtures[0];
  assert.equal(f.zone, p.zone);
  assert.equal(p.storage.wood, wood);
  assert.equal(p.wood, 1);
  assert.ok(isLit(w, p.zone, at));
  assert.equal(isLit(w, p.name, at), false);
  f.fuel = 0;
  assert.equal(lampWork(p, p.residents[0], w.t), undefined);
  p.zone = p.name;
  command(w, p, { op: "refuelLight", i: f.uid });
  assert.equal(f.fuel, 0);
  p.zone = "Crossroads";
  command(w, p, { op: "refuelLight", i: f.uid });
  assert.equal(f.fuel, nightFuel);
  const copy = decodeRun(encodeRun(run)).world;
  assert.ok(isLit(copy, p.zone, at));
  const guest = joinTown(w, 2);
  guest.zone = p.zone;
  guest.wood = 2;
  guest.stone = 1;
  command(w, guest, plan);
  assert.equal(guest.lighting.fixtures.length, 0);
  const lamp = site(copy, "lamp", 390, 0);
  assert.ok(isLit(copy, p.zone, lamp));
  lamp.hp = 0;
  lamp.rubble = true;
  lamp.built = false;
  assert.ok(!isLit(copy, p.zone, lamp));
});
test("night theft follows an exact physical listing through checkpoint and a different player's killing blow", () => {
  const { w, run, p, s, item } = stock();
  const m = intruder(w);
  nightTurn(w, m);
  assert.equal(stallFor(w, s.id)!.listings.length, 0);
  assert.deepEqual(m.stolen?.stack, item);
  assert.equal(m.stolen?.owner, p.id);
  const malformed = JSON.parse(encodeRun(run));
  malformed.world.mobs.at(-1).stolen.owner = 712;
  assert.throws(() => decodeRun(JSON.stringify(malformed)));
  const copy = decodeRun(encodeRun(run)).world,
    thief = copy.mobs.find((m) => m.stolen)!;
  const other = joinTown(copy, 2);
  other.zone = s.zone;
  hitMob(copy, thief, 999, other);
  const drops = copy.drops.filter(
    (d) => d.kind === "gear" && d.gear?.uid === item.gear!.uid,
  );
  assert.equal(drops.length, 1);
  assert.equal(drops[0].owner, p.id);
  assert.equal(drops[0].kind, "gear");
  assert.deepEqual(drops[0].gear, item.gear);
  assert.ok(validStolen(copy));
});
test("bridge damage is physical, cooldown-bound, and stops at dawn", () => {
  const w = world(33, true),
    s = site(w, "bridge", bridgeSite.x, bridgeSite.y);
  w.t = dusk;
  const m = intruder(w, s.x, s.y);
  assert.ok(bridgeOpen(w));
  nightTurn(w, m);
  nightTurn(w, m);
  assert.equal(s.hp, 235);
  w.t = m.cd;
  s.hp = 5;
  nightTurn(w, m);
  assert.equal(s.rubble, true);
  assert.ok(!bridgeOpen(w));
  const c = site(w, "camp", s.x, s.y);
  w.t = 2 * dayTicks;
  nightTurn(w, m);
  assert.equal(c.hp, c.maxHP);
});
test("a disconnected owner is protected unless trading offline or already under attack", () => {
  for (const mode of ["safe", "opt-in", "engaged"]) {
    const { w, p, s } = stock(),
      q = joinTown(w, 2);
    const m = intruder(w, 250, 0);
    if (mode === "opt-in") stallFor(w, s.id)!.offline = true;
    if (mode === "engaged") nightTurn(w, m);
    setPresence(w, new Set([q.id]));
    assert.ok(p.offline);
    m.x = m.y = 0;
    nightTurn(w, m, new Set([q.id]));
    assert.equal(!!m.stolen, mode !== "safe", mode);
  }
});
test("another settlement's posted guard intercepts, spends weapon wear and protects a merchant", () => {
  const { w, s } = stock(),
    p = joinTown(w, 2);
  p.workers = 1;
  ensureResidents(p);
  const r = p.residents[0];
  r.job = "guard";
  grantSpear(p, r);
  Object.assign(r, {
    x: 25,
    y: 0,
    escort: { zone: s.zone, protectedUntil: 0 },
    assignment: { site: s.id, role: "guard", arrived: true },
  });
  const m = intruder(w);
  const weapon = r.kit.weapon!;
  assert.ok("hp" in weapon);
  const life = weapon.hp;
  assert.ok(regionalDefense(w, p, r));
  assert.equal(weapon.hp, life - 1);
  assert.ok(m.hp < 35);
  nightTurn(w, m);
  assert.ok(m.threat);
  assert.equal(m.stolen, undefined);
});
