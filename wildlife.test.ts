import { withTools } from "./tool-fixture.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {
  world,
  tick,
  site,
  command,
  player,
  restoreWorld,
  type World,
} from "./world.ts";
import { drain } from "./feedback.ts";
import { load, maxStack } from "./inventory.ts";
function home() {
  const w = world(1),
    p = w.players[0];
  withTools(p, ["spear"]);
  w.players = [p];
  p.customized = true;
  const run = (steps: number) => {
    for (let n = 0; n < steps; n++) tick(w);
  };
  function approach(key: string) {
    command(w, p, { op: "go", key });
    for (let n = 0; n < 100 && p.focus; n++) tick(w);
  }
  return { w, p, run, approach };
}

test("boars are neutral until clicked, respond to attacks and leave collectible hides", () => {
  const { w, p, run, approach } = home(),
    b = w.boars[0];
  Object.assign(p, { x: b.x, y: b.y });
  run(40);
  command(w, p, { op: "use" });
  assert.equal(b.hp, 30);
  assert.equal(p.hp, 100);
  Object.assign(p, { x: 0, y: 65 });
  approach("boar-0");
  assert.equal(b.hp, 20);
  assert.equal(b.target, p.id);
  assert.equal(
    w.mobs.some((m) => m.zone === p.name),
    false,
  );
  run(15);
  assert.equal(p.hp, 94);
  command(w, p, { op: "use" });
  command(w, p, { op: "use" });
  assert.equal(b.hp, 10);
  run(9);
  command(w, p, { op: "use" });
  assert.equal(b.hp, 10, "the old nine-tick spear recovery is too soon");
  run(p.cool - w.t);
  command(w, p, { op: "use" });
  assert.equal(b.hp, 0);
  assert.equal(w.drops.length, 1);
  assert.equal(w.drops[0].kind, "hide");
  assert.equal(w.drops[0].amount, 2);
  const hp = p.hp;
  command(w, p, { op: "pickup" });
  assert.equal(p.hide, 0);
  command(w,p,{op:"processCarcass",key:"hide",i:p.activeCarcass});
  run(84);
  assert.equal(p.hide, 2);
  assert.equal(p.skills.carrying, 2);
  assert.equal(w.drops.length, 1);
  const fx = drain(w);
  assert.ok(
    fx.some((e) => e.type === "combat" && e.source === "boar" && e.final),
  );
  assert.ok(fx.some((e) => e.type === "pickup" && e.source === "hide"));
  w.t = b.respawn - 2;
  run(1);
  assert.equal(b.hp, 0);
  run(1);
  assert.equal(b.hp, 30);
  assert.equal(b.target, -1);
  assert.equal(p.hp, hp);
});

test("boars ignore other players and stop pursuing across zones", () => {
  const { w, p, run, approach } = home();
  const guest = player(2);
  w.players.push(guest);
  approach("boar-4");
  assert.equal(w.boars[4].hp, 30);
  approach("boar-0");
  const b = w.boars[0];
  Object.assign(guest, { x: b.x, y: b.y, zone: p.zone });
  command(w, guest, { op: "use" });
  run(20);
  assert.equal(guest.hp, 100);
  assert.equal(b.target, p.id);
  p.zone = "Outskirts";
  run(1);
  assert.equal(b.target, -1);
  assert.equal(b.hp, 20);
});

test("domestication and breeding require a furnished farm, food, and space", () => {
  const { w, p, run, approach } = home();
  const farm = {
    ...site("farm", -255, 90),
    placed: [] as { x: number; y: number; index: number; flip: boolean }[],
  };
  p.buildings.push(farm);
  p.storage.food = 14;
  approach("tame-0");
  assert.equal(p.herd.adults, 0);
  assert.equal(p.storage.food, 14);
  farm.placed.push({ index: 2, x: 0, y: 80, flip: false });
  approach("tame-0");
  assert.equal(w.drops.length, 0);
  assert.equal(p.herd.adults, 1);
  assert.equal(p.storage.food, 10);
  command(w, p, { op: "herd", key: "breed" });
  assert.equal(p.herd.growth, 0);
  approach("tame-1");
  assert.equal(p.herd.adults, 2);
  assert.equal(p.storage.food, 6);
  command(w, p, { op: "herd", key: "breed" });
  assert.equal(p.herd.growth, 1200);
  assert.equal(p.storage.food, 0);
  assert.equal(
    restoreWorld(JSON.parse(JSON.stringify(w))).players[0].herd.growth,
    1200,
  );
  run(1200);
  assert.equal(p.herd.adults, 3);
  assert.equal(p.herd.growth, 0);
  assert.ok(p.storage.food >= 2);
  command(w, p, { op: "herd", key: "harvest" });
  assert.equal(p.herd.adults, 2);
  assert.equal(p.storage.hide, 2);
  p.herd.adults = 6;
  p.storage.food = 20;
  command(w, p, { op: "herd", key: "breed" });
  approach("tame-0");
  assert.equal(p.herd.adults, 6);
  assert.equal(p.storage.food, 20);
});

test("old gloves migrate once, distinct from stackable leather in carried, stored and dropped items", () => {
  const old = JSON.parse(JSON.stringify(world()));
  delete old.boars;
  const hero = old.players[0];
  delete hero.herd;
  delete hero.leather;
  delete hero.storage.leather;
  hero.equipped.gloves = "leather";
  hero.bag = [{ id: "leather", amount: 1 }];
  old.drops.push({
    id: 1,
    x: 0,
    y: 65,
    zone: hero.name,
    kind: "gear",
    source: "leather",
    amount: 1,
  });
  old.nextDrop = 2;
  const w = restoreWorld(old as World),
    p = w.players[0];
  p.customized = true;
  assert.equal(p.equipped.gloves, "workGloves");
  assert.equal(p.storage.leather, 0);
  assert.equal(p.leather, 0);
  assert.equal(w.boars[0].hp, 30);
  command(w, p, { op: "pickup" });
  assert.deepEqual(p.bag, [
    { id: "workGloves", amount: 1 },
    { id: "workGloves", amount: 1 },
  ]);
  p.leather = maxStack("leather") + 1;
  p.hide = 2;
  p.plank = 2;
  assert.equal(load(p), 6);
  command(w, p, { op: "dropStack", key: "leather", i: 2, y: 2 });
  assert.equal(w.drops[0].kind, "leather");
  assert.equal(p.leather, 19);
  const copy = restoreWorld(JSON.parse(JSON.stringify(w))),
    q = copy.players[0];
  assert.equal(q.leather, 19);
  assert.equal(q.plank, 2);
  assert.equal(q.hide, 2);
  command(copy, q, { op: "pickup" });
  assert.equal(q.leather, 21);
  assert.equal(q.equipped.gloves, "workGloves");
});
