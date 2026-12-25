import test from "node:test";
import assert from "node:assert/strict";
import {
  dens,
  provinces,
  goodKeys,
  patchKeys,
  projects,
  animals,
} from "./field-data.ts";
import {
  world,
  command,
  tick,
  hitMob,
  restoreWorld,
  travel,
  player,
  dist,
} from "./world.ts";
import {
  fieldTick,
  fieldAI,
  postSite,
  fieldAction,
  animalPoint,
  animalPresent,
} from "./regional.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { bonuses, validGear } from "./gear.ts";
import { regions } from "./geography.ts";
import { onLand } from "./terrain.ts";
import { isSettled } from "./ecology.ts";

test("Maplevale has distinct habitats, four guardians, six outfits and two independent uses for every specialty", () => {
  assert.equal(new Set(regions.map((k) => provinces[k].set)).size, 6);
  assert.deepEqual(
    dens.filter((d) => d.rank === "guardian").map((d) => d.id),
    ["tusker", "matriarch", "briarking", "titan"],
  );
  for (const z of regions) {
    assert.ok(animals.some((a) => a.zone === z));
    assert.equal(new Set(provinces[z].pieces).size, 4);
    if (z === "town" || z === "Crossroads")
      assert.ok(!dens.some((d) => d.zone === z));
    else assert.ok(dens.some((d) => d.zone === z && d.rank === "trail"));
  }
  for (const d of dens) assert.deepEqual(onLand(d.x, d.y), { x: d.x, y: d.y });
  for (const k of goodKeys) {
    assert.equal(
      regions.filter((z) => provinces[z].goods.includes(k)).length,
      1,
    );
    assert.ok(
      Object.values(projects).some(([, , keys]) =>
        (keys as readonly string[]).includes(k),
      ),
      k,
    );
  }
});
test("First victories offer one slot choice to each living contributor and repeat encounters cannot duplicate it", () => {
  for (const key of ["tusker", "matriarch", "briarking", "titan"] as const) {
    const run = preset(key),
      w = run.world,
      p = w.players[0],
      m = w.mobs.find((m) => m.species === key)!;
    const q = player(2, false, 5174, true);
    w.players.push(q);
    travel(q, m.zone, p.x, p.y);
    fieldAI(w, m);
    if (["briarking", "titan"].includes(key))
      assert.equal(w.mobs.filter((a) => a.parentDen === m.den).length, 2);
    hitMob(w, m, 2, q);
    hitMob(w, m, 5000, p);
    assert.ok(!w.mobs.some((a) => a.parentDen === m.den));
    const z = dens[m.den!].zone;
    for (const hero of [p, q]) {
      assert.deepEqual(hero.field.offered, [z]);
      command(w, hero, { op: "fieldClaim", key: z, i: 2 });
      command(w, hero, { op: "fieldClaim", key: z, i: 1 });
      const rewards = hero.bag.filter((s) => s?.gear?.set === provinces[z].set);
      assert.equal(rewards.length, 1);
      assert.equal(rewards[0]?.gear?.id, provinces[z].pieces[2]);
    }
    assert.equal(w.habitats.due[m.den!], w.t + 252000);
  }
});
test("Trail populations wait for the deadline, nearby travelers and settlement, then recover after abandonment", () => {
  const run = preset("tusker"),
    w = run.world,
    p = w.players[0],
    m = w.mobs.find((m) => m.species === "sapling")!;
  const i = m.den!;
  hitMob(w, m, 500, p);
  assert.equal(w.habitats.due[i], w.t + 12000);
  w.t += 11980;
  fieldTick(w);
  assert.ok(!w.mobs.some((m) => m.den === i));
  Object.assign(p, postSite);
  w.t += 20;
  fieldTick(w);
  assert.ok(!w.mobs.some((m) => m.den === i));
  p.field.offered.push("Outskirts");
  p.wood = 20;
  p.stone = 4;
  p.food = 16;
  for (let n = 0; n < 3; n++) command(w, p, { op: "fieldPost", i: n });
  assert.ok(isSettled(w, p.zone));
  const copy = decodeRun(encodeRun(run)).world;
  travel(copy.players[0], p.name);
  copy.t = 13000;
  fieldTick(copy);
  assert.ok(!copy.mobs.some((a) => a.den === i));
  travel(copy.players[0], "Outskirts", postSite.x, postSite.y);
  command(copy, copy.players[0], { op: "fieldAbandon" });
  travel(copy.players[0], p.name);
  copy.t = 18000;
  fieldTick(copy);
  fieldTick(copy);
  assert.equal(copy.mobs.filter((a) => a.den === i).length, 1);
});
test("Regional crafting, repairing a set's level and the two new working-piece bonuses survive a checkpoint", () => {
  const run = preset("tailoring"),
    w = run.world,
    p = w.players[0];
  for (const key of ["Outskirts", "Willowfen"] as const) {
    for (let i = 0; i < 4; i++) {
      command(w, p, { op: "fieldCraft", i, key });
      const index = p.bag.findIndex(
        (s) =>
          s?.gear?.set === provinces[key].set &&
          s.gear.id === provinces[key].pieces[i],
      );
      const g = p.bag[index]!.gear!;
      const id = g.uid,
        old = g.level,
        mods = structuredClone(g.mods);
      if (i === 0) {
        command(w, p, { op: "fieldReforge", i: index });
        assert.equal(g.level, old);
        p.zone = p.name + "/forge";
        p.roomId = p.buildings.find((b) => b.kind === "forge")!.uid!;
        command(w, p, { op: "fieldReforge", i: index });
        p.zone = p.name;
        p.roomId = 0;
        assert.equal(g.level, old + 1);
        assert.deepEqual(g.mods, mods);
        assert.equal(g.uid, id);
      }
      assert.ok(validGear(g));
      command(w, p, { op: "equip", key: g.id, i: index });
    }
    const b = bonuses(p);
    if (key === "Outskirts") {
      assert.equal(b.rangedDamage, 10);
      assert.equal(b.recover, 20);
    } else {
      assert.equal(b.marsh, 15);
      assert.equal(b.resistance, 30);
    }
    assert.deepEqual(decodeRun(encodeRun(run)).world.players[0].field, p.field);
  }
});
test("Market goods are limited, and failed deliveries, crafting and claims never spend resources", () => {
  const run = preset("marketday"),
    w = run.world,
    p = w.players[0];
  const before = p.gold;
  for (let n = 0; n < 2; n++) command(w, p, { op: "fieldContract" });
  assert.equal(p.gold, before + 8);
  for (let n = 0; n < 6; n++) command(w, p, { op: "fieldBuy", key: "brass" });
  assert.equal(p.field.pouch.brass, 6);
  const held = structuredClone(p.field);
  command(w, p, { op: "fieldMake", key: "longbow" });
  command(w, p, { op: "fieldClaim", key: "Crossroads", i: 4 });
  command(w, p, { op: "fieldCraft", key: "Crossroads", i: 1 });
  assert.deepEqual(p.field, held);
  assert.throws(() => {
    p.field.pouch.iron = -1;
    decodeRun(encodeRun(run));
  });
});
test("Old worlds migrate without rerolling existing encounters, gear or depleted nodes", () => {
  const run = preset("cart"),
    w = run.world;
  const old = JSON.parse(encodeRun(run));
  delete old.world.habitats;
  old.world.players.forEach((p: any) => delete p.field);
  old.world.mobs = old.world.mobs.slice(0, 8);
  for (const m of old.world.mobs) {
    delete m.species;
    delete m.den;
    delete m.full;
  }
  old.world.mobs[0].hp = 6;
  for (const copy of [
    decodeRun(JSON.stringify(old)).world,
    restoreWorld(structuredClone(old.world)),
  ]) {
    assert.equal(copy.mobs[0].hp, 6);
    assert.equal(copy.mobs[0].species, "timberwolf");
    assert.deepEqual(copy.players[0].bag, w.players[0].bag);
    assert.deepEqual(copy.nodes, w.nodes);
    copy.t = Math.ceil((copy.t + 1) / 20) * 20;
    fieldTick(copy);
    assert.equal(copy.mobs.length, dens.length);
  }
});
test("Gathering and hunting validate local range, tools and renewable supplies", () => {
  const run = preset("ridge"),
    w = run.world,
    p = w.players[0],
    key = "patch-" + patchKeys.indexOf("silver");
  fieldAction(w, p, key);
  assert.equal(p.field.pouch.silver, undefined);
  Object.assign(p, { x: -440, y: -195 });
  fieldAction(w, p, key);
  assert.equal(p.field.pouch.silver, 2);
  w.t += 30;
  fieldAction(w, p, key);
  assert.equal(p.field.pouch.silver, 2);
  const i = animals.findIndex((a) => a.id === "goat");
  Object.assign(p, animalPoint(i, w.t));
  fieldAction(w, p, "wild-" + i);
  assert.equal(p.field.pouch.wool ?? 0, 0);
  command(w,p,{op:"pickup"});
  command(w,p,{op:"processCarcass",key:"wool",i:p.activeCarcass});
  for(let n=0;n<40;n++)tick(w);
  assert.equal(p.field.pouch.wool, 1);
  assert.equal(animalPresent(w, i, p.zone), false);
});
