import { world, tick, command } from "../world.ts";
import { withTools } from "../tool-fixture.ts";
import { effortReport } from "../tactics.ts";

// Hold both starts and the boar's initial aim fixed. Only input differs.
export function boarDuel(timed: boolean) {
  const w = world(5174, true),
    p = w.players[0],
    b = w.boars[0];
  w.players = [p];
  w.boars = [b];
  w.mobs = [];
  withTools(p, ["spear"]);
  Object.assign(p, { customized: true, x: 0, y: 65 });
  Object.assign(b, { x: 100, y: 65, anchor: { x: 100, y: 65 }, target: 0 });
  for (let i = 0; i < 160 && b.hp > 0 && !p.dead; i++) {
    if (timed && b.threat && b.threat.at - w.t === 4)
      command(w, p, { op: "guard", key: "on", x: b.x - p.x, y: b.y - p.y });
    if (timed && p.counterUntil > w.t) {
      command(w, p, { op: "guard", key: "off" });
      command(w, p, { op: "counterPress" });
      command(w, p, { op: "use" });
    } else if (!timed || !b.threat) command(w, p, { op: "use" });
    tick(w);
  }
  const result = effortReport(p);
  return {
    Style: timed ? "Timed guard and counter" : "Hold attack",
    Win: !b.hp && !p.dead,
    Seconds: w.t / 20,
    Damage: result.taken,
    Blocks: result.blocked,
    Counters: result.counters,
    Stamina: result.spent,
  };
}
