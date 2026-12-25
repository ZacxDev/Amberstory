import type { Impact } from "./feedback.ts";

export type Strike = Extract<Impact, { type: "harvest" | "pickup" }> & {
  node: number;
};
type Motion = {
  event: Strike;
  contact: number;
  end: number;
  direction: number;
};

// The blade reaches full extension on pose 4 of 8. Use the actual duration
// of this swing, including gathering speed and fatigue, for both clocks.
export function swingPhase(start: number, end: number, tick: number) {
  return Math.min(
    7,
    Math.max(0, Math.floor((8 * (tick - start)) / Math.max(1, end - start))),
  );
}

export function harvestMotion(burst: (event: Impact) => void) {
  const pending = new Set<Motion>();
  const reactions = new Map<number, Motion>();
  const swings = new Map<number, Strike>();
  let zone = "",
    last = -1;
  function reset(area: string, tick: number) {
    if (area !== zone || tick < last) {
      pending.clear();
      reactions.clear();
      swings.clear();
    }
    zone = area;
    last = tick;
  }
  function add(event: Strike, tick: number) {
    const { swing } = event;
    if (swing) swings.set(swing.player, event);
    const contact = swing ? Math.ceil((swing.start + swing.end) / 2) : tick;
    const duration =
      event.type === "harvest" && event.final
        ? event.source === "tree"
          ? 16
          : 10
        : 6;
    pending.add({
      event,
      contact,
      end: contact + duration,
      direction: swing?.direction ?? 1,
    });
  }
  function frame(tick: number) {
    for (const m of pending) {
      if (tick < m.contact) continue;
      pending.delete(m);
      burst(m.event);
      const prior = reactions.get(m.event.node)?.event;
      if (!prior || (prior.type === "harvest" && !prior.final))
        reactions.set(m.event.node, m);
    }
    for (const [i, m] of reactions) if (tick >= m.end) reactions.delete(i);
    for (const [id, e] of swings) if (tick >= e.swing!.end) swings.delete(id);
  }
  function phase(player: number, end: number, tick: number) {
    const swing = swings.get(player)?.swing;
    if (swing?.end === end) return swingPhase(swing.start, end, tick);
  }
  function reaction(index: number, tick: number) {
    const m = reactions.get(index);
    if (!m) return;
    return {
      progress: (tick - m.contact) / (m.end - m.contact),
      direction: m.direction,
    };
  }
  function waiting(index: number) {
    for (const { event } of pending)
      if (event.node === index && (event.type === "pickup" || event.final))
        return true;
    return false;
  }
  function dropStage(id: number) {
    for (const { event } of pending) if (event.drop === id) return "pending";
    for (const { event } of reactions.values())
      if (event.drop === id && event.type === "harvest" && event.final)
        return "falling";
    return "ready";
  }
  return { reset, add, frame, phase, reaction, waiting, dropStage };
}
