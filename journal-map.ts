import { questSeen, questTools, type Quest } from "./field-book.ts";
import { questIds, type QuestId } from "./quest-rewards.ts";
import { requirements, type Requirement } from "./quest-graph.ts";
import type { Player } from "./world.ts";

// A map refresh is warranted when a visible objective changes, a claim is
// recorded, or an individual prerequisite changes (including inside any/all).
// The changing world tick and visitor timers must not interrupt pan or search.
function requirementKey(need: Requirement): string {
  const children = need.all ?? need.any;
  return children
    ? children.map(requirementKey).join("")
    : need.met
      ? "1"
      : "0";
}

export function journalMapState(p: Player, items: Quest[], pin: string) {
  const visible = questIds.filter((id) => questSeen(p, items, id));
  const active = visible.filter((id) => !Object.hasOwn(p.questHistory, id));
  const tracked = (items.find((q) => q.key === pin) ?? items[0])?.goal.reward;
  const revision = JSON.stringify([
    pin,
    tracked,
    items.map((q) => [q.key, q.goal.reward]),
    visible.map((id) => [
      id,
      p.questHistory[id],
      requirements(id, p).map(requirementKey),
    ]),
  ]);
  return { visible, active, tracked, revision };
}

export function journalMapActions(
  p: Player,
  items: Quest[],
  pin: string,
  id: QuestId,
) {
  if (!questSeen(p, items, id)) return "";
  if (Object.hasOwn(p.questHistory, id))
    return `<button data-op="record:${id}">Completion record</button>`;
  const matching = items.filter((q) => q.goal.reward === id);
  const offer = matching.find((q) => q.key === pin) ?? matching[0];
  return offer ? questTools(items, pin, offer.key, false) : "";
}
