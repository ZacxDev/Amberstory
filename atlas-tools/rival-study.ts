import { preset } from "../playtest.ts";
import { addSoloNeighbor, tick } from "../world.ts";
import { dayTicks, seasonDays } from "../clock.ts";
import { drain } from "../feedback.ts";
import { forestReserve } from "../rivals.ts";
import { rivalHistory } from "../rival-history.ts";
import { prepareTown } from "./town-study.ts";

export function rivalStudy() {
  const w = preset("town").world;
  addSoloNeighbor(w, true);
  prepareTown(w);
  function record(id: string, ticks: number) {
    const r = rivalHistory(w, id);
    for (let i = 0; i < ticks; i++) {
      tick(w);
      r.observe();
      drain(w);
    }
    return r.read();
  }
  // The preset opens 80 ticks after dawn. Keep the world’s actual calendar.
  const weeks = ["spring", "summer", "autumn", "winter"].map((id, i) =>
    record(id, (i + 1) * dayTicks * seasonDays - w.t),
  );
  return weeks;
}
export function shortage() {
  const w = preset("town").world;
  addSoloNeighbor(w, true);
  w.mobs = [];
  for (const p of w.players.filter((p) => p.bot)) {
    p.wood = p.storage.wood = 0;
    p.storage.fiber = 10;
  }
  const floor = forestReserve(w).floor;
  let trees = 0;
  for (const n of w.nodes)
    if (
      ["tree", "branch"].includes(n.kind) &&
      (n.zone !== "Deepwood" || (n.kind === "tree" && ++trees > floor + 3))
    )
      n.ready = dayTicks;
  const r = rivalHistory(w, "shortage");
  for (let i = 0; i < 3600; i++) {
    tick(w);
    r.observe();
    drain(w);
  }
  return r.read();
}
