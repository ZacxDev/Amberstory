import type { QuestId } from "./quest-rewards.ts";

import type { QuestEdge } from "./quest-graph.ts";
export type CampaignCheckpoint = {
  id: string;
  title: string;
  quest?: QuestId;
  earned?: QuestId[];
  phase: "before" | "after" | "preventive" | "exhausted";
  tick: number;
  objective: string;
  file: string;
};

export function campaignCoverage(
  entries: CampaignCheckpoint[],
  edges: QuestEdge[],
  ids: QuestId[],
) {
  const before = new Map<QuestId, CampaignCheckpoint>(),
    after = new Map<QuestId, CampaignCheckpoint>();
  for (const e of entries) {
    if (!e.quest) continue;
    if (e.phase === "before") before.set(e.quest, e);
    if (e.phase === "after") after.set(e.quest, e);
  }
  const coverage: Partial<Record<QuestId, "both" | "before" | "after">> = {};
  const nearest: Partial<Record<QuestId, QuestId>> = {};
  // Search backwards by graph distance, never by chapter or recording order.
  // A choice of paths can't tell us which branch the player wanted to try.
  const parents = new Map<QuestId, Set<QuestId>>();
  for (const edge of edges) {
    if (edge.alternative) continue;
    const incoming = parents.get(edge.to) ?? new Set();
    incoming.add(edge.from);
    parents.set(edge.to, incoming);
  }
  function ancestor(id: QuestId) {
    const seen = new Set([id]);
    // Stop at the nearest recorded ancestor on EACH required path. At a
    // join, suggest only a save that also contains the other branches.
    const queue = [id],
      matches: QuestId[] = [];
    for (const q of queue) {
      for (const parent of parents.get(q) ?? []) {
        if (seen.has(parent)) continue;
        seen.add(parent);
        if (after.has(parent)) matches.push(parent);
        else queue.push(parent);
      }
    }
    const candidates = matches.filter((q) => {
      const entry = after.get(q)!;
      return (
        !entry.earned?.includes(id) &&
        matches.every(
          (other) =>
            entry.file === after.get(other)!.file ||
            entry.earned?.includes(other),
        )
      );
    });
    // Simultaneous awards can point to exactly the same saved state.
    if (new Set(candidates.map((q) => after.get(q)!.file)).size === 1)
      return candidates[0];
  }
  for (const id of ids) {
    if (before.has(id)) coverage[id] = after.has(id) ? "both" : "before";
    else if (after.has(id)) coverage[id] = "after";
    else {
      const match = ancestor(id);
      if (match) nearest[id] = match;
    }
  }
  return { before, after, coverage, nearest };
}
