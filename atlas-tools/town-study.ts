import { dayTicks, hungry } from "../clock.ts";
import { preset } from "../playtest.ts";
import { command, player, tick, type World } from "../world.ts";
import type { CampaignCheck } from "./campaign.ts";

// A finite endurance test. Starting supplies alone cannot earn a pass.
export function unattended(w: World, days = 2) {
  const p = w.players[0],
    roster = p.residents.map((r) => r.id);
  const start = p.storage.food;
  let shortage = 0,
    unsafe = 0,
    lost = 0;
  const daily = [],
    events = [];
  for (let day = 1; day <= days; day++) {
    let increases = 0,
      decreases = 0,
      meals = 0;
    for (let i = 0; i < dayTicks; i++) {
      const before = p.storage.food,
        rubble = p.rubble.length;
      const hunger = p.residents.map((r) => r.hunger);
      tick(w);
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
    daily.push({ day, increases, decreases, meals, food: p.storage.food });
  }
  const sustained =
    roster.length > 0 &&
    days > 0 &&
    !shortage &&
    !unsafe &&
    !lost &&
    events.length === 0 &&
    daily.some((d) => d.increases > 0) &&
    daily.some((d) => d.meals > 0) &&
    p.storage.food >= start;
  return { start, roster, shortage, unsafe, lost, daily, events, sustained };
}
export function townStudy() {
  const town = unattended(preset("town").world);
  const w = preset("town").world,
    p = w.players[0];
  // Isolate relationship rules with two opponents. No extra seat in the real campaign.
  w.players.push(player(2, true, 5174));
  w.players[1].wall = 1;
  w.players[1].wallHP = 100;
  command(w, p, { op: "gift", i: 2 });
  command(w, p, { op: "attack", i: 1 });
  const [negative, positive] = p.relations.slice(1, 3);
  const checks: CampaignCheck[] = [
    {
      id: "fixture-relations",
      title: "Diplomacy with an extra neighbor",
      status: negative < 0 && positive > 0 ? "pass" : "fail",
      detail: `Town preset with a second AI neighbor and a defended first neighbor. A gift produced ${positive} friendship and sending guards produced ${negative} with the other town. This only tests the relationship rules.`,
    },
    {
      id: "fixture-town",
      title: "Unattended town · two game days",
      status: town.sustained ? "pass" : "review",
      detail: `Town preset with ${town.roster.length} residents. Food stocks went from ${town.start} to ${town.daily.map((d) => d.food).join(" then ")}. Ticks with hunger ${town.shortage}, housing or safety issues ${town.unsafe}, roster changes ${town.lost}. Requires food inflow and use, no shortages or departures, and no net food loss. Longer-term tool supply and defense remain open.`,
    },
  ];
  return { town, checks };
}
