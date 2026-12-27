import { readFileSync } from "node:fs";
import { z } from "zod";
import { slots } from "./equipment.ts";

const label = z.string().max(100);
const number = z.number().finite();
// Treat log entries as untrusted data. Strip unknown fields at every level.
const report = z.object({
  mode: z.enum(["campaign", "playtest"]).default("campaign"),
  member: label,
  sprite: label.optional(),
  memberId: number.optional(),
  hair: label,
  color: label,
  pack: number,
  melee: label.optional(),
  bow: label.optional(),
  arrows: number.optional(),
  issued: z.array(label).max(4),
  equipment: z
    .array(
      z.object({
        slot: z.enum(slots),
        id: label,
        name: label,
        uniform: z.boolean(),
        set: label.optional(),
        material: label.optional(),
        sprite: label.optional(),
        upgrade: number.optional(),
        sockets: z.array(label.nullable()).optional(),
        cord: label.optional(),
        condition: number.optional(),
      }),
    )
    .max(slots.length),
});
const part = z.object({
  event: z.literal("equipment-v1"),
  time: z.iso.datetime(),
  session: label,
  tick: number,
  at: number,
  node: number.int(),
  depth: number.int().min(1).max(24),
  result: label,
});

export function latestEquipment(log: string, now = Date.now()) {
  const lines = log.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"equipment-v1"')) continue;
    try {
      const end = part.parse(JSON.parse(lines[i]));
      if (end.node !== end.depth - 1 || i + 1 < end.depth) continue;
      const batch = lines
        .slice(i + 1 - end.depth, i + 1)
        .map((line) => part.parse(JSON.parse(line)));
      if (
        !batch.every(
          (p, j) =>
            p.session === end.session &&
            p.at === end.at &&
            p.depth === end.depth &&
            p.tick === end.tick &&
            p.node === j,
        )
      )
        continue;
      const data = report.parse(
        JSON.parse(batch.map((p) => p.result).join("")),
      );
      const age = now - Date.parse(end.time);
      return {
        status: age >= 0 && age < 45000 ? "recent" : "stale",
        observedAt: end.time,
        tick: end.tick,
        ...data,
      };
    } catch {
      // Skip a partial write, corrupt record or unsupported format.
    }
  }
}

// The recorder caps each file at 2 MiB. No tool arguments can select a path.
export function readEquipment() {
  for (const file of ["game", "previous"]) {
    try {
      const data = latestEquipment(
        readFileSync(
          new URL("./.diagnostics/" + file + ".ndjson", import.meta.url),
          "utf8",
        ),
      );
      if (data) return data;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }
  return {
    status: "unavailable",
    message:
      "No solo equipment snapshot has been received from the local game.",
  };
}
