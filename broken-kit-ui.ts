import { axeIcon } from "./axe-art";
import { TriangleAlert } from "lucide";
import type { KitItem } from "./armory";
import { art, icon } from "./icons";
import { isMaterial } from "./inventory";
import { symbolFor } from "./material-ui";
import { thumb } from "./thumbnail";

export function brokenKitIcon(item: KitItem) {
  const picture =
    "uid" in item
      ? art(item.id === "basket" ? "basket" : "kit-" + item.id)
      : isMaterial(item.id)
        ? symbolFor(item.id)
        : (item.tool?.parts ? axeIcon(item.tool.parts.cord.id,item.tool.parts.head.id) : thumb(item.id));
  return picture + icon(TriangleAlert);
}
