import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { answers, situations } from "./unlock-answers.ts";
import { chapters } from "./chapters.ts";
import { industryRecipes, manualOnly } from "./industry.ts";
import { metalGoal, objective, practiceGoal } from "./journal.ts";
import { mainProgression } from "./progression-quantities.ts";
import { preset, scenarios, type Scenario } from "./playtest.ts";
import { questIds } from "./quest-rewards.ts";
import { invitation } from "./recruitment.ts";
import { workerJobs } from "./residents.ts";
import {
  catalogGates, contactRules, jobGates, met, planGates, questRules, questsIn, recipeGates, type Need,
} from "./unlock-rules.ts";
import { plans, type Player, type World } from "./world.ts";

// Recorded from the separate checks that these tables replaced. Change an
// answer here only when a gate changes on purpose.
type Record_ = { strings: string[]; rows: Record<string, (number | null)[]> };
const recorded: Record_ = JSON.parse(readFileSync(new URL("./unlock-answers.json", import.meta.url), "utf8"));

test("every lock answers as it did before, in every preset and without each of its quests", () => {
  const { strings, rows } = recorded;
  let first: Record<string, string> | undefined, base: Record<string, string> = {}, seen = 0;
  for (const [name, p] of situations()) {
    const plain = !/ (without |as a rival|in an old save|outside a campaign)/.test(name);
    const expected = { ...(plain ? first : base) };
    const change = rows[name];
    assert.ok(change, "No recorded answers for " + name);
    for (let i = 0; i < change.length; i += 2) {
      const key = strings[change[i]!], value = change[i + 1];
      if (value === null) delete expected[key];
      else expected[key] = strings[value];
    }
    assert.deepEqual(answers(p), expected, name);
    if (plain) base = expected;
    if (plain) first ??= expected;
    seen++;
  }
  assert.equal(seen, Object.keys(rows).length);
  assert.ok(seen > 3000);
});

test("control: the recorded answers notice a gate that moves", () => {
  const p = preset("fresh").world.players[0];
  const before = answers(p);
  const gates = planGates.bench;
  planGates.bench = [];
  try {
    assert.notDeepEqual(answers(p), before);
  } finally {
    planGates.bench = gates;
  }
});

test("every building, job, contact and quest has its rules", () => {
  assert.deepEqual(Object.keys(planGates).sort(), Object.keys(plans).sort());
  assert.deepEqual(Object.keys(jobGates).sort(), Object.keys(workerJobs).sort());
  assert.deepEqual(Object.keys(questRules).sort(), [...questIds].sort());
  assert.deepEqual(chapters.flatMap((c) => c.ids).sort(), [...questIds].sort());
  // A quest can never rest on itself, however long the way round.
  const visit = (id: (typeof questIds)[number], trail: string[]): void => {
    assert.ok(!trail.includes(id), [...trail, id].join(" → "));
    for (const need of questRules[id].needs)
      for (const q of questsIn(need)) visit(q, [...trail, id]);
  };
  for (const id of questIds) visit(id, []);
  // The catalog and the workshop read the same gates.
  for (const [k, r] of Object.entries(industryRecipes)) {
    const quests = (gates: { need: Need }[]) => [...new Set(gates.flatMap((g) => questsIn(g.need)))].sort();
    assert.deepEqual(quests(catalogGates(k, r.kind, manualOnly(k))), quests(recipeGates(k, r.kind, manualOnly(k))), k);
  }
});

test("the journal never asks for a quest before what its rule needs", () => {
  let asked = 0;
  const check = (where: string, w: World, p: Player) => {
    for (const goal of [objective(p, w.t, w.drops, w, "settlement"), metalGoal(p),
      "firstGear" in p.questHistory && !("salvage" in p.questHistory) && met(p, questRules.practice.needs[0]) ? practiceGoal(p) : undefined]) {
      if (!goal?.reward || goal.reward in p.questHistory) continue;
      asked++;
      const open = questRules[goal.reward].needs.filter((n) => !met(p, n));
      assert.deepEqual(open, [], `${where}: ${goal.title} (${goal.reward})`);
    }
  };
  for (const id of Object.keys(scenarios) as Scenario[]) {
    const w = preset(id).world, p = w.players[0];
    if (!p.tutorial.legacy && p.campaign) check(id, w, p);
  }
  mainProgression(undefined, undefined, (row, p) => {
    // The walk shares one world, so ask the player's side alone.
    check(row.step, { t: 1e9, drops: [], boars: [], nodes: [], players: [p] } as unknown as World, p);
  });
  assert.ok(asked > 100, String(asked));
});

test("an invitation and its rule agree on who can come", () => {
  const supplies = /^(Food|Gold|Open beds|Free cottage|Place a second)/;
  for (const id of Object.keys(scenarios) as Scenario[]) {
    const p = preset(id).world.players[0];
    for (const [key, rule] of Object.entries(contactRules)) {
      const checks = invitation(p, 0, key).checks;
      const others = checks.filter((c) => !supplies.test(c.label));
      // Pip has to live in town as well, where a recruit on the way counts too.
      if (key === "forge") continue;
      assert.equal(others.every((c) => c.met), rule.needs.every((n) => met(p, n)), `${id} ${key}`);
      assert.equal(checks.find((c) => c.label === "Food in pack")!.needed, rule.food, key);
    }
  }
});
