import { dayTicks, hungry } from "../clock.ts";
import { preset } from "../playtest.ts";
import { maintenance } from "./maintenance.ts";
import { exerciseDiplomacy } from "./diplomacy.ts";
import { addSoloNeighbor, tick, type World } from "../world.ts";
import type { CampaignCheck } from "./campaign.ts";

// A finite endurance test. Starting supplies alone cannot earn a pass.
export function unattended(w: World, days = 7) {
  const p = w.players[0],
    roster = p.residents.map((r) => r.id);
  const start = p.storage.food;
  const observe = maintenance(p);
  let inflow = 0,
    mealsTaken = 0,
    shortage = 0,
    unsafe = 0,
    lost = 0;
  const daily = [],
    events = [];
  for (let day = 1; day <= days; day++) {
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
      tick(w);
      const work = observe();
      breaks += work.breaks;
      replacements += work.replacements;
      buildingRepairs += work.buildingRepairs;
      toolRepairs += work.toolRepairs;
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
      fallen: Number(p.controlledCharacterId===undefined ? p.dead : !!p.founder?.fallen) +
        p.residents.filter(r=>r.fallen).length,
      food: p.storage.food,
      breaks,
      replacements,
      toolRepairs,
      buildingRepairs,
      sustained,
    });
  }
  const sustained = daily.at(-1)?.sustained ?? false;
  return { start, roster, shortage, unsafe, lost, daily, events, sustained };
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
      title: "Established town · seven game days",
      status: town.sustained ? "pass" : "review",
      detail: `Town preset with ${town.roster.length} residents. Food stocks went from ${town.start} to ${town.daily.map((d) => d.food).join(" then ")}. Ticks with hunger ${town.shortage}, housing or safety issues ${town.unsafe}, roster changes ${town.lost}. Requires food inflow and use, no shortages or departures, and no net food loss. Repairs and replacement counts are observations, with no required minimum.`,
    },
  ];
  return { town, checks };
}
