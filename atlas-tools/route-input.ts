// Observe only the Traditional driver's outer calls. Commands issued by the
// simulation during tick() already run again during replay and must not be logged.
import {
  command as send,
  tick as advance,
  type World,
  type Player,
  type Command,
} from "../world.ts";
import { continueHarvest as hold } from "../tool-fixture.ts";
import { collect as pickup } from "../exchange-fixture.ts";
import type { Stack } from "../inventory.ts";

export type Step = Command | "tick" | "hold" | { collect: Stack["id"] };
type Observer = (step: Step, after: boolean) => void;
const tapes = new WeakMap<World, Observer>();
export function record(w: World, observe: Observer, run: () => void) {
  tapes.set(w, observe);
  try {
    run();
  } finally {
    tapes.delete(w);
  }
}
export function replay(w: World, step: Step) {
  const p = w.players[0];
  if (step === "tick") advance(w);
  else if (step === "hold") hold(w, p);
  else if ("collect" in step) pickup(w, step.collect);
  else send(w, p, step);
}
function perform(w: World, p: Player, step: Step) {
  if (p !== w.players[0]) throw Error("Only the solo founder drives the route");
  const observe = tapes.get(w);
  observe?.(step, false);
  replay(w, step);
  observe?.(step, true);
}
export const tick = (w: World) => perform(w, w.players[0], "tick");
export const command = (w: World, p: Player, c: Command) => perform(w, p, c);
export const collect = (w: World, id: Stack["id"]) =>
  perform(w, w.players[0], { collect: id });
export const continueHarvest = (w: World, p: Player) => perform(w, p, "hold");
