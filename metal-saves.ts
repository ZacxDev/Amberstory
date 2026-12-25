// Brings saves from before the iron path and the nine to one bronze up to date.
// Both loaders call this before they validate stations.
import { industryRecipes } from "./industry.ts";
import type { Player } from "./world.ts";

export function updateMetalwork(p: Player) {
  for (const b of [...p.buildings, ...(p.rubble ?? [])]) {
    const o = b.industry?.queue[0];
    // Copper once took twice as long, so an old batch can be past the new end.
    if (o?.key === "copper")
      o.elapsed = Math.min(o.elapsed, industryRecipes.copper.ticks - 1);
    // Bronze was four ingots from three copper and one tin. A batch already in
    // the fire holds that load, so hand it back and let it start again. Older
    // saves have no mix recorded, or 3 while loading.
    if (p.alloyMix !== 9 && o?.key === "bronze" && o.elapsed) {
      p.storage.copper += 3;
      p.storage.tin += 1;
      o.elapsed = 0;
    }
  }
  p.alloyMix = 9;
  // A jeweler's bench took three ore where it now takes one iron bar.
  for (const j of p.projects) {
    const ore = j.kind === "jeweler" ? (j.paid.ore ?? 0) : 0;
    if (!ore) continue;
    delete j.paid.ore;
    if (ore >= 3) j.paid.ironBar = 1;
    else p.storage.ore += ore;
  }
}
