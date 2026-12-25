import { canShoot, improvisedMelee } from "./archery.ts";
import { equippedMelee } from "./weapons.ts";
import { supplied } from "./construction.ts";
import { enemiesFor } from "./rescue.ts";
import { handYield, requiredTool, toolError } from "./tools.ts";
import { treasures } from "./treasure.ts";
import {
  dist,
  interactionReach,
  resources,
  type Player,
  type Point,
  type World,
} from "./world.ts";

export type ActionTarget = { key: string; at: Point; networkId?: number };
type Repeat = (w: World, p: Player) => ActionTarget | undefined;

// A label can still reference the preceding network snapshot when the
// pointer goes down. Recover that identity even if its array index changed.
export function enemyTarget(
  w: World,
  p: Player,
  original: Point & { networkId?: number },
): ActionTarget | undefined {
  const enemies = enemiesFor(w, p);
  const index = enemies.findIndex(
    (m) =>
      m === original ||
      (original.networkId !== undefined && m.networkId === original.networkId),
  );
  if (index < 0 || enemies[index].hp <= 0) return;
  return {
    key: "enemy-" + index,
    at: enemies[index],
    networkId: original.networkId,
  };
}

// Only repeat actions for which a second command does useful work. All other
// interactions (e.g. doors, conversations and chests) run on the initial press.
export function pinTarget(
  w: World,
  p: Player,
  key: string,
  at: Point,
): Repeat | undefined {
  if (Object.hasOwn(resources, key) && !handYield(key)) {
    const index = w.nodes.findIndex(
      (n) =>
        n.zone === p.zone && n.kind === key && n.x === at.x && n.y === at.y,
    );
    const tool = requiredTool(key);
    return (world, hero) => {
      const node = world.nodes[index];
      if (
        !node ||
        node.ready ||
        node.zone !== hero.zone ||
        node.kind !== key ||
        node.x !== at.x ||
        node.y !== at.y ||
        (tool && toolError(hero, tool)) ||
        enemiesFor(world, hero).some((m) => dist(m, hero) < interactionReach)
      )
        return;
      return { key, at: node };
    };
  }
  if(key.startsWith("public-")){
    const id=Number(key.slice(7)),site=w.publicWorks.sites.find(s=>s.id===id);
    if(!site||site.built||site.zone!==p.zone)return;
    const stage=site.stage;
    return (world,hero)=>{
      const current=world.publicWorks.sites.find(s=>s.id===id);
      if(!current||current.zone!==hero.zone||current.built||current.stage!==stage||toolError(hero,"hammer"))return;
      return {key,at:current};
    }
  }
  if (key.startsWith("work-")) {
    const uid = Number(key.slice(5));
    const stage = p.projects.find((j) => j.uid === uid)?.stage;
    return (_, hero) => {
      const site = hero.projects.find((j) => j.uid === uid);
      if (
        !site ||
        site.stage !== stage ||
        !supplied(site) ||
        hero.zone !== hero.name ||
        toolError(hero, "hammer")
      )
        return;
      return { key, at: site };
    };
  }
  if (key.startsWith("demolish-")) {
    return (world, hero) => {
      if (toolError(hero, "axe")) return;
      const site = treasures(hero, world).find(
        (s) => s.kind === "camp" && "demolish-" + s.key === key,
      );
      if (site) return { key, at: site };
    };
  }
  // A press launches at most one physical throwable, even if the next
  // item readied after the shot is a bow or a melee weapon.
  if((key.startsWith("enemy-")||key.startsWith("boar-")) && p.weaponMode==="ranged" && p.readyThrow) return;
  if (key.startsWith("enemy-")) {
    return (world, hero) =>
      hero.cart.hitched || (hero.weaponMode==="ranged" && hero.readyThrow) ? undefined : enemyTarget(world, hero, at);
  }
  if (key.startsWith("boar-")) {
    const i = Number(key.slice(5));
    return (world, hero) => {
      if (hero.weaponMode==="ranged" && hero.readyThrow) return;
      const boar = world.boars[i];
      if (!boar?.hp || boar.zone !== hero.zone || hero.cart.hitched) return;
      if (
        ((dist(hero, boar) <= interactionReach && hero.weaponMode !== "ranged") || !canShoot(hero)) &&
        !equippedMelee(hero) && !improvisedMelee(hero)
      )
        return;
      return { key, at: boar };
    };
  }
}
