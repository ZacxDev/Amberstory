import test from "node:test";
import assert from "node:assert/strict";
import {
  world,
  command,
  site,
  tick,
  travel,
  doors,
  exits,
  covered,
  restoreWorld,
  type World,
  type Player,
} from "./world.ts";
import { withTools } from "./tool-fixture.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { joinTown } from "./multiplayer.ts";
import {
  pathsFor,
  pathCenter,
  pathId,
  pathBonus,
  signPosition,
} from "./paths.ts";
import { onLand } from "./terrain.ts";
import { regions, route, nextExit } from "./geography.ts";
import { destination } from "./movement.ts";
import {
  aiStall,
  bridgeSite,
  bridgeOpen,
  damagePublic,
  publicPlacement,
  publicTargets,
  tickPublicWorks,
  type PublicKind,
  type PublicSite,
} from "./public-works.ts";
function stock(p: Player) {
  p.customized = true;
  withTools(p);
  Object.assign(p, { wood: 40, stone: 30, plank: 10, fiber: 10, food: 8 });
}
function plan(w: World, p: Player, kind: PublicKind) {
  if (kind === "bridge") Object.assign(p, bridgeSite);
  else {
    const spots = [];
    for (let y = -430; y < 300; y += 55)
      for (let x = -710; x < 740; x += 70) spots.push({ x, y });
    const at = spots.find((pt) => !publicPlacement(w, p, kind, pt));
    assert.ok(at, kind + " in " + p.zone);
    Object.assign(p, at);
  }
  command(w, p, { op: "publicBuild", x: p.x, y: p.y, key: kind });
  const s = w.publicWorks.sites.at(-1)!;
  assert.equal(s.kind, kind, p.notice);
  return s;
}
function complete(w: World, p: Player, s: PublicSite) {
  for (let n = 0; n < 65 && !s.built; n++) {
    w.t = Math.max(w.t, p.cool);
    command(w, p, { op: "publicWork", i: s.id });
  }
  assert.ok(s.built, p.notice);
  assert.equal(s.hp, s.maxHP);
}
test("bridge closes both ways, staged contributions survive checkpoints, deck and exit close on collapse", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  stock(p);
  travel(p, "Crossroads");
  assert.equal(w.publicWorks.sites.length, 0);
  assert.ok(
    Object.values(pathsFor(w, p.zone)).every((type) => type === "dirt"),
  );
  assert.deepEqual(route("Crossroads", "Willowfen", undefined, w), [
    "Crossroads",
    "Outskirts",
    "town",
    "Willowfen",
  ]);
  assert.equal(nextExit("Willowfen", "Crossroads", w), "Home");
  const bridge = plan(w, p, "bridge");
  assert.equal(destination(p, 45, 617, w).y, onLand(45, 617).y);
  p.stone = 5;
  command(w, p, { op: "publicWork", i: bridge.id });
  assert.equal(bridge.paid.stone, 5);
  assert.equal(p.stone, 0);
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0],
    s = saved.publicWorks.sites[0];
  assert.equal(s.paid.stone, 5);
  saved.t = 200;
  const bot = saved.players[1];
  const old = bot.stone + bot.storage.stone;
  tickPublicWorks(saved);
  assert.equal(s.paid.stone, 6);
  assert.equal(bot.stone + bot.storage.stone, old - 1);
  const helper = joinTown(saved, 2);
  stock(helper);
  travel(helper, q.zone, 45, 314);
  complete(saved, helper, s);
  assert.ok(s.contributions[0] && s.contributions[1] && s.contributions[2]);
  assert.ok(bridgeOpen(saved));
  assert.equal(pathsFor(saved, q.zone)[pathId(45, 490)], "boardwalk");
  assert.equal(nextExit("Willowfen", "Crossroads", saved), "Crossroads");
  Object.assign(q, { x: -540, y: -110 });
  const door = doors(q, saved).find((d) => d.kind === "Willowfen")!;
  assert.equal(door.y, 617);
  command(saved, q, { op: "go", key: door.kind, x: door.x, y: door.y });
  let crossed = false;
  for (let n = 0; n < 360 && q.zone === "Crossroads"; n++) {
    tick(saved);
    if (q.y > 480) crossed = true;
  }
  assert.ok(crossed);
  assert.equal(q.zone, "Willowfen");
  const exit = doors(q, saved).find((d) => d.kind === "Crossroads")!;
  command(saved, q, { op: "go", key: exit.kind, x: exit.x, y: exit.y });
  for (let n = 0; n < 100 && q.zone === "Willowfen"; n++) tick(saved);
  assert.equal(q.zone, "Crossroads");
  assert.ok(q.y > 500);
  damagePublic(saved, s, 999);
  assert.ok(s.rubble && !s.built && !bridgeOpen(saved));
  assert.equal(pathsFor(saved, q.zone)[pathId(45, 490)], undefined);
  assert.ok(q.y <= onLand(q.x, q.y).y);
  stock(helper);
  complete(saved, helper, s);
  assert.ok(!s.rubble && bridgeOpen(saved));
});
test("all regions accept private construction; other settlements and occupied cells remain protected", () => {
  const w = world(6, true),
    p = w.players[0],
    guest = joinTown(w, 2);
  stock(p);
  stock(guest);
  for (const zone of regions) {
    travel(p, zone === "town" ? p.name : zone);
    const s = plan(w, p, "camp");
    assert.ok(publicPlacement(w, p, "lamp", s));
    travel(guest, p.zone, p.x, p.y);
    command(w, guest, { op: "publicWork", i: s.id });
    assert.deepEqual(s.paid, {});
    complete(w, p, s);
    guest.rest = 10;
    command(w, guest, { op: "publicUse", i: s.id });
    assert.equal(guest.rest, 10);
    assert.ok(publicPlacement(w, p, "camp", exits[zone][0]));
    assert.ok(publicPlacement(w, p, "storage", { x: 0, y: 499 }));
    stock(p);
  }
  travel(guest, p.name);
  assert.ok(publicPlacement(w, guest, "stall", { x: -600, y: 0 }));
  assert.ok(publicPlacement(w, guest, "lamp", { x: 0, y: 0 }));
});
test("private sheds transfer physical supplies once; damage, rubble and rebuilding preserve stores", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  stock(p);
  travel(p, "Crossroads");
  const s = plan(w, p, "storage");
  complete(w, p, s);
  p.branch = 5;
  command(w, p, { op: "publicStore", i: s.id, key: "branch" });
  assert.equal(p.branch, 0);
  assert.equal(s.stock.branch, 5);
  damagePublic(w, s, 30);
  w.t += 20;
  const before = p.wood;
  command(w, p, { op: "publicRepair", i: s.id });
  assert.equal(p.wood, before - 3);
  assert.equal(s.hp, s.maxHP);
  damagePublic(w, s, s.hp);
  command(w, p, { op: "publicTake", i: s.id, key: "branch" });
  assert.equal(p.branch, 0);
  const copy = decodeRun(encodeRun(run)).world,
    b = copy.publicWorks.sites[0],
    q = copy.players[0];
  complete(copy, q, b);
  command(copy, q, { op: "publicTake", i: b.id, key: "branch" });
  command(copy, q, { op: "publicTake", i: b.id, key: "branch" });
  assert.equal(q.branch, 5);
  assert.equal(b.stock.branch, undefined);
  s.stock.branch = -1;
  assert.throws(() => decodeRun(encodeRun(run)), /regional construction/);
});
test("regional roads can be paved by another town, never erased or refunded, and cover spent resources", () => {
  const w = world(1, true),
    p = w.players[0],
    q = joinTown(w, 2);
  for (const hero of [p, q]) {
    travel(hero, "Crossroads");
    hero.buildings.push(site("bench", 0, 10));
    hero.stone = 4;
  }
  const id = pathId(0, 34);
  const commandPath = (key: string) =>
    command(w, q, { op: "path", key, cells: [id] });
  commandPath("cobble");
  assert.equal(q.stone, 2);
  commandPath("dirt");
  commandPath("erase");
  commandPath("undo");
  assert.equal(q.stone, 2);
  assert.equal(pathBonus(pathsFor(w, p.zone), pathCenter(id), true), 1.6);
  const tree = w.nodes.find(
    (n) =>
      n.zone === p.zone &&
      n.kind === "tree" &&
      Math.abs(n.x) < 700 &&
      Math.abs(n.y) < 230,
  )!;
  const cell = pathId(tree.x, tree.y);
  const road = () => command(w, p, { op: "path", key: "dirt", cells: [cell] });
  road();
  assert.equal(pathsFor(w, q.zone)[cell], undefined);
  tree.ready = 1;
  road();
  assert.equal(pathsFor(w, q.zone)[cell], "dirt", p.notice);
  assert.equal(covered(w, tree), true);
  tick(w);
  assert.equal(tree.ready, 1);
  assert.ok(publicPlacement(w, p, "storage", pathCenter(id)));
});
test("AI stalls spend their own stock and offline private property is protected", () => {
  const w = world(5, true),
    p = w.players[0],
    bot = w.players[1];
  const start = bot.wood + bot.storage.wood;
  for (let i = 0; i < 22; i++) aiStall(w, bot, "Crossroads");
  assert.equal(w.publicWorks.sites.length, 1);
  assert.ok(w.publicWorks.sites[0].built);
  assert.equal(bot.wood + bot.storage.wood, start - 8);
  stock(p);
  travel(p, "Crossroads");
  const s = plan(w, p, "guard");
  complete(w, p, s);
  assert.ok(publicTargets(w, p.zone).includes(s));
  p.offline = true;
  assert.ok(!publicTargets(w, p.zone).includes(s));
});
test("the grass signs remain beside the roads and migrating a tree preserves its index and work", () => {
  const w = world(109, true);
  for (const zone of regions.filter((z) => z !== "town")) {
    for (const e of exits[zone]) {
      const grass = signPosition(w, zone, e);
      assert.equal(pathsFor(w, zone)[pathId(grass.x, grass.y)], undefined);
      assert.ok(
        !w.nodes.some(
          (n) =>
            n.zone === zone &&
            n.kind === "tree" &&
            Math.abs(n.x - grass.x) < 66 &&
            n.y >= grass.y - 36 &&
            n.y <= grass.y + (n.height ?? 108),
        ),
        zone + " to " + e.kind,
      );
    }
  }
  const i = w.nodes.findIndex(
    (n) => n.zone === "Crossroads" && n.kind === "tree",
  );
  const spot = signPosition(w, "Crossroads", exits.Crossroads[0]);
  Object.assign(w.nodes[i], spot, { hits: 2, ready: 770 });
  Reflect.deleteProperty(w, "publicWorks");
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.equal(saved.nodes[i].hits, 2);
  assert.equal(saved.nodes[i].ready, 770);
  assert.notEqual(
    saved.nodes[i].x + "," + saved.nodes[i].y,
    spot.x + "," + spot.y,
  );
});
