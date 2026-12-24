// Test setup for scenarios that start after the tool tutorial.
import { ensureResidents } from "./residents.ts";
import { toolSlots, type Tool } from "./equipment.ts";
import { maxUses } from "./tools.ts";
import { command, type World, type Player } from "./world.ts";
export function withTools(p: Player, ids: readonly Tool[] = toolSlots) {
  for (const id of ids) {
    p.equipped[id] = id;
    p.crafted[id] = true;
    p.toolCondition[id] = { hp: maxUses(id), reinforced: false };
  }
}

export function testBuilder(p: Player, at: { x: number; y: number }) {
  p.workers = 1;
  ensureResidents(p);
  const r = p.residents[0];
  Object.assign(r, { x: at.x, y: at.y, job: "build" });
  r.kit.tool = {
    id: "hammer",
    amount: 1,
    tool: { hp: 150, reinforced: false },
  };
  return r;
}
// Repeat only after the initial click reached this deposit and the next
// tick can accept a swing. This mirrors a held pointer in simulation tests.
export function continueHarvest(w: World, p: Player) {
  const n = w.nodes[p.harvest];
  if (n && !n.ready && w.t + 1 >= p.cool)
    command(w, p, { op: "go", key: n.kind, x: n.x, y: n.y });
}
