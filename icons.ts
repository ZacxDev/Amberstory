import { paintedName } from "./material-art";
import { TriangleAlert } from "lucide";
import type { IconNode } from "lucide";
export const icon = (node: IconNode) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  node
    .map(
      ([tag, attrs]) =>
        "<" +
        tag +
        " " +
        Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(" ") +
        "/>",
    )
    .join("") +
  "</svg>";
export const art = (name: string) =>
  '<img alt="" src="/art/' + paintedName(name) + '.webp">';

export const storageBlocked = "Needs storage space";
const needArt: Record<string, string> = {
  [storageBlocked]: "crate",
  "Storage full": "crate",
  "Needs hammer": "avatar-hammer",
  "Needs light fuel":"oil",
  "Needs axe": "avatar-axe",
  "Needs pickaxe": "avatar-pickaxe",
  "Needs supplies": "crate",
  "No project": "foundation",
  "Needs project": "foundation",
  "Needs Produce": "farm-2",
  "No farm place": "farm",
  "Needs workplace": "bench",
  "Needs bench": "bench",
  "Needs bench & wood": "logs",
  "Needs arrow parts": "kit-arrows",
  "Needs rack & hides": "hide",
  "Needs spear": "kit-woodenSpear",
  "Needs bow": "kit-bow",
  "Out of arrows": "kit-arrows",
  "No backup spear": "kit-woodenSpear",
  "Needs revival": "mushroom",
  "No wood nearby": "logs",
  "No stone nearby": "stone",
  "No fiber nearby": "fiber",
  "No food nearby": "mushroom",
};
export function residentStatus(status: string) {
  return status
    .split(" · ")
    .map((label) => {
      if (!Object.hasOwn(needArt, label))
        return label.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
      const tip =
        label === storageBlocked
          ? label + " · Free a slot in town storage"
          : label;
      return `<i class="storage-warning" data-tip="${tip}" role="img" aria-label="${label}">${art(needArt[label])}${icon(TriangleAlert)}</i>`;
    })
    .join(" · ");
}
