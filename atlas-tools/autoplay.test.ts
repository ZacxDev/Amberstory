import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { foodForecast } from "../needs.ts";
import { dayTicks } from "../clock.ts";
import { weaponType } from "../armory.ts";
import { planGates } from "../unlock-rules.ts";
import { mob, type World } from "../world.ts";
import { Autoplayer, freshSolo, type Deviation } from "./autoplay.ts";
import { Stop } from "./hero.ts";

// Everything here is finished by one player in one world, without a pause. This
// takes about a minute, so CI plays it with the other long tests.
test("an automatic player finishes the whole game from one fresh save by following the guide", () => {
  const w = freshSolo(), bot = new Autoplayer(w, 12 * dayTicks), p = w.players[0];
  assert.deepEqual([w.t, w.players.length, p.gold, p.xp, p.bag.filter(Boolean).length], [0, 3, 0, 0, 0]);
  const referee = watch(bot);
  const r = bot.finish();
  console.log(`${r.quests.length} quests, ${r.plans.length} plans, ${r.regions.length} regions, ${r.outposts.length} outpost in ${r.days} days with ${r.deaths.length} deaths`);
  assert.equal(r.stop, undefined, JSON.stringify(r.stop));
  assert.deepEqual(r.missing, []);
  assert.equal(r.seed, 5174);
  assert.equal(r.quests.length, 79);
  assert.ok(r.quests.every((q, i) => q.ticks > 0 && q.ticks <= r.ticks && q.ticks >= (r.quests[i - 1]?.ticks ?? 0)));
  assert.deepEqual([...r.plans].sort(), ["bench", "crate", "farm", "forge", "furnace", "haft", "hall", "house", "jeweler",
    "kiln", "leatherworks", "market", "rack", "storehouse", "tent", "tower", "wagonshop", "weaver"]);
  assert.deepEqual([...r.regions].sort(), ["Crossroads", "Deepwood", "Outskirts", "Ridge", "Willowfen", "town"]);
  assert.deepEqual(r.outposts, ["Outskirts"]);
  assert.deepEqual(r.deaths, []);
  assert.ok(r.days < 9, `${r.days} days`);
  assert.deepEqual(kinds(r.deviations), known);
  // The town is prepared for a siege and everyone who joined is still there.
  assert.deepEqual(p.residents.map((r) => r.name).sort(), ["Ember", "Fern", "Flint", "Ivy", "Moss", "Pip", "Reed"]);
  assert.ok(p.residents.every((r) => r.hp > 50 && !r.fallen && r.bed));
  assert.ok(p.residents.filter((r) => r.militia).length >= 2 && p.residents.every((r) => !r.militia || weaponType(r)), "Everyone called up has a spear");
  assert.ok(p.wallHP > 0 && p.lighting.fixtures.length >= 6 && p.residents.some((r) => r.priorities?.includes("lamp")));
  // The old harvests filled storage. Require two full days of meals for
  // this actual crew and an intact town after the entire campaign.
  assert.ok(p.storage.food >= Math.ceil(2 * foodForecast(p).daily) && p.rubble.length === 0);
  assert.deepEqual(referee.fouls, []);
  assert.ok(referee.ticks === r.ticks && referee.hurt > 0, "The referee saw the whole run, and the player was hit");
  assert.ok(r.longestStep < 60, `${r.longestStep} in one step`);
  buttons(r.ops);
});

// The map is the same everywhere, but loot, fights, neighbors and visitors differ.
test("the same player finishes on another seed", () => {
  const r = new Autoplayer(freshSolo(7), 12 * dayTicks).finish();
  assert.deepEqual([r.seed, r.stop, r.missing, r.quests.length, r.plans.length, r.regions.length, r.deaths.length], [7, undefined, [], 79, 18, 6, 0]);
});

// Where the player had to go beyond the guide. A new line here is a new gap in
// the guide. A line that disappears is a gap closed.
const known = [
  "outpost: Has no goal for regional rewards or outposts",
  "quest: Says it in words and marks nothing",
  "region: Has no goal for regional rewards or outposts",
];
const kinds = (list: Deviation[]) => [...new Set(list.map((d) => d.goal.split("-")[0] + ": " + d.why))].sort();

// Judges every tick from outside, by rules of its own.
function watch(bot: Autoplayer) {
  const { w, p } = bot, fouls: string[] = [];
  const seen = { fouls, ticks: 0, hurt: 0 };
  const tick = bot.tick.bind(bot), act = bot.act.bind(bot);
  const foul = (why: string) => { if (fouls.length < 5) fouls.push(`${w.t}: ${why}`); };
  let ate = false;
  bot.act = (c) => {
    const { x, y, zone, hp, gold } = p, t = w.t, quests = Object.keys(p.questHistory).length;
    act(c);
    ate = c.op === "eat";
    if (w.t !== t) foul(c.op + " moved the clock");
    if (p.zone === zone && (p.x !== x || p.y !== y)) foul(c.op + " moved the player");
    if (p.hp > hp && !ate) foul(c.op + " healed the player");
    if (c.op === "home") foul("jumped home");
    if (Object.keys(p.questHistory).length > quests + 3) foul(c.op + " finished many quests");
    if (p.gold > gold + 60) foul(c.op + " made gold");
  };
  bot.tick = () => {
    const { x, y, zone, hp } = p, t = w.t, asleep = p.sleepUntil;
    tick();
    seen.ticks++;
    if (w.t !== t + 1) foul("the clock jumped");
    if (p.zone === zone && Math.hypot(p.x - x, p.y - y) > 60) foul("a leap");
    if (p.hp > hp + 1 || (p.hp > hp && !asleep)) foul("healed from nowhere");
    if (p.hp < hp) seen.hurt += hp - p.hp;
    if (p.invulnerable > w.t + 120) foul("cannot be hurt");
  };
  return seen;
}
// Every command has to be one that some button, key or click in the game sends.
function buttons(ops: string[]) {
  const root = new URL("../", import.meta.url);
  const ui = readdirSync(root).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
    .map((f) => readFileSync(new URL(f, root), "utf8")).filter((s) => /data-op|\bsend\(/.test(s)).join("\n");
  assert.ok(ui.length > 100_000);
  const sent = (op: string) => new RegExp(`["'\`]${op}["'\`:]`).test(ui);
  assert.ok(!sent("teleport"));
  assert.deepEqual(ops.filter((op) => !sent(op)), []);
}

test("the first day is played fairly too, and leaves the guide only where it should", () => {
  const bot = new Autoplayer(freshSolo(), 1.2 * dayTicks), referee = watch(bot);
  bot.play((goal) => goal === "quest-moss");
  const r = bot.result();
  assert.ok(r.quests.length >= 50, String(r.quests.length));
  assert.deepEqual(referee.fouls, []);
  buttons(r.ops);
  assert.deepEqual(kinds(r.deviations), []);
});

test("a player who cheats is caught", () => {
  const cheats: Record<string, (w: World) => void> = {
    teleport: (w) => { w.players[0].x += 40; },
    healing: (w) => { w.players[0].hp = 99; },
    armor: (w) => { w.players[0].invulnerable = 1e9; },
    gold: (w) => { w.players[0].gold += 1; },
    wood: (w) => { w.players[0].wood += 1; },
    shelf: (w) => { w.players[0].storage.wood += 1; },
    quest: (w) => { w.players[0].questHistory.tree = 0; },
    rescue: (w) => { w.players[0].rescue.phase = "saved"; },
    clock: (w) => { w.t += 1; },
    foes: (w) => { w.mobs.length = 0; },
  };
  for (const [name, cheat] of Object.entries(cheats)) {
    const bot = new Autoplayer(freshSolo(), dayTicks);
    bot.wait(3);
    cheat(bot.w);
    assert.throws(() => bot.tick(), /changed the world without a command/, name);
    const other = new Autoplayer(freshSolo(), dayTicks);
    cheat(other.w);
    assert.throws(() => other.act({ op: "stop" }), /changed the world without a command/, name);
  }
});

test("a closed gate stops the player, and the reason is not a lost fight", () => {
  const open = planGates.bench;
  planGates.bench = [{ need: { flag: "sandbox" }, say: "Closed for this test" }];
  try {
    const r = new Autoplayer(freshSolo(), 2 * dayTicks).finish();
    assert.ok(r.stop, "it should not get through");
    assert.notEqual(r.stop.reason, "lost a fight");
    for (const id of ["quest-bench", "quest-firstGear", "quest-blade", "plan-bench"]) assert.ok(r.missing.includes(id), id);
    assert.ok(r.quests.length < 40, String(r.quests.length));
  } finally {
    planGates.bench = open;
  }
});

test("a fall is counted, survived and never called impossible", () => {
  const w = freshSolo(), p = w.players[0];
  // Set up before the player takes over. Unarmed, one breath from falling.
  p.hp = 1;
  const wolves = [0, 1, 2].map((i) => Object.assign(mob(p.name, "wolf", p.x + 70 + i * 20, p.y + 20, 12), { hp: 9000 }));
  w.mobs.push(...wolves);
  const bot = new Autoplayer(w, 4000);
  try { bot.wait(1500); } catch (e) { assert.ok(e instanceof Stop && e.reason !== "rules make it impossible", String(e)); }
  assert.ok(bot.deaths.length > 0);
  assert.deepEqual([bot.deaths[0].won, bot.deaths[0].foe, bot.deaths[0].zone], [false, "wolf", p.name]);
  assert.ok(!p.dead);
});
