import { choices } from "./appearance.ts";
import { kitName } from "./armory.ts";
import { catalog, slots, isTool } from "./equipment.ts";
import { setIcon } from "./field-data.ts";
import { smithArt } from "./gear.ts";
import { playerAppearance } from "./player-appearance.ts";
import type { Player } from "./world.ts";

// Project only what the active character wears. Never serialize a Player,
// Resident or Gear object (these include private state and identifiers).
export function equipmentReport(p: Player) {
  const { actor, look, gear } = playerAppearance(p);
  return {
    member: actor?.name ?? "Founder",
    sprite: actor?.sprite,
    memberId: actor?.id,
    hair: choices.hair[look.hair],
    color: choices.color[look.color],
    pack: gear.pack,
    melee: gear.melee,
    bow: gear.bow,
    arrows: gear.arrows,
    issued: actor
      ? [
          actor.kit.tool,
          actor.priorityTool,
          actor.kit.backup,
          actor.kit.weapon,
        ].flatMap((item) => (item ? [kitName(item)] : []))
      : [],
    equipment: slots.flatMap((slot) => {
      const id = gear.equipped?.[slot];
      if (!id) return [];
      const g = p.wornGear[slot];
      return [
        {
          slot,
          id,
          name: g?.name ?? catalog[id].name,
          uniform: !p.equipped[slot],
          set: g?.set,
          material: g?.material,
          sprite: smithArt(g) ?? setIcon(g),
          upgrade: g?.upgrade,
          sockets: g?.sockets,
          cord: isTool(id) ? gear.cords?.[id] : undefined,
          condition:
            gear.wear?.[slot] ??
            (g?.maxDurability && g.durability != null
              ? g.durability / g.maxDurability
              : undefined),
        },
      ];
    }),
  };
}

// One request is appended atomically by the existing loopback event recorder.
// Its result field holds 100 UTF-16 code units and a batch holds 24 events.
export function reportBatch(
  json: string,
  session: string,
  tick: number,
  at: number,
) {
  const depth = Math.ceil(json.length / 100);
  if (!depth || depth > 24) return [];
  return Array.from({ length: depth }, (_, node) => ({
    event: "equipment-v1",
    session,
    tick,
    at,
    depth,
    node,
    result: json.slice(node * 100, node * 100 + 100),
  }));
}
