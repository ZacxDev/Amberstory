// Evidence is earned by real game commands. Never award quests directly here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { command, tick, type World } from "../world.ts";
import { preset, type Scenario } from "../playtest.ts";
import { questTargets, objective } from "../journal.ts";
import { collect } from "../exchange-fixture.ts";
import { continueHarvest } from "../tool-fixture.ts";
import type { QuestId } from "../quest-rewards.ts";

type Trace = {
  preset: Scenario;
  quests: QuestId[];
  source: string;
  ticks: number;
};

function advance(w: World, until: () => boolean, limit = 450) {
  for (let n = 0; n < limit && !until(); n++) tick(w);
  assert.ok(
    until(),
    "Unfinished journey at tick " + w.t + ": " + w.players[0].notice,
  );
}

export function gatherResin(w:World) {
  const p=w.players[0];
  const targets=questTargets(w,p,["treeResin"],true);
  const i=w.nodes.findIndex(n=>targets.has(n)),pine=w.nodes[i];
  assert.ok(pine,"Find a resin-bearing pine");
  const before=p.treeResin;
  command(w,p,{op:"go",key:"resin-"+i,x:pine.x,y:pine.y});
  advance(w,()=>p.activePine===i);
  for(const key of ["loosen","collect"]){
    command(w,p,{op:"gatherResin",key,i});
    advance(w,()=>!p.resinStep);
  }
  assert.equal(p.treeResin,before+1);
}

function opening(w: World) {
  const p = w.players[0];
  const gather = (kind: string) => {
    const targets = questTargets(
      w,
      p,
      objective(p, w.t, w.drops, w).gather,
      true,
    );
    const node = w.nodes.find((n) => n.kind === kind && targets.has(n));
    assert.ok(node, kind);
    command(w, p, { op: "go", key: kind, x: node.x, y: node.y });
    advance(w, () => !!node.ready);
  };
  const assemble = (tool: string, parts: string[]) => {
    for (const key of parts) {
      command(w, p, { op: "makeComponent", key });
      assert.ok(p.craft, key);
      advance(w, () => !p.craft);
    }
    command(w, p, { op: "assembleTool", key: tool + ":plantCord" });
    advance(w, () => !p.craft);
    const i = p.bag.findIndex((s) => s?.id === tool);
    assert.ok(i >= 0, tool);
    command(w, p, { op: "equip", key: tool, i });
  };
  for (const k of ["branch", "flintStone", "grass", "grass"]) gather(k);
  assemble("axe", ["flake", "axeHead", "plantCord"]);
  const harvest = (kind: "tree" | "rock", item: "wood" | "stone") => {
    const targets = questTargets(w, p, [item], false);
    const site = w.nodes.find((n) => n.kind === kind && targets.has(n));
    assert.ok(site, kind);
    command(w, p, { op: "go", key: kind, x: site.x, y: site.y });
    advance(w, () => {
      continueHarvest(w, p);
      return !!site.ready;
    });
    const drop = w.drops.find(
      (d) => d.zone === p.zone && d.kind === item && !d.loose,
    );
    assert.ok(drop, item);
    if (site.loose) command(w,p,{op:"pickup",i:site.loose.id});
    command(w, p, { op: "go", x: drop.x, y: drop.y });
    advance(w, () => !p.target);
    command(w, p, { op: "pickup", i: drop.id });
    advance(w, () => p[item] > 0);
  };
  harvest("tree", "wood");
  for (const k of ["pebble", "pebble", "grass", "grass"]) gather(k);
  assemble("pickaxe", ["pickHead", "plantCord"]);
  harvest("rock", "stone");
  for (const k of ["grass", "grass"]) gather(k);
  assemble("hammer", ["hammerHead", "plantCord"]);
  return { gather, assemble, harvest };
}
function cart(w: World) {
  const p = w.players[0];
  for (const op of ["craftWheel", "craftWheel", "craftCart"]) {
    command(w, p, { op });
    assert.ok(p.cart.job);
    advance(w, () => !p.cart.job);
    collect(w, op === "craftCart" ? "handcart" : "wheel");
  }
  command(w, p, { op: "hitch" });
  assert.ok(p.cart.hitched);
}
function planks(w: World) {
  const p = w.players[0],
    before = p.plank;
  command(w, p, { op: "saw" });
  assert.ok(p.craft);
  advance(w, () => !p.craft);
  collect(w, "plank");
  assert.ok(p.plank > before);
}
function shelter(w: World) {
  const p = w.players[0];
  command(w, p, { op: "use" });
  assert.ok(p.buildings.some((b) => b.kind === "tent"));
}
function weave(w: World) {
  const p = w.players[0];
  command(w, p, { op: "craftBasket" });
  assert.ok(p.craft);
  advance(w, () => !p.craft);
  collect(w, "basket");
  assert.equal(p.basket, 1);
}

export function journeys(): Trace[] {
  const text = readFileSync(new URL("./journeys.ts", import.meta.url), "utf8");
  function verify(
    id: Scenario,
    play: (w: World) => void,
    expected: QuestId[],
  ): Trace {
    const w = preset(id).world,
      start = w.t,
      history = w.players[0].questHistory;
    const already = new Set(Object.keys(history));
    play(w);
    for (const quest of expected) {
      assert.ok(!already.has(quest), id + " already had " + quest);
      assert.ok((history[quest] ?? -1) >= start, id + " did not earn " + quest);
    }
    const line =
      text
        .split("\n")
        .findIndex((l) => l.startsWith("function " + play.name + "(")) + 1;
    assert.ok(line > 0);
    return {
      preset: id,
      quests: expected,
      source: "atlas-tools/journeys.ts:" + line,
      ticks: w.t - start,
    };
  }
  return [
    verify("fresh", opening, [
      "gather_axe",
      "craft_axe",
      "equip_axe",
      "tree",
      "gather_pickaxe",
      "craft_pickaxe",
      "equip_pickaxe",
      "rock",
      "gather_hammer",
      "craft_hammer",
      "equip_hammer",
    ]),
    verify("cart", cart, ["wheel", "handcart"]),
    verify("splitting", planks, ["firstPlanks"]),
    verify("before-fern", shelter, ["tent"]),
    verify("weaving", weave, ["basketCraft"]),
  ];
}
export { opening };
