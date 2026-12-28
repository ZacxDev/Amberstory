import { itemArt } from "./avatar";
import { art } from "./icons";
import type { Item } from "./equipment";
const thumbnails = new Map<Item, string>();
window.addEventListener("amberstory:avatar-restored", () => thumbnails.clear(), { once: true });
export function thumb(id: Item) {
  if (id === "club" || id === "flail") return art("stone-"+id);
  if (id === "bow") return art("kit-bow");
  let src = thumbnails.get(id);
  if (!src) {
    src = itemArt(id).toDataURL();
    thumbnails.set(id, src);
  }
  return '<img alt="" src="' + src + '">';
}
