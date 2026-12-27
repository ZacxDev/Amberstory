// A read-only projection of the journal rules. A quest is a useful waypoint
// for a structure, assignment or delivery. Its historical credit alone cannot
// tell us whether that structure, worker or delivery is still present.
import { toolNames } from "./axe-model.ts";
import { chapterFor } from "./chapters.ts";
import { isTool } from "./equipment.ts";
import { available, isMaterial, materialName } from "./inventory.ts";
import {
  buildQuests,
  prize,
  questIds,
  rewardText,
  type QuestId,
} from "./quest-rewards.ts";
import { contacts, furnishings } from "./rooms.ts";
import { contactRules, met, questRules, type Need } from "./unlock-rules.ts";
import { plans, type Kind, type Player } from "./world.ts";

export type QuestEdge = { from: QuestId; to: QuestId; alternative: boolean };
export type Requirement = {
  label: string;
  met?: boolean;
  atlas?: string;
  quest?: QuestId;
  any?: Requirement[];
  all?: Requirement[];
};

const people: Partial<Record<string, QuestId>> = {
  fern: "fern",
  reed: "reed",
  moss: "moss",
};
const assignments: Partial<Record<string, QuestId>> = {
  farm: "farmer",
  forge: "smith",
};
const furnishingQuests: Partial<Record<string, QuestId>> = {
  "farm-2": "produce",
  "house-0": "bed",
  "house-1": "hearth",
  "tent-0": "bedroll",
};
function nameOf(key: string) {
  return (
    contacts.find((c) => c.kind === key)?.name ??
    key[0].toUpperCase() + key.slice(1)
  );
}

function describe(n: Need, p?: Player): Requirement {
  const status = p ? { met: met(p, n) } : {};
  if ("any" in n)
    return {
      ...status,
      label: "Any one",
      any: n.any.map((item) => describe(item, p)),
    };
  if ("all" in n)
    return {
      ...status,
      label: "All of these",
      all: n.all.map((item) => describe(item, p)),
    };
  if ("quest" in n)
    return {
      ...status,
      label: prize(n.quest).title,
      quest: n.quest,
      atlas: "quest:" + n.quest,
    };
  if ("built" in n)
    return {
      ...status,
      label: plans[n.built][0] + (n.tier ? " · Tier " + n.tier : ""),
      atlas: "plan:" + n.built,
      quest: buildQuests[n.built],
    };
  if ("person" in n) {
    // The fletcher vacancy is filled first, the job is trained afterwards.
    if (n.person === "fletcher")
      return {
        ...status,
        label: "Welcome a settler to train as fletcher",
        atlas: "job:fletcher",
      };
    return {
      ...status,
      label: (n.working ? "Assign " : "Recruit ") + nameOf(n.person),
      atlas: "contact:" + n.person,
      quest: n.working
        ? assignments[n.person]
        : (people[n.person] ?? contactRules[n.person]?.quest),
    };
  }
  if ("made" in n)
    return {
      ...status,
      label: "Craft " + toolNames[n.made],
      quest: `craft_${n.made}`,
      atlas: "item:" + n.made,
    };
  if ("delivery" in n)
    return {
      ...status,
      label: "First farm delivery",
      quest: "harvest",
      atlas: "quest:harvest",
    };
  if ("furniture" in n) {
    const [kind, index] = n.furniture.split("-");
    return {
      ...status,
      label: furnishings[kind][Number(index)] + " · " + plans[kind as Kind][0],
      atlas: `furnishing:${kind}:${index}`,
      quest: furnishingQuests[n.furniture],
    };
  }
  if ("openBed" in n)
    return { ...status, label: "One free bed", atlas: "system:town" };
  if ("beds" in n)
    return {
      ...status,
      label: "Resident beds ×" + n.beds,
      atlas: "system:town",
    };
  if ("townLevel" in n)
    return {
      ...status,
      label: "Town level " + n.townLevel,
      atlas: "system:town",
    };
  if ("residents" in n)
    return {
      ...status,
      label: "Residents ×" + n.residents,
      atlas: "system:town",
    };
  if ("pattern" in n) return { ...status, label: "Pattern · " + n.pattern };
  if ("home" in n)
    return {
      ...status,
      label: nameOf(n.home) + " at home",
      atlas: "contact:" + n.home,
    };
  if ("wall" in n) return { ...status, label: "Standing town wall" };
  if ("lamp" in n) return { ...status, label: "A light placed" };
  return {
    ...status,
    label: {
      sandbox: "Sandbox mode",
      campaign: "Campaign mode",
      legacy: "Legacy world",
      story: "Story mode",
      bot: "Automated town",
      oldSmith: "Established smith in an older world",
    }[n.flag],
  };
}

// Top-level requirements are simultaneous. Keep grouped alternatives intact,
// including multiple ways to satisfy one milestone.
export function requirements(id: QuestId, p?: Player): Requirement[] {
  const rule = questRules[id];
  const list = rule.needs.map((n) => describe(n, p));
  for (const [key, count] of Object.entries(rule.cost ?? {})) {
    if (!isMaterial(key)) continue;
    list.push({
      label: materialName(key) + " ×" + count,
      atlas: "material:" + key,
      ...(p ? { met: available(p, key) >= count } : {}),
    });
  }
  return list;
}

export function questEdges(): QuestEdge[] {
  const edges: QuestEdge[] = [];
  for (const to of questIds) {
    const sources = new Map<QuestId, boolean>();
    function visit(item: Requirement, alternative: boolean) {
      const from = item.quest;
      if (from && from !== to)
        sources.set(from, (sources.get(from) ?? true) && alternative);
      for (const child of item.any ?? []) visit(child, true);
      for (const child of item.all ?? []) visit(child, alternative);
    }
    for (const item of requirements(to)) visit(item, false);
    for (const [from, alternative] of sources)
      edges.push({ from, to, alternative });
  }
  return edges;
}

// Only walk the caller's edges. The journal supplies its revealed subgraph,
// so an undiscovered intermediate quest cannot leak through a highlight.
export function questTrace(
  id: QuestId,
  direction: "up" | "down",
  edges: QuestEdge[],
): Set<QuestId> {
  const found = new Set<QuestId>();
  const pending = [id];
  while (pending.length) {
    const here = pending.pop()!;
    for (const edge of edges) {
      const from = direction === "up" ? edge.to : edge.from;
      const to = direction === "up" ? edge.from : edge.to;
      if (from !== here || to === id || found.has(to)) continue;
      found.add(to);
      pending.push(to);
    }
  }
  return found;
}

export function questSearchText(id: QuestId): string {
  const chapter = chapterFor(id);
  const terms = [
    id.replaceAll("_", " "),
    chapter.title,
    chapter.steps[id],
    prize(id).title,
    rewardText(id),
  ];
  const tool = id.split("_")[1];
  if (isTool(tool)) terms.push(toolNames[tool]);
  for (const [kind, q] of Object.entries(buildQuests))
    if (q === id) terms.push(plans[kind as Kind][0]);
  for (const c of contacts)
    if (contactRules[c.kind]?.quest === id) terms.push(c.name, c.role);
  if (id === "fletcher") terms.push("Ivy");
  if (id === "firstShop" || id === "firstGear")
    terms.push("workshop", plans.haft[0], plans.leatherworks[0]);
  function mention(item: Requirement) {
    if (!item.atlas?.startsWith("quest:")) terms.push(item.label);
    item.any?.forEach(mention);
    item.all?.forEach(mention);
  }
  requirements(id).forEach(mention);
  return terms.join(" ").toLowerCase();
}
