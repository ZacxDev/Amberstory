import assert from "node:assert/strict";
import test from "node:test";
import { preset } from "./playtest.ts";
import { residentHelp } from "./resident-help.ts";
import { command, tick } from "./world.ts";
import { syncStorage } from "./storage.ts";
import { grantWorkerTool } from "./armory.ts";

function blocked() {
  const w = preset("priorities").world,
    p = w.players[0],
    r = p.residents[0];
  p.storage.food = 200;
  r.cargo = { kind: "food", amount: 2 };
  tick(w);
  assert.equal(r.status, "Needs storage space");
  return { w, p, r };
}

test("storage alert explains the held cargo and clears when delivery resumes", () => {
  const { w, p, r } = blocked();
  const help = residentHelp(p, r)!;
  assert.match(help.message, /Fern.*food.*2/);
  assert.equal(help.guide?.action, "place:crate");
  assert.equal(r.cargo?.amount, 2);
  p.pending.food = 0;
  p.storage.food = 1;
  syncStorage(p);
  tick(w);
  assert.equal(residentHelp(p, r), undefined);
});

test("storage guidance respects unlocks, existing worksites, building cap and room", () => {
  const { w, p, r } = blocked();
  const target = () => residentHelp(p, r)?.guide?.action;
  p.townXP = 0;
  assert.equal(target(), "place:tent");
  p.townXP = 100;
  command(w, p, { op: "build", key: "crate", x: 215, y: 12 });
  const project = p.projects.find((j) => j.kind === "crate")!;
  assert.equal(target(), "supply::" + project.uid);
  project.paid = { wood: 6 };
  assert.equal(target(), "help:" + project.uid);
  p.projects = [];
  p.zone = "Outskirts";
  assert.equal(target(), undefined);
  p.zone = p.name;
  while (p.buildings.length < 24)
    p.buildings.push({ kind: "wall", level: 1, x: 400, y: 20 });
  assert.equal(target(), undefined);
  const indoors = preset("storage").world.players[0];
  assert.equal(residentHelp(indoors, r)?.guide?.action, "furniture:0");
});

test("worker tool guidance uses the required recipe and recognizes working spares", () => {
  const p = preset("weaving").world.players[0],
    r = p.residents[0];
  for (const [job, tool] of [
    ["wood", "axe"],
    ["stone", "pickaxe"],
    ["build", "hammer"],
  ] as const) {
    r.job = job;
    assert.equal(residentHelp(p, r)?.guide?.action, "craftTool:" + tool);
  }
  r.job = "wood";
  p.bag.push({ id: "axe", amount: 1, tool: { hp: 5, reinforced: false } });
  assert.match(residentHelp(p, r)!.message, /storage|chest/);
  assert.equal(residentHelp(p, r)?.guide, undefined);
  p.bag.pop();
  p.autoIssue = false;
  grantWorkerTool(p, "axe");
  assert.ok(residentHelp(p, r)?.equipment);
  r.job = "food";
  assert.equal(residentHelp(p, r), undefined);
});
