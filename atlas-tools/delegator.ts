import type { CampaignCheck } from "./campaign.ts";
import { command, tick, type World } from "../world.ts";

export function handoff(w: World): CampaignCheck {
  const p = w.players[0];
  const result = (
    status: CampaignCheck["status"],
    detail: string,
  ): CampaignCheck => ({
    id: "delegator",
    title: "Delegator · Fern leads while the founder works",
    status,
    detail: "Seed " + w.terrain.seed + " · " + detail,
  });
  try {
    const fern = p.residents.find((r) => r.name === "Fern");
    if (!fern)
      return result("review", "The builder route did not recruit Fern.");
    command(w, p, { op: "switchCharacter", i: fern.id });
    if (p.controlledCharacterId !== fern.id || !p.founder)
      return result("fail", "Fern could not take control. " + p.notice);
    const founder = p.founder;
    command(w, p, { op: "founderTown", key: "food" });
    const start = w.t,
      before = p.storage.food;
    const at = { x: p.x, y: p.y };
    command(w, p, { op: "go", x: 0, y: 0 });
    let hauled = false;
    for (let n = 0; n < 2500; n++) {
      tick(w);
      if (p.controlledCharacterId !== fern.id)
        return result("review", "Control changed before delivery.");
      if (founder.cargo?.kind === "food") hauled = true;
      if (hauled && !founder.cargo && p.storage.food > before) break;
    }
    if (!hauled || founder.cargo || p.storage.food <= before)
      return result(
        "review",
        "No observed founder delivery within 2,500 ticks. Last activity · " +
          founder.status,
      );
    if (p.x === at.x && p.y === at.y)
      return result("review", "Fern remained at the origin of the move order.");
    const stock = p.storage.food;
    command(w, p, { op: "switchCharacter", i: founder.id });
    if (p.controlledCharacterId != null || p.storage.food !== stock)
      return result(
        "fail",
        "Returning control to the founder changed storage or failed.",
      );
    return result(
      "pass",
      "After building a tower, took control of Fern and ordered the founder to forage. Stored food rose from " +
        before +
        " to " +
        stock +
        " in " +
        (w.t - start) +
        " ticks. Switching back preserved the stock.",
    );
  } catch (error) {
    return result(
      "review",
      "Builder route stopped · " +
        (error instanceof Error ? error.message : "unknown action"),
    );
  }
}
