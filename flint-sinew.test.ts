import assert from "node:assert/strict";
import test from "node:test";
import { world, site, command, tick, restoreWorld, covered } from "./world.ts";
import { encodeRun, decodeRun, preset } from "./playtest.ts";
import { attack } from "./wildlife.ts";
import { dryTicks } from "./tanning.ts";
import { capacity } from "./inventory.ts";
import { recoveryNeeds } from "./market.ts";
import { dayTicks } from "./clock.ts";

test("loose flint appends to legacy maps and can be picked before obtaining tools", () => {
  const run = preset("fresh");
  run.world.nodes = run.world.nodes.slice(0, run.world.nodes.findIndex(n => n.kind === "flintStone"));
  const before = structuredClone(run.world.nodes);
  const w = decodeRun(encodeRun(run)).world,
    p = w.players[0];
  assert.deepEqual(w.nodes.slice(0, before.length), before);
  assert.equal(w.nodes.length, world().nodes.length);
  const deposits = w.nodes.filter(
    (n) => n.zone === p.zone && n.kind === "flintStone",
  );
  assert.ok(deposits.length > 1);
  const n = deposits[0];
  assert.ok(!covered(w, n));
  command(w, p, { op: "go", key: n.kind, x: n.x, y: n.y });
  for (let i = 0; i < 80 && !n.ready; i++) tick(w);
  assert.equal(p.flintStone, 1);
  assert.ok(n.ready);
  // The earliest possible return is day 180.
  w.t += dayTicks*179;
  tick(w);
  assert.ok(n.ready);
  p.flintStone = 0;
  assert.ok(!("flintStone" in recoveryNeeds(w,p)));
  for (const node of deposits) node.ready = n.ready;
  assert.ok(!("flintStone" in recoveryNeeds(w,p)));
  command(w, p, { op: "fieldRelief" });
  assert.equal(p.flintStone, 0);
});

test("a contributor harvests one carcass once, preserving uncollected sinew when the last slot takes hides", () => {
  const run = preset("build"),
    w = run.world,
    [p, other] = w.players;
  const boar = w.boars.find((a) => a.zone === p.zone)!;
  Object.assign(boar, { hp: 1, x: p.x, y: p.y });
  attack(w, p, boar);
  const drop = w.drops.find((d) => d.kind === "hide" && d.carcass)!;
  assert.ok(drop);
  Object.assign(other, { zone: p.zone, x: p.x, y: p.y });
  command(w, other, { op: "pickup", i: drop.id });
  assert.equal(other.rawSinew, 0);
  assert.ok(w.drops.includes(drop));
  p.bag = Array.from({ length: capacity(p) - 1 }, () => ({
    id: "wood",
    amount: 20,
  }));
  command(w, p, { op: "pickup", i: drop.id });
  const process = (key:string) => {
    command(w,p,{op:"processCarcass",key,i:drop.id});
    for(let i=0;i<84;i++)tick(w);
  };
  process("hide");
  assert.equal(p.hide, 2);
  process("hide");
  assert.equal(p.hide, 2);
  process("rawSinew");
  assert.equal(p.rawSinew,0);
  assert.ok(w.drops.includes(drop));
  p.bag[0] = null;
  process("rawSinew");
  assert.equal(p.rawSinew,1);
  p.bag[1] = null;
  process("rawMeat");
  assert.ok(p.rawMeat>=3);
  assert.ok(w.drops.includes(drop));
  p.bag[2] = null;
  process("bone");
  assert.equal(p.bone,2);
  assert.equal(w.drops.length, 0);
});

test("sinew and leather share rack capacity and separate outputs through save restoration", () => {
  let w = world(),
    p = w.players[0];
  p.buildings.push(site("rack", 0, 45));
  p.rawSinew = 1;
  p.hide = 1;
  command(w, p, { op: "go", key: "rack", x: 0, y: 45 });
  const i = p.activeRack;
  command(w, p, { op: "tan", key: "dry", i, x: 1 });
  assert.equal(p.rawSinew, 1);
  command(w, p, { op: "tan", key: "dry", i, x: 0 });
  command(w, p, { op: "tan", key: "load", i, x: 1 });
  assert.equal(p.hide, 1);
  assert.equal(p.rawSinew, 0);
  assert.equal(p.buildings[0].batch?.ready, w.t + dryTicks);
  w = restoreWorld(JSON.parse(JSON.stringify(w)));
  p = w.players[0];
  const take = { op: "tan", key: "collect", i };
  w.t += dryTicks - 1;
  command(w, p, take);
  assert.equal(p.driedSinew, 0);
  tick(w);
  command(w, p, take);
  command(w, p, take);
  assert.equal(p.driedSinew, 1);
  assert.equal(p.leather, 0);
  assert.equal(p.buildings[0].batch, undefined);
});
