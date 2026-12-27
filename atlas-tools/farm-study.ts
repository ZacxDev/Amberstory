// Paired plots use the same terrain and clock. Advance only agricultural work
// and scheduled plant updates. No saved world, resident AI or ambient events.
import { dayTicks, hourTicks, seasonAt, seasonDays } from "../clock.ts";
import { cropFor, growFields, tickFieldwork } from "../fields.ts";
import type { Planting } from "../field-types.ts";
import {
  enclosed,
  fenceEdge,
  grazing,
  raidCrops,
  tickFences,
} from "../fences.ts";
import { pathCenter, pathId } from "../paths.ts";
import { preset } from "../playtest.ts";
import { command, mob, type World } from "../world.ts";
import { starterPlot } from "./starter-plot.ts";

const seasonTicks = dayTicks * seasonDays;
function work(w: World, cells: number[], key = "work") {
  const p = w.players[0];
  command(w, p, { op: "field", key, cells });
  for (let i = 0; p.fields.queue.length && i < cells.length * 240; i++) {
    const at = pathCenter(p.fields.queue[0]);
    Object.assign(p, at);
    w.t++;
    tickFieldwork(w, p);
  }
  if (p.fields.queue.length) throw Error("Field order did not finish");
}
function plot(label: string, plan: Planting[], compost = false) {
  const w = preset("fresh").world,
    p = w.players[0],
    f = p.fields;
  const cells = starterPlot(w, p);
  p.farmDelivery = true; // Established farm, so no introductory harvest bonus.
  p.food = 0;
  p.fiber = 0;
  f.hoe = 120;
  if (compost) f.compost = 6 * cells.length;
  command(w, p, { op: "field", key: "plan:" + plan.join(","), cells });
  const tiles = cells.map((id) => f.tiles[id]);
  if (!tiles.every(Boolean)) throw Error("No arable plot in farm study");
  const mean = () =>
    Number(
      (tiles.reduce((n, t) => n + t.fertility, 0) / tiles.length).toFixed(1),
    );
  const start = mean(),
    rows = [];
  for (let i = 0; i < 8; i++) {
    const boundary = w.spring + i * seasonTicks;
    const season = seasonAt(boundary - w.spring);
    const crop = cropFor(w, tiles[0]);
    const { labor, compost: stock, hoe } = f;
    const before = mean();
    if (crop !== "fallow") {
      work(w, cells);
      if (tiles.some((t) => t.crop !== crop))
        throw Error("Failed to sow " + crop);
      const ripe = Math.max(...tiles.map((t) => t.ripe!));
      if (
        !Number.isSafeInteger(ripe) ||
        ripe <= w.t ||
        ripe >= boundary + seasonTicks
      )
        throw Error("Unexpected maturity deadline");
      // Visit growth boundaries and clear weeds once before harvest.
      for (
        let time = Math.floor(w.t / 300) * 300 + 300;
        time < ripe;
        time += 300
      ) {
        w.t = time;
        growFields(w, p, 0);
        const weeds = tiles
          .filter((t) => t.weeds && t.ripe! > w.t)
          .map((t) => t.id);
        if (weeds.length) work(w, weeds);
      }
      w.t = ripe;
      work(w, cells);
      if (tiles.some((t) => t.crop)) throw Error("Missed a harvest");
      if (compost) work(w, cells, "compost");
    }
    if (w.t >= boundary + seasonTicks)
      throw Error("Fieldwork ran beyond its season");
    w.t = boundary + seasonTicks;
    growFields(w, p, 0);
    rows.push({
      Plan: label,
      Year: 1 + Math.floor(i / 4),
      Season: season,
      Crop: season === "Winter" ? "Rest" : crop,
      "Starting fertility": before,
      "Ending fertility": mean(),
      Food: p.food,
      Fiber: p.fiber,
      "Hoe wear": hoe - f.hoe,
      "Seed stock": f.seeds.barley + f.seeds.flax + f.seeds.peas,
      "Compost used": stock - f.compost,
      "Work (s)": (f.labor - labor) / 20,
    });
    // Count production before consumption or spoilage. Take the collected
    // harvest off the test plot so later years have the same pack capacity.
    p.food = 0;
    p.fiber = 0;
  }
  return { label, start, rows };
}

export function fieldStudy() {
  return [
    plot("Barley", ["barley"]),
    plot("Barley + compost", ["barley"], true),
    plot("Rotation", ["barley", "peas", "flax"]),
    plot("Rested soil", ["barley", "peas", "fallow"]),
  ];
}

export function enclosureStudy() {
  const id = pathId(256, -120);
  const sides = (["N", "E", "S", "W"] as const).map((s) => fenceEdge(id, s));
  const gate = sides[1];
  const rows = [];
  for (const attack of [
    "Rabbit",
    "Raider · growing",
    "Raider · ripe",
  ] as const) {
    for (const barrier of [
      "Open ground",
      "Open gate",
      "Closed gate",
    ] as const) {
      const w = preset("fresh").world,
        p = w.players[0],
        f = p.fields;
      p.wood = 20;
      command(w, p, { op: "field", key: "plan:barley", cells: [id] });
      const tile = f.tiles[id];
      if (!tile) throw Error("No planting cell for enclosure study");
      Object.assign(tile, {
        tilled: true,
        crop: "barley",
        sown: 0,
        ripe: (attack === "Raider · growing" ? 12 : 7) * hourTicks,
      });
      if (barrier !== "Open ground") {
        command(w, p, { op: "fence", key: "place", cells: sides });
        command(w, p, { op: "fence", key: "gate", cells: [gate] });
        if (!p.fences[gate]?.gate) throw Error("Missing field gate");
        if (barrier === "Open gate") {
          Object.assign(p, pathCenter(id + 1));
          command(w, p, { op: "fence", key: "toggle", cells: [gate] });
        }
      }
      Object.assign(p, { x: 0, y: 65 });
      if (enclosed(p, id) !== (barrier === "Closed gate"))
        throw Error("Unexpected enclosure");
      const at = pathCenter(id + 3);
      const m = { ...mob(p.name, "npc3", at.x, at.y), route: 0 };
      Object.assign(w.prey[0], at);
      p.underAttack = attack !== "Rabbit";
      const start = (w.t = 8 * hourTicks - 1);
      for (let i = 0; i < 600 && tile.crop; i++) {
        w.t++;
        if (attack === "Rabbit") {
          tickFences(w);
          grazing(w, p, w.prey[0], 0);
        } else raidCrops(w, p, m);
      }
      rows.push({
        Visitor: attack,
        Barrier: barrier,
        Wood: 20 - p.wood,
        "Time to loss (s)": tile.crop ? "No loss" : (w.t - start) / 20,
        "Plant intact": tile.crop ? "Yes" : "No",
        Eaten: f.eaten,
        Stolen: f.stolen,
        Trampled: f.damaged,
        "Needs clearing": tile.debris ? "Yes" : "No",
        "Gate breached": p.fences[gate]?.hp === 0 ? "Yes" : "No",
      });
    }
  }
  return rows;
}
