import test from "node:test";
import assert from "node:assert/strict";
import { command, doors, tick, dist, restoreWorld } from "./world.ts";
import { preset } from "./playtest.ts";
import { mossSpot } from "./rescue.ts";

test("western path arrives on the road beyond the return trigger and stays clear of the rescue", () => {
  const { world: w } = preset("explore"),
    p = w.players[0];
  const gate = doors(p)[0];
  Object.assign(p, { x: gate.x, y: gate.y });
  command(w,p,{op:"go",key:gate.kind,x:gate.x,y:gate.y});
  tick(w);
  assert.equal(p.zone, "Outskirts");
  const home = doors(p).find((d) => d.kind === "Home")!;
  assert.deepEqual([home.x, home.y], [-640, -230]);
  assert.deepEqual([p.x, p.y], [-558, -194]);
  assert.ok(p.motion.dir.x > 0 && p.motion.dir.y > 0);
  assert.ok(dist(p, mossSpot) > 118 && dist(p, home) > 35);
  for (let i = 0; i < 5; i++) tick(w);
  assert.equal(p.zone, "Outskirts");
  command(w, p, { op: "go", key: "Home", x: home.x, y: home.y });
  for (let i = 0; i < 12; i++) tick(w);
  assert.equal(p.zone, p.name);
  assert.ok(p.motion.dir.x < 0 && p.motion.dir.y < 0);
  assert.ok(dist(p, gate) > 35 && dist(p, gate) < 160);
});
test("a player on foot must use the trail, even with a legacy home command", () => {
  const w = preset("cart").world, p = w.players[0];
  Object.assign(p, {zone:"Outskirts", x:100, y:85});
  p.cart.hitched = false;
  command(w,p,{op:"home"});
  assert.deepEqual([p.zone,p.x,p.y], ["Outskirts",100,85]);
  const door = doors(p,w).find(d => d.kind === "Home")!;
  command(w,p,{op:"go",key:door.kind,x:door.x,y:door.y});
  for(let i=0;i<600 && p.zone !== p.name;i++) tick(w);
  assert.equal(p.zone,p.name);
});
test("a hitched cart must follow the trails and cannot enter a tent", () => {
  const { world: w } = preset("cart"),
    p = w.players[0];
  const tent = p.buildings.find((b) => b.kind === "tent")!;
  Object.assign(p, { x: tent.x, y: tent.y });
  Object.assign(p.cart, {
    built: true,
    hitched: true,
    x: p.x,
    y: p.y,
    zone: p.name,
  });
  command(w, p, { op: "go", key: "tent", x: p.x, y: p.y });
  assert.equal(p.zone, p.name);
  assert.equal(p.roomId, 0);
  const gate = doors(p)[0];
  Object.assign(p, { x: gate.x, y: gate.y });
  command(w,p,{op:"go",key:gate.kind,x:gate.x,y:gate.y});
  tick(w);
  assert.equal(p.zone, "Outskirts");
  command(w, p, { op: "home" });
  assert.equal(p.zone, "Outskirts");
  assert.equal(p.cart.zone, p.zone);
  assert.equal(dist(p, p.cart), 0);
  const home = doors(p).find((d) => d.kind === "Home")!;
  command(w, p, { op: "go", key: "Home", x: home.x, y: home.y });
  for (let i = 0; i < 12; i++) tick(w);
  assert.equal(p.zone, p.name);
  assert.equal(p.cart.zone, p.name);
  assert.equal(dist(p, p.cart), 0);
});

test("old trail trees move without losing harvest progress or shifting other resource IDs", () => {
  const old = preset("explore").world;
  const index = old.nodes.findIndex(
    (n) => n.zone === "Outskirts" && n.x === -590 && n.y === -42,
  );
  assert.ok(index >= 0);
  Object.assign(old.nodes[index], { x: -606, y: -119, hits: 2 });
  const saved = restoreWorld(JSON.parse(JSON.stringify(old)));
  assert.equal(saved.nodes.length, old.nodes.length);
  assert.deepEqual(saved.nodes[index], {
    ...old.nodes[index],
    x: -590,
    y: -42,
  });
  assert.deepEqual(saved.nodes.slice(index + 1), old.nodes.slice(index + 1));
});
