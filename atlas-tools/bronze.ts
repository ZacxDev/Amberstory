import { command } from "./route-input.ts";
// Manual metallurgy. All site work runs on the same clock as travel, raids,
// resident work and tool wear. Each batch must actually reach the player's pack.
import { type Kind, type World } from "../world.ts";
import { stackKey } from "../exchanges.ts";
import { atStation } from "../craft-site.ts";
import {
  industryRecipes,
  industryReason,
  industryStatus,
} from "../industry.ts";
import { gatherResin } from "./journeys.ts";
import { pioneer } from "./pioneer.ts";

export function bronze(w: World, built: Set<Kind>) {
  const p = w.players[0];
  const { build, ensure, go, wait } = pioneer(w, built);
  function produce(key: string, count = 1) {
    const recipe = industryRecipes[key];
    const b = p.buildings.find((s) => s.kind === recipe.kind);
    if (!b?.uid) throw Error("Missing " + recipe.kind + " for " + key);
    if (!atStation(p, b)) go(b.kind, b);
    if (!atStation(p, b))
      throw Error("Reach " + b.kind + " for " + key + " · " + p.notice);
    const y = b.uid;
    const reason = industryReason(p, b, key);
    if (reason) throw Error(key + " · " + reason);
    if (recipe.heat)
      command(w, p, {
        op: "industryAuto",
        key: b.kind === "furnace" ? "charcoal" : "wood",
        x: 1,
        y,
      });
    command(w, p, { op: "industryQueue", key, i: count, y });
    if (b.industry?.queue[0]?.key !== key)
      throw Error("Queue " + key + " · " + p.notice);
    wait(
      recipe.ticks * count * (recipe.passive ? 1 : 5) + 100,
      () => !b.industry?.queue.length,
    );
    if (b.industry.queue.length)
      throw Error("Finish " + key + " · " + industryStatus(p, b));
    const output = b.finished ?? [];
    if (!output.some((s) => s?.id === recipe.id))
      throw Error("Missing " + key + " output");
    for (const [i, s] of output.entries()) {
      if (!s) continue;
      command(w, p, { op: "collectCraft", key: stackKey(s), i, x: -1, y });
      if (output[i]) throw Error("Collect " + key + " · " + p.notice);
    }
  }
  build("haft");
  ensure("binding", 1);
  ensure("stone", 2);
  ensure("wood", 2);
  produce("stoneEdge");
  produce("stoneAxe");
  const axe = p.bag.findIndex(
    (s) => s?.id === "axe" && s.gear?.material === "stone",
  );
  if (axe >= 0) command(w, p, { op: "equip", key: "axe", i: axe });
  build("kiln");
  build("furnace");
  // Gather upgrade stone before the long furnace runs push travel into night.
  ensure("stone", 14);
  // Eight charcoal cover the furnace. Use ordinary firewood for brief
  // metalworking jobs on the separate bench so the remaining heat isn't lost.
  ensure("wood", 16);
  produce("charcoal", 4);
  // Nine ingots go into the bronze, two into the furnace, one into the bench
  // and one into the spear.
  ensure("copperOre", 26);
  ensure("tinOre", 2);
  produce("copper", 4);
  build("haft", true);
  ensure("binding", 2);
  ensure("plank", 2);
  ensure("wood", 2);
  gatherResin(w);
  produce("copperPoint");
  produce("copperSpear");
  build("furnace", true);
  produce("copper", 9);
  produce("tin", 1);
  produce("bronze", 1);
  build("haft", true);
  ensure("wood", 2);
  produce("bronzeAxeHead");
  produce("bronzeAxe");
  if (!p.bag.some((s) => s?.id === "axe" && s.gear?.material === "bronze"))
    throw Error("Missing bronze axe in pack");
}
