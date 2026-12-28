import {
  materials,
  materialName,
  materialArt,
  isMaterial,
} from "./inventory.ts";
import { paintedName } from "./material-art.ts";
import { gems } from "./gear.ts";
import { catalog } from "./equipment.ts";
import { plans } from "./world.ts";
import { contacts, furnishings, roomArt } from "./rooms.ts";
import { regions, valley } from "./geography.ts";
import { animals, beasts, goods, artFor, provinces } from "./field-data.ts";
import { kitRecipes } from "./armory.ts";
import { smithRecipes } from "./smith-patterns.ts";

// Keep image context distinct from prose. Fern the settler is not a fern,
// and a harvested log and a tree in a gathering instruction have different pages.
export const villagers = [
  "Fern",
  "Moss",
  "Ivy",
  "Briar",
  "Clover",
  "Hazel",
  "Juniper",
  "Ash",
  "Willow",
];
export const characters = new Map([
  ...contacts.map((c) => [c.name, "contact:" + c.kind] as const),
  ...villagers.map((name) => [name, "contact:" + name.toLowerCase()] as const),
] as [string, string][]);
const words = new Map<string, string>(),
  pictures = new Map<string, string>();
function word(id: string, ...names: string[]) {
  for (const name of names) if (name) words.set(name.toLowerCase(), id);
}
for (const [k, item] of Object.entries(kitRecipes)) {
  word("kit:" + k, item.name);
  pictures.set(paintedName("kit-" + k), "kit:" + k);
}
for (const gem of gems) {
  word("gem:" + gem, gem);
  pictures.set(gem, "gem:" + gem);
}
for (const k of regions) {
  word("region:" + k, valley[k].name, provinces[k].set);
  pictures.set(valley[k].art, "region:" + k);
}
for (const a of animals) {
  word("animal:" + a.id, a.name);
  pictures.set(a.id, "animal:" + a.id);
}
for (const [id, b] of Object.entries(beasts)) {
  word("enemy:" + id, b[0]);
  pictures.set(artFor(id as keyof typeof beasts), "enemy:" + id);
}
for (const [k, name] of Object.entries(goods)) {
  word("good:" + k, name);
  pictures.set(paintedName(k), "good:" + k);
}
for (const [k, item] of Object.entries(catalog)) {
  word("item:" + k, item.name);
  pictures.set("avatar-" + k, "item:" + k);
}
for (const [key, s] of Object.entries(smithRecipes)) {
  if (s.art) pictures.set(s.art, "recipe:" + key);
  word("recipe:" + key, s.name);
}
for (const [k, plan] of Object.entries(plans)) {
  word("plan:" + k, plan[0]);
  pictures.set(paintedName(k), "plan:" + k);
}
for (const [k, list] of Object.entries(furnishings)) {
  list.forEach((label, i) => {
    const id = "furnishing:" + k + ":" + i;
    pictures.set(paintedName(roomArt(k + "-" + i)), id);
    if (i === 0 && (k === "house" || k === "tent")) word(id, label);
  });
}
for (const k of materials) {
  word("material:" + k, materialName(k));
  pictures.set(paintedName(materialArt[k]), "material:" + k);
}
for (const id of ["axe", "hammer", "pickaxe", "spear", "bow"])
  word("item:" + id, id);
for (const id of ["tree", "grass", "rock", "herb", "mushroom", "boar", "buck"])
  word("resource:" + id, id);
for (const id of ["rabbit", "deer"]) word("animal:" + id, id);
for (const id of [
  "farm",
  "forge",
  "market",
  "tent",
  "tower",
  "bench",
  "rack",
  "crate",
  "hall",
  "furnace",
  "kiln",
  "weaver",
])
  word("plan:" + id, id);
word("material:wood", "log", "timber");
word("material:ore", "ironstone");
word("currency:gold", "gold");
word("resource:copperOre", "copper seam");
word("resource:tinOre", "tin seam");
word("resource:pineResin", "standing pine");
word("lighting:campfire", "campfire");
word("system:military", "wall");
word("contact:founder", "founder");
for (const [name, id] of characters)
  if (!words.has(name.toLowerCase())) word(id, name);
for (const [sprite, id] of Object.entries({
  gold: "currency:gold",
  hero0: "system:town",
  wall: "system:military",
  campfire: "lighting:campfire",
  "kit-bow": "item:bow",
  "hide-bed": "furnishing:tent:0",
  "hide-tent": "plan:tent",
  "log-crate": "plan:crate",
  "wood-coffer": "plan:storehouse",
  "clay-furnace": "plan:furnace",
  "hide-rack": "plan:rack",
  "split-bench": "plan:bench",
  "reed-weaver": "plan:weaver",
  "stone-anvil": "furnishing:forge:0",
}))
  pictures.set(sprite, id);
for (const province of Object.values(provinces)) {
  for (const [i, item] of province.pieces.entries())
    pictures.set(
      province.prefix + "-" + ["hat", "body", "gloves", "boots"][i],
      "item:" + item,
    );
}
for (const c of contacts) pictures.set(c.sprite, "contact:" + c.kind);
export const referenceIds = () => [
  ...new Set([...words.values(), ...pictures.values()]),
];
const escapePattern = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const matcher = new RegExp(
  "\\b(?:" +
    [...words.keys()]
      .sort((a, b) => b.length - a.length)
      .map(escapePattern)
      .join("|") +
    ")s?\\b",
  "gi",
);
export function mention(text: string, offset: number, full: string) {
  const lower = text.toLowerCase();
  if (
    characters.has(text) &&
    !/(?:\d|gather|harvest|collect|cut|plant|raw|river|wild)\s+$/i.test(
      full.slice(0, offset),
    )
  )
    return characters.get(text);
  return words.get(lower) ?? words.get(lower.replace(/s$/, ""));
}
function mark(el: HTMLElement, id: string, label: string) {
  el.dataset.atlas = id;
  el.setAttribute("role", "link");
  el.tabIndex = 0;
  el.setAttribute("aria-label", "Atlas · " + label);
  el.title = "Open in Atlas · " + label;
}
const href = (id: string) =>
  "/atlas#/map/" + encodeURIComponent(id).replaceAll("%3A", ":");
export function decorateAtlas(root: HTMLElement) {
  for (const cell of root.querySelectorAll<HTMLElement>(
    ".cell[data-item],.slot[data-item],.service-equipped[data-item]",
  )) {
    const item = cell.dataset.item!;
    if (
      cell.querySelector(".atlas-corner") ||
      (!isMaterial(item) && !Object.hasOwn(catalog, item))
    )
      continue;
    const id = (isMaterial(item) ? "material:" : "item:") + item;
    const a = document.createElement("a");
    a.className = "atlas-corner";
    a.href = href(id);
    a.target = "_blank";
    a.rel = "noopener";
    a.dataset.atlas = id;
    a.setAttribute(
      "aria-label",
      "Open " +
        (isMaterial(item)
          ? materialName(item)
          : catalog[item as keyof typeof catalog].name) +
        " in Atlas",
    );
    a.title = a.getAttribute("aria-label")!;
    cell.append(a);
  }

  for (const image of root.querySelectorAll<HTMLImageElement>("img")) {
    const cell = image.closest<HTMLElement>("[data-item]");
    const material =
      image.closest<HTMLElement>("[data-material]")?.dataset.material;
    const sprite = image
      .getAttribute("src")
      ?.match(/\/art\/([^/]+)\.webp$/)?.[1];
    const item = cell?.dataset.item;
    const label =
      image.alt ||
      image.title ||
      image.closest("[data-tip]")?.getAttribute("data-tip") ||
      "";
    let id =
      material && isMaterial(material)
        ? "material:" + material
        : sprite
          ? pictures.get(sprite)
          : undefined;
    if (item && isMaterial(item)) id = "material:" + item;
    else if (
      item &&
      Object.hasOwn(catalog, item) &&
      (!id || !id.startsWith("recipe:"))
    )
      id = "item:" + item;
    if (image.classList.contains("resident-portrait")) {
      const name = image.parentElement
        ?.querySelector("strong,b")
        ?.textContent?.trim()
        .split(/ [·(]/)[0];
      id = (name && characters.get(name)) || id;
    }
    if (
      image.closest(".member-row.is-active") &&
      image.parentElement?.querySelector("strong")?.textContent === "Founder"
    )
      id = "contact:founder";
    const explicit =
      image.closest<HTMLElement>("[data-record]")?.dataset.record;
    if (explicit) id = explicit;
    if (image.closest("a,[data-atlas],button:disabled,.ec-nav") || !id)
      continue;
    if (
      image.closest("button") &&
      !image.closest(
        ".checklist,.invite-cost,.tracker-person,.ingredient,.quest-entry,.ec-cost,[data-material],.roll-entry .resident-portrait",
      )
    )
      continue;
    if (cell?.matches(".cell,.service-equipped,[data-tool-slot],[data-slot]")) continue;
    mark(image, id, label || id.split(":").at(-1)!);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const text = walker.currentNode as Text,
      parent = text.parentElement;
    if (
      !parent ||
      !text.data.trim() ||
      parent.closest(
        "a,[data-atlas],input,textarea,select,script,style,svg,kbd,code,label,[contenteditable],.game-settings,.binding-panel,.gear-socket,.service-equipped",
      )
    )
      continue;
    if (
      parent.closest("button") &&
      !parent.closest(
        ".quest-tip,.checklist,.quest-entry,.goal-next,.tracker-person,.objective-entry strong,.roll-entry strong,.ingredient",
      )
    )
      continue;
    nodes.push(text);
  }
  for (const text of nodes) {
    const full = text.data;
    let from = 0;
    const fragment = document.createDocumentFragment();
    for (const match of full.matchAll(matcher)) {
      const name = match[0],
        id = mention(name, match.index, full);
      if (!id) continue;
      fragment.append(full.slice(from, match.index));
      const a = document.createElement("a");
      a.href = href(id);
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = name;
      a.dataset.atlas = id;
      a.title = "Open in Atlas · " + name;
      fragment.append(a);
      from = match.index + name.length;
    }
    if (from) {
      fragment.append(full.slice(from));
      text.replaceWith(fragment);
    }
  }
}

export function bindAtlas(show: (url:string)=>void) {
  function visit(event: Event) {
    const link = (event.target as Element)?.closest?.<HTMLElement>(
      '[data-atlas],a[href="/atlas"],a[href^="/atlas#"]',
    );
    if (!link || link.closest("#atlas-dialog")) return;
    event.stopPropagation();
    event.preventDefault();
    show(link.dataset.atlas?href(link.dataset.atlas):link.getAttribute("href")!);
  }
  window.addEventListener(
    "pointerdown",
    (e) => {
      if ((e.target as Element).closest?.(".atlas-corner")) e.stopPropagation();
    },
    true,
  );
  window.addEventListener("click", visit, true);
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" || e.key === " ") visit(e);
    },
    true,
  );
}
