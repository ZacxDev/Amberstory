import { art } from "./icons";
import {
  available,
  materials,
  materialArt,
  materialName,
  type Material,
} from "./inventory";
import type { Cost } from "./construction";
import type { Player, Drop } from "./world";

// Deposits and gathered goods have distinct sprites.
export const materialSprite = {
  ...materialArt,
  wood: "logs",
  fiber: "fiber",
  gold: "gold",
};
export function pickupSprite(source: Drop["source"] | "honeycomb") {
  switch (source) {
    case "stoneEdge":return "axeHead";
    case "bow":
      return "kit-bow";
    case "branch": return "branch";
    case "tree":
      return materialSprite.wood;
    case "grass":
      return materialSprite.fiber;
    case "flightFeather": return materialSprite.flightFeather;
    case "antler": return materialSprite.antler;
    case "pebble":
      return materialSprite.pebble;
    default:
      return source;
  }
}
export function symbolFor(k: Material | "gold") {
  return `<i class="resource-icon" data-material="${k}" title="${materialName(k)}" role="img" aria-label="${materialName(k)}">${art(materialSprite[k])}</i>`;
}

export function requirements(p: Player, cost: Cost, paid?: Cost) {
  return (
    '<span class="requirements">' +
    materials
      .map((k) => {
        const total = cost[k];
        if (!total) return "";
        const have = Math.min(total, paid ? (paid[k] ?? 0) : available(p, k));
        const ready = have === total;
        const label =
          materialName(k) +
          " · " +
          have +
          " / " +
          total +
          (ready ? " · Ready" : " · Need " + (total - have) + " more");
        return `<span class="ingredient ${ready ? "enough" : "short"}" tabindex="0" data-tip="${label}" aria-label="${label}">${symbolFor(k)}${have}/${total}${ready ? '<i aria-hidden="true">✓</i>' : ""}</span>`;
      })
      .join("") +
    "</span>"
  );
}

// Simulation messages remain plain text in saves and on the wire.
// Only decorate amounts in changed UI text, never attributes or input values.
const amount =
  /(\d+(?:\/\d+)?) (iron ?bars?|iron ?blooms?|ironstone|wood|stone|food|copper ?ore|tin ?ore|copper|tin|bronze|charcoal|ore|hides?|leather|planks?|fiber|arrows?|reeds?|ferns?|baskets?|bindings?|spearheads?|fittings?|gold)\b/gi;
export function decorateAmounts(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const node of texts) {
    const text = node.data;
    let from = 0;
    const parts = [];
    for (const match of text.matchAll(amount)) {
      const k = match[2]
        .toLowerCase()
        .replace(/ ?ore$/, (token, i) => (i ? "Ore" : token))
        .replace(/s$/, "")
        .replace(/^iron ?b/, "ironB")
        .replace("ironstone", "ore") as Material | "gold";
      const group = document.createElement("i");
      group.className = "quantity-label";
      group.innerHTML = match[1] + symbolFor(k);
      parts.push(text.slice(from, match.index), group);
      from = match.index + match[0].length;
    }
    if (from) node.replaceWith(...parts, text.slice(from));
  }
}
export function message(el: HTMLElement, text: string) {
  if (el.dataset.message === text) return;
  el.dataset.message = text;
  el.textContent = text;
  decorateAmounts(el);
}
