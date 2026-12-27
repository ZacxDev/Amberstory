// Which painted game sprite stands for each Atlas record and quest stop.
// The Atlas embeds small copies of these, made by bake-thumbs.mjs.
import { existsSync } from "node:fs";
import { materialArt, type Material } from "../inventory.ts";
import { paintedName } from "../material-art.ts";
import type { AtlasNode } from "./graph.ts";

const art = new URL("../public/art/", import.meta.url);
const painted = (key?: string) => {
  const name = key && paintedName(key);
  return name && existsSync(new URL(name + ".webp", art)) ? name : undefined;
};
// Worn and assembled items are drawn in layers by the game, so they borrow the
// closest single sprite. Clothes without one keep a plain label.
const items: Record<string, string> = {
  axe: "status-wood-flint", pickaxe: "status-stone-flint", hammer: "hammerHead", spear: "spearhead",
  club: "stone-club", flail: "stone-flail", bow: "kit-bow",
};
const pieces: Record<string, string> = {
  "tent:0": "hide-bed", "tent:1": "hide-pouch", "storehouse:0": "peg-shelf", "storehouse:1": "log-crate",
};
const gathered: Record<string, string> = {
  tree: "tree", rock: "rock", bird: "pigeon", buck: "stag", pineResin: "resin-pine",
};

export function picture(n: AtlasNode): string | undefined {
  const [kind, ...rest] = n.id.split(":"), key = rest.join(":");
  if (kind === "material") return painted(materialArt[key as Material]);
  if (kind === "animal") return painted(key) ?? painted(key+"0");
  if (kind === "currency") return painted("gold");
  if (kind === "item") return painted(items[key]);
  if (kind === "recipe") {
    const out = String(n.details.output ?? rest.at(-1));
    return painted(n.details.art as string) ?? painted(materialArt[out as Material]) ?? painted(items[out]) ?? painted(out);
  }
  if (kind === "kit") return painted("kit-" + key);
  if (kind === "furnishing") return painted(pieces[key] ?? rest.join("-"));
  if (kind === "resource") return painted(gathered[key] ?? key);
  if (n.id === "plan:storehouse") return painted("wood-coffer"); // drawn from house parts in the game
  if (["plan", "good", "project", "enemy", "lighting"].includes(kind)) return painted(key);
}
