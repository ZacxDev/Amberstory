import { strict as assert } from "node:assert";
import test from "node:test";
import {
  fight,
  guardingRaider,
  raiderDamage,
  restoreEncounters,
  tickSporeClouds,
} from "./combat.ts";
import { command, hitMob, mob, restoreWorld, tick, world } from "./world.ts";
import { freezeTowns, setPresence } from "./multiplayer.ts";
import { viewFor } from "./world-wire.ts";
import { hitBoar } from "./wildlife.ts";
import { guard } from "./tactics.ts";

function clearing(distance: number) {
  const w = world(5174),
    p = w.players[0],
    b = w.boars[0];
  w.players = [p];
  w.nodes = [];
  w.mobs = [];
  Object.assign(p, { x: 0, y: 0, customized: true });
  Object.assign(b, { x: distance, y: 0, target: p.id });
  return { w, p, b };
}

test("A crowded boar sweeps the original forward half, leaving space behind it", () => {
  for (const flank of [false, true]) {
    const { w, p, b } = clearing(45);
    fight(w, b, p);
    assert.equal(b.threat?.move, "Tusk sweep");
    if (flank) p.x = 90;
    w.t = b.threat!.at;
    fight(w, b, p);
    assert.equal(p.hp, flank ? 100 : 92);
    assert.equal(b.threat, undefined);
  }
});

test("A boar locks its lane, collides with a standing tree and cannot be stun-locked", () => {
  const w = world(5174),
    p = w.players[0],
    b = w.boars[0];
  const tree = w.nodes.find((n) => n.kind === "tree" && n.zone === p.zone)!;
  w.nodes = [tree];
  Object.assign(tree, { x: 64, y: 0 });
  Object.assign(b, { x: 140, y: 0, target: p.id });
  p.x = p.y = 0;
  fight(w, b, p);
  const impact = b.threat!.at;
  hitBoar(w, p, b, 1);
  assert.equal(b.x, 140);
  while (b.threat && w.t <= impact) {
    w.t++;
    fight(w, b, p);
  }
  assert.ok(b.x > tree.x);
  assert.equal(p.hp, 100);
  assert.equal(b.cd, w.t + 44);
  assert.ok(p.counterUntil > w.t);
  const cd = b.cd;
  hitBoar(w, p, b, 1);
  assert.equal(b.cd, cd);
  w.t = cd;
  fight(w, b, p);
  assert.ok(b.threat);
});

test("Walking clear of a charge opens a brief counter and leaves the telegraph behind", () => {
  const { w, p, b } = clearing(130);
  tick(w);
  const at = b.threat!.at;
  command(w, p, { op: "go", x: 0, y: -50 });
  while (w.t < at) tick(w);
  assert.equal(p.hp, 100);
  assert.equal(p.counterUntil, w.t + 12);
  assert.equal(b.stunnedUntil, w.t + 24);
  assert.equal(b.threat, undefined);
  const x = b.x,
    y = b.y;
  tick(w);
  assert.deepEqual([b.x, b.y], [x, y]);
});

test("A timed guard cancels both the spore burst and the initial poison. Leaving the patch avoids pulses", () => {
  const { w, p } = clearing(130);
  const cap = mob(p.zone, "cap", 100, 0);
  cap.species = "sporecap";
  fight(w, cap, p);
  w.t = cap.threat!.at - 2;
  guard(w, p, true, 1, 0);
  w.t += 2;
  fight(w, cap, p);
  assert.equal(p.hp, 100);
  assert.equal(p.field.poison, 0);
  assert.ok(cap.sporeCloud);
  p.x = 100;
  w.t += 10;
  tickSporeClouds(w, cap);
  assert.equal(p.hp, 100);
  p.x = 0;
  w.t += 10;
  tickSporeClouds(w, cap);
  assert.equal(p.hp, 98);
  w.t += 5;
  tickSporeClouds(w, cap);
  assert.equal(cap.sporeCloud, undefined);
});

test("Clouds survive saves and snapshots and cannot damage a disconnected player", () => {
  const w = world(5174),
    p = w.players[0],
    cap = mob(p.zone, "cap", 0, 0);
  w.mobs.push(cap);
  cap.sporeCloud = {
    x: p.x,
    y: p.y,
    until: w.t + 25,
    next: w.t + 10,
    target: p.id,
  };
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.deepEqual(viewFor(saved, 0).mobs.at(-1)?.sporeCloud, cap.sporeCloud);
  setPresence(saved, new Set());
  assert.equal(saved.mobs.at(-1)!.sporeCloud, undefined);
  p.offline = true;
  freezeTowns(w);
  assert.equal(cap.sporeCloud.until, 26);
  cap.sporeCloud.until = 1234;
  assert.throws(() => restoreEncounters(w), /spore cloud/);
});

test("The shield protects only a winding-up raider's front", () => {
  const { w, p } = clearing(50),
    m = mob(p.zone, "npc3", 70, 0);
  fight(w, m, p);
  assert.ok(guardingRaider(m, w.t));
  assert.equal(raiderDamage(w, m, p, 20), 7);
  const before = m.hp;
  hitMob(w, m, 10, p, true);
  assert.equal(
    m.hp,
    before - 10,
    "tower attacks are not projected from the founder",
  );
  p.x = 140;
  assert.equal(raiderDamage(w, m, p, 20), 20);
  p.x = 0;
  w.t = m.threat!.at - 1;
  assert.equal(raiderDamage(w, m, p, 20), 20);
});
