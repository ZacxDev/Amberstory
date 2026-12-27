import { growFields } from "../fields.ts";
import { deposit } from "../inventory.ts";
import { labelFood, syncPantry } from "../pantry.ts";
import { timeline } from "../playtest-history.ts";
import { dayTicks, hungry } from "../clock.ts";
import { preset } from "../playtest.ts";
import { maintenance } from "./maintenance.ts";
import { exerciseDiplomacy } from "./diplomacy.ts";
import { addSoloNeighbor, command, tick, type World } from "../world.ts";
import { lightCoverage } from "../lighting.ts";
import { syncStorage } from "../storage.ts";
import type { CampaignCheck } from "./campaign.ts";

// Leave on a later day. The first two nights are gentler than the rest.
export function startLater(w: World, days: number) {
  const p = w.players[0],
    ticks = Math.round(days * dayTicks);
  w.t += ticks;
  p.nextMeal += ticks;
  p.arrival += ticks;
}

// What a player can do before leaving the town preset for a week. The parts
// and extra wood stand in for a morning of gathering, and everything else goes
// through the same commands as the buttons.
export function prepareTown(w: World) {
  const p = w.players[0];
  const watch = p.residents.filter((r) => r.job === "idle").map((r) => r.id);
  p.storage.wood += 40;
  p.storage.spearShaft += 6;
  p.storage.plantCord += 6;
  syncStorage(p);
  for (const i of watch) {
    command(w, p, { op: "militia", i });
    command(w, p, { op: "rescuePriority", i, key: "on" });
  }
  for (let n = 0; n < 6; n++)
    command(w, p, { op: "kitCraft", key: "woodenSpear" });
  command(w, p, { op: "wall" });
  for (const [x, y] of [
    [-60, 60],
    [180, 110],
    [-430, 110],
    [-200, 220],
    [330, -10],
    [0, -200],
  ])
    command(w, p, { op: "placeLight", key: "campfire", x, y });
  command(w, p, { op: "priorities", i: watch[0], key: "lamp" });
  const ready = {
    militia: p.residents.filter((r) => r.militia && r.rescue).length,
    spears: p.orders.length,
    wall: p.wallHP,
    lights: p.lighting.fixtures.length,
    coverage: lightCoverage(w, p),
    tender: p.residents.some((r) => r.job === "lamp"),
    farmer: p.residents.some((r) => r.job === "farm"),
  };
  return ready;
}

// A finite endurance test. Starting supplies alone cannot earn a pass.
export function unattended(w: World, days = 7) {
  return observeTown(w, days);
}
function observeTown(w: World, days: number, atDawn?: (day: number) => void) {
  const p = w.players[0],
    roster = p.residents.map((r) => r.id);
  const start = p.storage.food;
  const observe = maintenance(p);
  const history = timeline(w, "town");
  let raids = 0;
  let inflow = 0,
    mealsTaken = 0,
    shortage = 0,
    unsafe = 0,
    lost = 0;
  const standing = p.buildings.length;
  const daily = [],
    events = [];
  for (let day = 1; day <= days; day++) {
    atDawn?.(day);
    let breaks = 0,
      replacements = 0,
      buildingRepairs = 0,
      toolRepairs = 0;
    let increases = 0,
      decreases = 0,
      meals = 0;
    for (let i = 0; i < dayTicks; i++) {
      const before = p.storage.food,
        rubble = p.rubble.length;
      const hunger = p.residents.map((r) => r.hunger);
      // Formal raids remove sites outright. Night visitors leave rubble.
      const destroyed = p.assault.destroyed.length;
      const fighting = p.underAttack;
      tick(w);
      if (!fighting && p.underAttack) raids++;
      history.observe();
      const work = observe();
      breaks += work.breaks;
      replacements += work.replacements;
      buildingRepairs += work.buildingRepairs;
      toolRepairs += work.toolRepairs;
      for (const kind of p.assault.destroyed.slice(destroyed))
        events.push({
          tick: w.t,
          kind,
          before,
          after: p.storage.food,
          pending: p.pending.food,
        });
      for (const b of p.rubble.slice(rubble))
        events.push({
          tick: w.t,
          kind: b.kind,
          before,
          after: p.storage.food,
          pending: p.pending.food,
        });
      meals += p.residents.filter(
        (r, index) => r.hunger > hunger[index],
      ).length;
      const difference = p.storage.food - before;
      if (difference > 0) increases += difference;
      else decreases -= difference;
      if (p.residents.some((r) => r.hunger <= hungry)) shortage++;
      if (p.residents.some((r) => !r.bed || r.need)) unsafe++;
      if (
        p.residents.length < roster.length ||
        p.residents.some((r) => !roster.includes(r.id))
      )
        lost++;
    }
    inflow += increases;
    mealsTaken += meals;
    const sustained: boolean =
      roster.length > 0 &&
      !shortage &&
      !unsafe &&
      !lost &&
      !events.length &&
      inflow > 0 &&
      mealsTaken > 0 &&
      p.storage.food >= start;
    daily.push({
      day,
      increases,
      decreases,
      meals,
      fallen:
        Number(
          p.controlledCharacterId === undefined ? p.dead : !!p.founder?.fallen,
        ) + p.residents.filter((r) => r.fallen).length,
      able: p.residents.filter((r) => r.hp > 0 && !r.fallen && !r.wounded)
        .length,
      food: p.storage.food,
      spoiled: p.pantry.spoiled ?? 0,
      firewood: p.hearths?.burnt ?? 0,
      hungry: p.residents.filter((r) => r.hunger <= hungry).length,
      buildings: p.buildings.length,
      breaks,
      replacements,
      toolRepairs,
      buildingRepairs,
      sustained,
    });
  }
  const sustained = daily.at(-1)?.sustained ?? false;
  return {
    history: history.read(),
    start,
    standing,
    roster,
    raids,
    shortage,
    unsafe,
    lost,
    daily,
    events,
    sustained,
  };
}
type Week = ReturnType<typeof unattended>;
// Say what emptied the stores. Food under a ruined store is held, not eaten.
export function weekOutcome(t: Week) {
  const last = t.daily.at(-1)!,
    days = (n: number) => (n / dayTicks).toFixed(1);
  const razed = t.events.length,
    buried = t.events.at(-1)?.pending ?? 0;
  const fallen = t.daily.find((d) => !d.able)?.day;
  return [
    `Raids started: ${t.raids}.`,
    `Food ${[t.start, ...t.daily.map((d) => d.food)].join(" → ")}.`,
    fallen && `Attackers left nobody standing by the end of day ${fallen}.`,
    razed &&
      `${razed} of ${t.standing} buildings were destroyed${buried ? `, with ${buried} food held until storage is rebuilt` : ""}.`,
    !last.food &&
      (razed || fallen) &&
      "The town was overrun, it did not run out of food.",
    `Days with hunger: ${days(t.shortage)}. Days feeling unsafe or without a bed: ${days(t.unsafe)}.`,
    t.lost > 0 && "Residents left.",
  ]
    .filter(Boolean)
    .join(" ");
}
// Staffed and defended, a town should feed itself.
export const copes = (t: Week) =>
  !t.shortage &&
  !t.lost &&
  !t.events.length &&
  t.daily.every((d) => d.able > 0 && d.meals > 0) &&
  t.daily.at(-1)!.food >= t.start;
// Hold defenses, heating and the seed fixed. Only autumn stores differ.
// Include a full day of spring and the same spear maintenance in each town.
export function firstWinter(stocked: boolean) {
  const w = preset("town").world,
    p = w.players[0];
  prepareTown(w);
  startLater(w, 21);
  // The preset jumps across three seasons. Apply the boundary that would
  // otherwise be missed so no spring crop skips the winter kill.
  const dawn = w.t - (w.t % dayTicks);
  for(const town of w.players) growFields({...w,t:dawn}, town, 0);
  if(Object.values(p.fields.tiles).some(t=>t.crop))
    throw Error("Standing crop survived the first frost");
  p.storage.food = 0;
  p.food = 0;
  syncPantry(p, w.t);
  p.storage.wood = 85;
  p.storage.stone += 20;
  command(w, p, { op: "cookMeal", key: "cellar" });
  const n = stocked ? 65 : 31;
  labelFood(p, w.t - 1500, "shelf", "dried", n);
  p.storage.food += n;
  syncStorage(p);
  // Carry repair fiber through the winter. Never create food or replace
  // weapons on the recovery day. The town must still have enough wood.
  p.fiber = 5;
  return observeTown(w, 8, (day) => {
    if (day !== 8) return;
    // This fixture has no open storage dialog. Transfer its carried stack
    // through the inventory ledger, then use normal armory commands.
    deposit(p,"fiber");
    syncStorage(p);
    if(p.storage.fiber<5)throw Error("Missing spring repair supplies");
    for (const kit of p.armory) {
      if (kit.id === "woodenSpear" && !kit.hp)
        command(w, p, { op: "repairKit", key: kit.uid });
    }
  });
}
export function preparedStudy() {
  const w = preset("town").world;
  prepareTown(w);
  const town = unattended(w);
  const checks: CampaignCheck[] = [
    {
      id: "prepared-week",
      title: "Staffed and defended town · seven game days",
      status: copes(town) && town.raids >= 3 ? "pass" : "fail",
      detail: `The same town with a food worker, a farmer, a lamp tender, three militia with spears, a wall and six fires. ${weekOutcome(town)} Requires at least three raids, meals every day, no hunger, no departures, no destroyed buildings and no net food loss.`,
    },
  ];
  return { town, checks, winter: firstWinter(true) };
}
export function townStudy() {
  const fixture = preset("town").world;
  const town = unattended(fixture);
  const w = preset("town").world;
  addSoloNeighbor(w, true);
  let issue = "";
  try {
    exerciseDiplomacy(w);
  } catch (e) {
    issue = String(e);
  }
  const [positive, negative] = w.players[0].relations.slice(1, 3);
  const checks: CampaignCheck[] = [
    {
      id: "fixture-relations",
      title: "Diplomacy with two solo neighbors",
      status: !issue && negative < 0 && positive > 0 ? "pass" : "fail",
      detail:
        issue ||
        `A gift to Willowmere produced ${positive} friendship. Sending guards to Briar Glen produced ${negative}. This independent preset tests relationship rules.`,
    },
    {
      id: "fixture-town",
      title: "Established town · two-day baseline",
      status: town.daily[1].sustained ? "pass" : "review",
      detail: `Original two-day checkpoint. Food started at ${town.start} and reached ${town.daily[1].food}. Fallen at the checkpoint · ${town.daily[1].fallen}. The full week is assessed separately.`,
    },
    {
      id: "fixture-week",
      title: "Undefended town · seven game days",
      status: town.sustained ? "pass" : "review",
      detail: `Town preset with ${town.roster.length} residents and no militia, wall or fires. ${weekOutcome(town)} Leaving a town unprepared is meant to be dangerous. Compare the staffed and defended town.`,
    },
  ];
  return { town, checks, winter: firstWinter(false) };
}
