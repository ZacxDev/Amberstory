import {weaponDamage} from "./weapons.ts";
import {rates} from "./clock.ts";
import {
  dist,
  interactionReach,
  type Point,
  type Player,
  type World,
} from "./world.ts";
import { direction } from "./movement.ts";
import { bonuses, randomLoot } from "./gear.ts";

import { emit } from "./feedback.ts";

export const bowRange = 320;
export function rangedHit(w: World, p: Player, m: Point & { kind: string }) {
  if (
    p.dead ||
    p.cool > w.t ||
    p.equipped.ranged !== "bow" ||
    !p.arrow ||
    dist(p, m) > bowRange ||
    dist(p, m) <= interactionReach
  )
    return 0;
  const stats = bonuses(p);
  let damage = weaponDamage(p,"bow",stats.damage);
  if (stats.crit && randomLoot(p) * 100 < stats.crit)
    damage *= 1.5 + stats.critDamage / 100;
  damage =
    (damage + (p.field.crafted.longbow ? 3 : 0)) *
    (1 + stats.rangedDamage / 100);
  if (!stats.recover || randomLoot(p) * 100 >= stats.recover) p.arrow--;
  p.weaponXP.bow++;
  p.skills.archery++;
  p.xp++;
  p.harvest = -1;
  p.action = "bow";
  p.motion.dir = direction(m.x - p.x, m.y - p.y);
  p.anim = w.t + 8;
  p.cool = w.t + Math.round(1400*rates(p).recovery / (100 + stats.attackSpeed));
  emit(w, {
    type: "arrow",
    zone: p.zone,
    x: p.x,
    y: p.y,
    to: { x: m.x, y: m.y },
  });
  return Math.round(
    damage *
      rates(p).damage*
      (["wolf", "boar"].includes(m.kind) ? 1 + stats.beastDamage / 100 : 1),
  );
}
