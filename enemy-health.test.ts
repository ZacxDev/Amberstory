import assert from "node:assert/strict";
import test from "node:test";
import { showEnemyHealth } from "./combat.ts";
import { hitMob, mob } from "./world.ts";
import { hitBoar } from "./wildlife.ts";
import { preset } from "./playtest.ts";

test("Enemy bars are personal and last eight seconds from a successful hit", () => {
  const { world: w } = preset("duel");
  const [p, other] = w.players;
  const m = mob(p.zone, "slime", 50, 50);
  hitMob(w, m, 0, p);
  hitMob(w, m, 2, p, true);
  assert.equal(showEnemyHealth(m, p, w.t), false);
  hitMob(w, m, 2, p);
  assert.equal(showEnemyHealth(m, p, w.t), true);
  assert.equal(showEnemyHealth(m, other, w.t), false);
  w.t += 100;
  hitMob(w, m, 2, p);
  assert.equal(showEnemyHealth(m, p, w.t + 159), true);
  assert.equal(showEnemyHealth(m, p, w.t + 160), false);
});

test("Only a travelling companion grants their leader enemy and boar bars", () => {
  const { world: w } = preset("party-defense");
  const p = w.players[0],
    r = p.residents[1],
    town = p.residents[2];
  const m = mob(p.zone, "slime", 50, 50),
    b = w.boars[0];
  assert.ok(r.companion && !town.companion);
  hitMob(w, m, 1, p, false, town.id);
  hitBoar(w, p, b, 1, town.id);
  for (const foe of [m, b]) assert.equal(showEnemyHealth(foe, p, w.t), false);
  hitMob(w, m, 1, p, false, r.id);
  hitBoar(w, p, b, 1, r.id);
  for (const foe of [m, b]) {
    assert.equal(showEnemyHealth(foe, p, w.t), true);
    assert.equal(showEnemyHealth(foe, p, w.t + 160), false);
  }
});
