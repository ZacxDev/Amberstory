import assert from "node:assert/strict";
import test from "node:test";
import { mention } from "./atlas-links.ts";
import { preset } from "./playtest.ts";
import { timeline } from "./playtest-history.ts";

test("plain mentions distinguish settlers from material requirements", () => {
  for (const [phrase, word, id] of [
    ["Welcome Fern", "Fern", "contact:fern"],
    ["Gather fern", "fern", "material:fern"],
    ["2 Reed", "Reed", "material:reed"],
    ["Reed’s patrol", "Reed", "contact:reed"],
    ["Invite Pip", "Pip", "contact:farm"],
    ["3 planks", "planks", "material:plank"],
    ["Trestle Bench", "Trestle Bench", "plan:bench"],
    ["Gold", "Gold", "currency:gold"],
  ])
    assert.equal(mention(word, phrase.indexOf(word), phrase), id);
});
test("history captures brief raids, hunger, current values and continuity without touching saves", () => {
  const w = preset("town").world,
    p = w.players[0],
    snapshot = JSON.stringify(w);
  const recorder = timeline(w, "town");
  assert.equal(JSON.stringify(w), snapshot);
  const start = w.t;
  p.underAttack = true;
  p.residents[0].hunger = 1;
  w.t++;
  recorder.observe();
  recorder.observe();
  const first = recorder.read();
  const resume = timeline(w, "town", first);
  w.t++;
  resume.observe();
  p.underAttack = false;
  p.residents[0].hunger = 80;
  w.t++;
  resume.observe();
  const latest = resume.read().frames.at(-1)!;
  assert.equal(latest.tick, start + 3);
  assert.equal(latest.raids, 1);
  assert.equal(latest.shortage, 2);
  assert.ok(Object.values(latest).every(Number.isFinite));
  assert.ok(!("players" in latest));
});
test("long playtests retain the start and latest point in bounded space", () => {
  const w = preset("town").world;
  const start = w.t,
    record = timeline(w, "town");
  for (let i = 0; i < 3000; i++) {
    w.t += 300;
    record.observe();
  }
  const data = record.read();
  assert.ok(data.frames.length <= 1201);
  assert.equal(data.frames[0].tick, start);
  assert.equal(data.frames.at(-1)?.tick, w.t);
  assert.ok(data.stride > 300);
  assert.ok(
    data.frames.every((r, i) => i === 0 || r.tick > data.frames[i - 1].tick),
  );
});
