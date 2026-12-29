import { readFileSync } from "node:fs";
import { z } from "zod";
import { names } from "./geography.ts";

const n = z.number().finite();
const counter = z.number().int().nonnegative();
const code = z
  .string()
  .max(60)
  .regex(/^[a-zA-Z0-9 /-]+$/);
const stock = z.object({
  wood: counter,
  stone: counter,
  food: counter,
  fiber: counter,
});
const actor = z.object({
  id: counter.max(3),
  zone: code,
  x: n,
  y: n,
  hp: n,
  hunger: n,
  rest: n,
  stamina:n.min(0).max(100).optional(),
  effort:z.object({spent:n,denied:counter,exhausted:counter,counters:counter,blocked:counter,dodged:counter,taken:n,work:counter}).optional(),
  dead: z.boolean(),
});
const change = z.tuple([
  counter,
  z.enum(["harvest", "fall", "respawn", "crossing", "knockback"]),
  code,
  code,
  n,
]);
const report = z.object({
  mode: z.enum(["campaign", "playtest"]),
  speed: n,
  paused: z.boolean(),
  day: counter,
  hour: counter,
  minute: counter,
  hero: actor,
  handoffs: z.object({ asked: counter, given: counter, waitTicks: counter }).optional(),
  forest: z.object({ total: counter, standing: counter, floor: counter }),
  rivals: z
    .array(
      actor.extend({
        stock,
        goals: stock,
        tools: z.object({
          axe: counter,
          pickaxe: counter,
          hammer: counter,
          spear: counter,
        }),
        workers: counter,
        underAttack: z.boolean(),
        hungryResidents: counter,
        carriedFood: counter,
        storedFood: counter,
        people: counter,
        projects: counter,
        logging: counter,
        node: n,
        target: z.tuple([n, n]).nullable(),
        intent: z
          .object({
            since: counter,
            action: code,
            reason: code,
            resource: code.optional(),
            destination: code.optional(),
          })
          .optional(),
        events: z.array(change).max(4),
      }),
    )
    .max(3),
});
const chunk = z.object({
  event: z.literal("game-v1"),
  session: z.string().max(100),
  tick: counter,
  at: counter,
  time: z.iso.datetime(),
  node: counter,
  depth: counter.min(1).max(24),
  result: z.string().max(100),
});
export function gameSnapshots(log: string, now = Date.now(), history = false) {
  const lines = log.split("\n");
  const samples = [];
  let session: string | undefined,
    mode: string | undefined,
    last = Infinity;
  for (
    let i = lines.length - 1;
    i >= 0 && samples.length < (history ? 12 : 1);
    i--
  ) {
    if (!lines[i].includes('"game-v1"')) continue;
    try {
      const end = chunk.parse(JSON.parse(lines[i]));
      if (end.node !== end.depth - 1 || end.depth > i + 1) continue;
      const parts = lines
        .slice(i + 1 - end.depth, i + 1)
        .map((s) => chunk.parse(JSON.parse(s)));
      if (
        !parts.every(
          (c, j) =>
            c.node === j &&
            c.depth === end.depth &&
            c.at === end.at &&
            c.session === end.session &&
            c.tick === end.tick,
        )
      )
        continue;
      const data = report.parse(
        JSON.parse(parts.map((c) => c.result).join("")),
      );
      if (session !== undefined && session !== end.session) continue;
      if (end.tick > last || (mode !== undefined && mode !== data.mode)) break;
      session = end.session;
      mode = data.mode;
      last = end.tick;
      const age = now - Date.parse(end.time);
      samples.push({
        status: age >= 0 && age < 45000 ? "recent" : "stale",
        observedAt: end.time,
        tick: end.tick,
        ...data,
        rivals: data.rivals.map((a) => ({
          ...a,
          name: names[a.id],
          events: a.events.map(([tick, event, from, to, distance]) => ({
            tick,
            event,
            from,
            to,
            distance,
          })),
        })),
      });
      i -= end.depth - 1;
    } catch {
      /* A partial or malformed report cannot supersede a complete one. */
    }
  }
  return samples.reverse();
}
export function readGame(history = false) {
  const files = ["previous", "game"].map((name) => {
    try {
      return readFileSync(
        new URL("./.diagnostics/" + name + ".ndjson", import.meta.url),
        "utf8",
      );
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
      return "";
    }
  });
  const samples = gameSnapshots(files.join("\n"), Date.now(), history);
  const latest = samples.at(-1);
  if (!latest)
    return {
      status: "unavailable",
      message:
        "No local solo report yet. Open the updated game with local diagnostics enabled.",
    };
  return history
    ? {
        status: latest.status,
        observedAt: latest.observedAt,
        mode: latest.mode,
        samples,
      }
    : latest;
}
