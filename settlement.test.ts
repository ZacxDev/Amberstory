import test from "node:test";
import assert from "node:assert/strict";
import { settlementArt } from "./settlement.ts";
import { site, command } from "./world.ts";
import { townLevel } from "./town.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";

test("XP, unfinished sites and upgrades cannot invent a larger settlement", () => {
  const run = preset("before-fern"),
    w = run.world,
    p = w.players[0];
  p.townXP = 100000;
  assert.ok(townLevel(p) > 6);
  assert.equal(settlementArt(p), "settlement-clearing");
  command(w, p, { op: "use" });
  assert.equal(settlementArt(p), "settlement-tent");
  p.buildings.push(
    site("bench", 200, 100),
    site("tower", -120, 120),
    site("forge", 0, 180),
  );
  assert.equal(settlementArt(p), "settlement-tent");
  p.buildings.push(site("tent", 160, -220));
  assert.equal(settlementArt(p), "settlement-camp");
  p.buildings.push({ ...site("house", 10, -130), level: 3 });
  assert.equal(settlementArt(p), "settlement-hamlet");
  p.buildings.push(site("house", 180, 215));
  assert.equal(settlementArt(p), "settlement-village");
  p.buildings.push(site("hall", -290, -140));
  assert.equal(settlementArt(p), "settlement-town");
  p.buildings = p.buildings.filter((b) => b.kind !== "house");
  assert.equal(settlementArt(p), "settlement-camp");
});

test("a hall needs supporting buildings and a storehouse alone is not a workshop", () => {
  const p = preset("fresh").world.players[0];
  p.buildings.push(
    site("house", 0, 50),
    site("house", 100, 50),
    site("storehouse", -150, 0),
  );
  assert.equal(settlementArt(p), "settlement-hamlet");
  p.buildings.push(site("hall", 0, -120));
  assert.equal(settlementArt(p), "settlement-town");
  p.buildings = [site("hall", 0, -120)];
  assert.equal(settlementArt(p), "settlement-clearing");
});

test("all settlement comparison presets keep identical town XP and survive reload", () => {
  for (const stage of [
    "clearing",
    "tent",
    "camp",
    "hamlet",
    "village",
    "town",
  ] as const) {
    const key = `settlement-${stage}` as const;
    const p = decodeRun(encodeRun(preset(key))).world.players[0];
    assert.equal(p.townXP, 125);
    assert.equal(settlementArt(p), key);
    p.townXP = 0;
    assert.equal(settlementArt(p), key);
  }
});
