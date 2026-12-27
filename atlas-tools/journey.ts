// Where in the game does a player first meet each thing, and so each claim?
// The stops are the scripted main route, which the real game plays through. A
// record belongs to the first stop where the game's own locks, stations and
// materials allow it. Nothing here is placed by hand except the region rule.
import { chapterFor } from "../chapters.ts";
import { toolSlots } from "../equipment.ts";
import { mainProgression, type Row } from "../progression-quantities.ts";
import { progressionRules } from "../progression-rules.ts";
import { quests, type QuestId } from "../quest-rewards.ts";
import { smithRecipes } from "../smith-patterns.ts";
import { knowsRecipe } from "../unlocks.ts";
import { unlock } from "../construction.ts";
import { patches, sources as wildSources, type Good } from "../field-data.ts";
import { plans, type Kind, type Player } from "../world.ts";
import type { ClaimRecord } from "./foundation.ts";
import type { AtlasNode } from "./graph.ts";
import { picture } from "./pictures.ts";

export type Stop = {
  id: string;
  title: string;
  chapter: string;
  part: string; // the chapter, or chapters that the route moves between
  quests: string[]; // record IDs
  records: string[]; // first met here
  claims: string[]; // first met here
  picture: string; // a sprite in public/art
  hint?: string; // what to do, where no quest says it
  needs: Record<string, number>; // raw materials for the step
  builds: string[]; // stations raised on the way
};
export type Journey = {
  stops: Stop[];
  // Claims about the game as a whole, such as how things grow back.
  throughout: string[];
  // The claim's own stop, then the others where it comes up.
  meets: Record<string, string[]>;
  pictures: Record<string, string>; // record to sprite
};
type Edge = { from: string; to: string; kind: string };

// A region is reached with the quest that sends the player there.
const arrivals: Record<string, QuestId | undefined> = {
  town: "gather_axe", Outskirts: "explore", Crossroads: "pip",
  Willowfen: "copperFind", Deepwood: "ore", Ridge: undefined,
};
const later = "later";
// The face of each step of the route, and what to do where no quest says it.
const faces: Record<string, [art: string, hint?: string]> = {
  axe: ["status-wood-flint"], pickaxe: ["status-stone-flint"], hammer: ["hammerHead"], rack: ["hide-rack"],
  spear: ["spearPoint"], "first tent": ["hide-tent"], Fern: ["hide-bed"], "weaver and basket": ["basket"],
  "second tent": ["hide-tent"], Reed: ["trail-sign-Outskirts"], bench: ["split-bench"], "gear workshop": ["stone-haft"],
  "first gear": ["stone-club"], furnace: ["clay-furnace"], copper: ["copper"],
  "copper workshop": ["fitting", "Upgrade a gear workshop to Tier 2 so it can work copper."],
  "copper gear": ["copper-spear"],
  "alloy furnace": ["furnace-hot", "Upgrade the furnace to Tier 2 so it can smelt tin and mix bronze."],
  tin: ["tinOre"], bronze: ["bronze"],
  "bronze workshop": ["bronze-bench", "Upgrade a gear workshop to Tier 3 so it can work bronze."],
  "bronze gear": ["bronze-spear"], Moss: ["kit-bow"], arrows: ["kit-arrows"],
  "third tent": ["hide-tent", "Raise another tent so the next resident has a bed."],
  fletcher: ["flint-knife"], storehouse: ["wood-coffer"], farm: ["farm"], cottage: ["timber-house"], Pip: ["crop-crate"],
  Ember: ["house-1"], forge: ["forge"], "Ember blade": ["ironPoint"],
};
// Handled by kitRecipes under another name than their rule.
const patterns = ["mail", "gauntlets", "greaves", "sabatons"];

export function journey(nodes: AtlasNode[], edges: Edge[], claims: ClaimRecord[], byRecord: Record<string, string[]>): Journey {
  const open: Set<string>[] = [], stations: Map<string, number> = new Map();
  const rows: Row[] = [];
  mainProgression(undefined, undefined, (row: Row, p: Player) => {
    const i = rows.push(row) - 1;
    const gates = new Set<string>();
    for (const k of Object.keys(plans) as Kind[]) if (!unlock(p, k)) gates.add("plan:" + k);
    for (const r of progressionRules()) {
      const id = r.makes.slice(2);
      if (knowsRecipe(p, id)) gates.add("know:" + id);
    }
    open.push(gates);
    for (const b of p.buildings)
      for (let level = 1; level <= b.level; level++)
        if (!stations.has(`s:${b.kind}:${level}`)) stations.set(`s:${b.kind}:${level}`, i);
  });
  const end = rows.length; // after the main route
  const when = (test: (gates: Set<string>) => boolean) => {
    const i = open.findIndex(test);
    // A lock seen open after a stop was opened by that stop.
    return i < 0 ? end : i;
  };
  const stopOf = (q?: QuestId) => {
    const i = q ? rows.findIndex((r) => r.quests.includes(q)) : -1;
    return i < 0 ? end : i;
  };

  // Raw goods arrive with the first stop that needs them. Other wild goods are
  // there from the start.
  const at = new Map<string, number>(stations);
  const rules = progressionRules().filter((r) => !r.id.startsWith("mine:"));
  const made = new Set(rules.map((r) => r.makes));
  const mines: Record<string, QuestId> = { copperOre: "copperFind", tinOre: "firstTin", ore: "ore" };
  for (const r of rules)
    for (const need of r.needs)
      if (need.startsWith("m:") && !made.has(need) && !at.has(need)) {
        const k = need.slice(2) as keyof Row["need"];
        const used = rows.findIndex((row) => row.need[k]);
        at.set(need, k in mines ? stopOf(mines[k]) : used < 0 ? 0 : used);
      }
  // What a hunt or a walk yields, whether or not a recipe wants it yet.
  for (const k of ["bone", "antler", "flightFeather", "rawSinew", "rawMeat"]) at.set("m:" + k, stopOf("hunt"));
  for (const k of ["branch", "pebble"]) at.set("m:" + k, 0);
  // Each metal is met with the quest for its first pour.
  for (const [k, q] of [["copper", "firstCopper"], ["tin", "firstTin"], ["bronze", "firstBronze"]] as const)
    at.set("m:" + k, stopOf(q));
  // Tools assembled on the route are met when their quest asks for them.
  for (const t of toolSlots) at.set("t:" + t, stopOf(`craft_${t}` as QuestId));
  // What the route builds or assembles keeps that stop, even if the parts for it
  // were at hand before.
  const fixed = new Set(at.keys());
  // Taught late, though the parts are at hand earlier.
  const taught = new Set(["arrow", "bow", ...patterns]);
  const gate = (id: string, makes: string) => {
    if (id.startsWith("build:")) {
      const kind = id.split(":")[1];
      return id.endsWith(":1") ? when((g) => g.has("plan:" + kind)) : 0;
    }
    const k = makes.slice(2);
    if (["arrowShaft", "arrowPoint", "fletching", "bowStave", "bowstring"].includes(k))
      return when((g) => g.has("know:arrow"));
    if (id.startsWith("kit:") || taught.has(k)) return when((g) => g.has("know:" + k));
    return 0;
  };
  const rule = new Map<string, number>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const r of rules) {
      const needs = r.needs.map((n) => at.get(n) ?? Infinity);
      const i = Math.max(gate(r.id, r.makes), ...needs, 0);
      if (i < (rule.get(r.id) ?? Infinity)) rule.set(r.id, i), (changed = true);
      if (!fixed.has(r.makes) && i < (at.get(r.makes) ?? Infinity)) at.set(r.makes, i), (changed = true);
    }
  }

  // Records in the Atlas, by the kind of thing they are.
  const zone = new Map(edges.filter((e) => e.kind === "hosts" && e.from.startsWith("region:"))
    .map((e) => [e.to, e.from.slice(7)]));
  const product = (n: AtlasNode) => String(n.details.output ?? n.id.split(":").at(-1));
  const cost = (n: AtlasNode) => {
    const list = Object.keys((n.details.cost as object) ?? {});
    return Math.max(0, ...list.map((k) => at.get("m:" + k) ?? 0));
  };
  function place(n: AtlasNode): number | undefined {
    const [kind, ...rest] = n.id.split(":"), key = rest.join(":");
    if (zone.has(n.id)) return stopOf(arrivals[zone.get(n.id)!]);
    if (kind === "animal") return stopOf(arrivals[String(n.details.region ?? (key === "rabbit" ? "town" : "Outskirts"))]);
    if (kind === "currency") return stopOf("reed");
    if (kind === "material") return at.get("m:" + key);
    if (kind === "recipe") {
      const id = key.replace(/^drySinew$/, "dry").replace(/^roastMeat$/, "camp:food");
      return rule.get(id) ?? rule.get("camp:" + key) ?? at.get("m:" + product(n)) ?? at.get("t:" + product(n));
    }
    if (kind === "kit") return rule.get("kit:" + key);
    if (kind === "plan") return at.get(`s:${key}:1`);
    if (kind === "resource") return at.get("m:" + ({ tree: "wood", rock: "stone", grass: "fiber", bird: "flightFeather",
      boar: "hide", buck: "antler", pineResin: "treeResin", mushroom: "food", herb: "food" }[key] ?? key)) ?? 0;
    // Market Day goods come from King's Crossing, the rest from a wild patch or
    // from a creature of the wilds.
    if (kind === "good") {
      const patch = patches[key as Good]?.[0];
      return stopOf(patch ? arrivals[patch] : /Market/.test(wildSources[key as Good] ?? "") ? "pip" : "explore");
    }
    // Creatures with no region of their own come at night.
    if (kind === "enemy") return stopOf("tent");
    if (kind === "furnishing") return at.get(`s:${rest[0]}:1`);
    if (kind === "lighting") return key === "hearth-light" ? at.get("s:house:1") : cost(n);
    if (kind === "surface") return 0;
    if (kind === "gem") return at.get("s:jeweler:1");
    if (kind === "item") {
      const forms = Object.entries(smithRecipes).filter(([, r]) => r.id === key).map(([id]) => rule.get(id) ?? end);
      return Math.min(at.get("t:" + key) ?? end, ...forms);
    }
    if (kind === "project")
      return Math.max(...(n.details.inputs as string[]).map((g) => spots.get("good:" + g) ?? end));
  }
  const spots = new Map<string, number>();
  for (const pass of [0, 1])
    for (const n of nodes)
      if (byRecord[n.id] && (n.id.startsWith("project:") ? pass : !pass)) {
        const i = place(n);
        if (i !== undefined) spots.set(n.id, Math.min(i, end));
      }

  const known = new Set(nodes.map((n) => n.id));
  const stops: Stop[] = rows.map((row, i) => {
    const [art, hint] = faces[row.step] ?? [];
    if (!art) throw Error(`New step "${row.step}" on the route: give it a picture in atlas-tools/journey.ts`);
    return {
    id: "stop-" + (i + 1),
    title: row.step[0].toUpperCase() + row.step.slice(1),
    chapter: row.quests.length ? chapterFor(row.quests[0]).title : "",
    quests: row.quests.map((q) => "quest:" + q).filter((q) => known.has(q)),
    part: "", records: [], claims: [], picture: art, hint,
    needs: Object.fromEntries(Object.entries(row.need)),
    builds: [...stations].filter(([id, at]) => at === i && id.endsWith(":1")).map(([id]) => "plan:" + id.split(":")[1]),
    };
  });
  const done = new Set(rows.flatMap((r) => r.quests));
  stops.push({
    id: later, title: "After the ember blade", chapter: "",
    quests: (Object.keys(quests) as QuestId[]).filter((q) => !done.has(q)).map((q) => "quest:" + q),
    part: "", records: [], claims: [], picture: "settlement-town", needs: {}, builds: [],
    hint: "Side quests, and what opens up once the main route is done.",
  });
  // A stop without a quest of its own continues the chapter before it.
  stops.forEach((s, i) => (s.chapter ||= stops[i - 1]?.chapter ?? ""));
  // The route goes back and forth between some chapters. Those share one part.
  for (let i = 0; i < stops.length; ) {
    let last = i;
    for (let k = i; k <= last; k++)
      last = Math.max(last, stops.findLastIndex((s) => s.chapter === stops[k].chapter));
    const run = stops.slice(i, last + 1), name = [...new Set(run.map((s) => s.chapter))].join(" · ");
    for (const s of run) s.part = name;
    i = last + 1;
  }
  for (const [id, i] of spots) stops[i].records.push(id);

  const throughout: string[] = [], meets: Journey["meets"] = {};
  for (const c of claims) {
    const found = c.records.filter((r) => spots.has(r));
    // A claim is met with the things it labels. Mentions elsewhere come after.
    const own = found.filter((r) => byRecord[r][0] === c.id);
    const list = [...new Set((own.length ? own : found).map((r) => spots.get(r)!))].sort((a, b) => a - b);
    if (!list.length) {
      throughout.push(c.id);
      continue;
    }
    stops[list[0]].claims.push(c.id);
    const others = [...new Set(found.map((r) => spots.get(r)!))].filter((i) => i !== list[0]).sort((a, b) => a - b);
    meets[c.id] = [list[0], ...others].map((i) => stops[i].id);
  }
  const pictures: Journey["pictures"] = {};
  for (const n of nodes) {
    const name = picture(n);
    if (name) pictures[n.id] = name;
  }
  return { stops, throughout, meets, pictures };
}
