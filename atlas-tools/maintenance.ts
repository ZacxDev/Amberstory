import { activeTool, type KitItem } from "../armory.ts";
import type { Player } from "../world.ts";

const hp = (item: KitItem) =>
  "uid" in item ? item.hp : (item.tool?.hp ?? item.gear?.durability);
export function maintenance(p: Player) {
  const tools = new Map<number, { item: KitItem; life: number }>();
  const buildings = new Map(p.buildings.map((b) => [b, b.raidDamage ?? 0]));
  let wall = p.wallHP;
  function sample() {
    let breaks = 0,
      replacements = 0,
      toolRepairs = 0,
      buildingRepairs = 0;
    for (const r of p.residents) {
      // Keep watching a spent tool even if the issue system removed it
      // from the slot. A later same-kind issue is a replacement.
      const previous = tools.get(r.id);
      if (previous) {
        const remaining = hp(previous.item) ?? previous.life;
        if (previous.life > 0 && remaining === 0) breaks++;
        if (remaining > previous.life) toolRepairs++;
        previous.life = remaining;
      }
      const item = activeTool(r);
      if (!item || previous?.item === item) continue;
      const life = hp(item);
      if (life === undefined) continue;
      if (previous?.life === 0 && previous.item.id === item.id && life > 0)
        replacements++;
      tools.set(r.id, { item, life });
    }
    for (const b of p.buildings) {
      const damage = b.raidDamage ?? 0;
      if ((buildings.get(b) ?? 0) > damage) buildingRepairs++;
      buildings.set(b, damage);
    }
    if (p.wallHP > wall) buildingRepairs++;
    wall = p.wallHP;
    return { breaks, replacements, toolRepairs, buildingRepairs };
  }
  sample();
  return sample;
}
