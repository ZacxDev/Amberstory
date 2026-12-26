// Every lock answer the game gives, for comparing one version with another.
// Test data only. unlock-answers.json holds the answers from before the rules
// moved into unlock-rules.ts.
import { kitRecipes } from "./armory.ts";
import { unlock, upgradeReason } from "./construction.ts";
import { knowsPart, isPart, stationReason } from "./gear.ts";
import { industryRecipes, recipeReason } from "./industry.ts";
import { preset, scenarios, type Scenario } from "./playtest.ts";
import { cobbleUnlocked } from "./path-build.ts";
import { inspectRecipe, makeBook } from "./recipe-book.ts";
import { canMeet, invitation } from "./recruitment.ts";
import { workerJobs } from "./residents.ts";
import { contacts } from "./rooms.ts";
import { practiceUnlocked } from "./stations.ts";
import { jobUnlocked, kitUnlocked, knowsRecipe, nextJobHint, recipeHint, rescueUnlocked } from "./unlocks.ts";
import { plans, type Kind, type Player, type Site } from "./world.ts";

const book = makeBook();
const known = [...new Set([...Object.keys(kitRecipes), ...Object.keys(industryRecipes),
  "beret", "mail", "gauntlets", "greaves", "sabatons", "oreRepair", "spear", "axe"])];
type Answers = Record<string, string>;

export function answers(p: Player): Answers {
  const out: Answers = {};
  const say = (id: string, value: unknown) => (out[id] = String(value));
  for (const k of Object.keys(plans) as Kind[]) say("plan:" + k, unlock(p, k));
  for (const k of [...Object.keys(workerJobs), "typo"]) {
    say("job:" + k, jobUnlocked(p, k));
  }
  for (const k of [...Object.keys(kitRecipes), "typo"]) say("kit:" + k, kitUnlocked(p, k));
  for (const k of known) say("know:" + k, knowsRecipe(p, k));
  for (const [k, r] of Object.entries(industryRecipes)) {
    say("recipe:" + k, recipeReason(p, { kind: r.kind, level: r.level, x: 0, y: 0 } as Site, k));
    if (isPart(k)) say("part:" + k, knowsPart(p, k));
  }
  for (const k of ["bench", "forge", "jeweler", "haft", "leatherworks"] as const) say("station:" + k, stationReason(p, k));
  for (const c of contacts) {
    say("meet:" + c.kind, canMeet(p, c.kind));
    say("invite:" + c.kind, invitation(p, 0, c.kind).checks.map((a) => `${a.label} ${a.current}/${a.needed}`).join(", "));
  }
  for (const b of p.buildings) say("upgrade:" + b.uid, upgradeReason(p, b));
  for (const r of book.rows) {
    const s = inspectRecipe(p, r);
    say("book:" + r.id, s.status + " · " + s.reason);
  }
  say("practice", practiceUnlocked(p));
  say("rescue", rescueUnlocked(p));
  say("cobble", cobbleUnlocked(p));
  say("nextJob", nextJobHint(p));
  say("nextRecipe", recipeHint(p));
  return out;
}

// Each preset as it is, without each of its quests, and as the three kinds of
// player that skip some locks.
export function* situations(): Generator<[string, Player]> {
  for (const id of Object.keys(scenarios) as Scenario[]) {
    const base = preset(id).world.players[0];
    yield [id, base];
    for (const quest of Object.keys(base.questHistory)) {
      const questHistory = { ...base.questHistory };
      delete questHistory[quest as keyof typeof questHistory];
      yield [`${id} without ${quest}`, { ...base, questHistory }];
    }
    yield [id + " as a rival", { ...base, bot: true }];
    yield [id + " in an old save", { ...base, tutorial: { ...base.tutorial, legacy: true } }];
    yield [id + " outside a campaign", { ...base, campaign: false }];
  }
}
