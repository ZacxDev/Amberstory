import { maximumTreeWear, treeProfile } from "../tree-work.ts";
import { doors } from "../world.ts";
import { command, tick, collect, continueHarvest } from "./route-input.ts";
import { daylightTicks, dayTicks } from "../clock.ts";
import { containers, currentContainer } from "../storage.ts";
import {
  dist,
  isBuildable,
  type World,
  type Kind,
} from "../world.ts";
import { type Material, maxStack } from "../inventory.ts";
import { region, route, trails } from "../geography.ts";
import { needed, stages } from "../construction.ts";

export function pioneer(w: World, built: Set<Kind>) {
  const p = w.players[0];
  function wait(ticks: number, done = () => false) {
    for (let i = 0; i < ticks && !done(); i++) tick(w);
  }
  function go(key: string, { x, y }: { x: number; y: number }) {
    command(w, p, { op: "go", key, x, y });
    wait(500, () => !p.target);
  }
  function travel(zone: string) {
    const outside = doors(p, w).find(d => d.kind === "Outside");
    if (outside) go("Outside", outside);
    for (const next of route(p.zone, zone,undefined,w).slice(1)) {
      const exit = trails[region(p.zone)].find((t) => region(t.kind) === next);
      if (!exit) throw Error("Missing exit " + next);
      go(exit.kind, exit);
      if (region(p.zone) !== next)
        throw Error("Travel " + next + " " + p.notice);
    }
  }
  function open(uid: number) {
    const b = p.buildings.find((b) => b.uid === uid)!;
    go(b.kind, b);
    if (b.kind !== "crate") {
      const c = containers(p).find((c) => c.uid === uid)!;
      go("", b.placed![Number(c.id.split("-")[1])]);
      command(w, p, { op: "use" });
    }
  }
  function store(key: Material) {
    travel("town");
    open(p.buildings.find((b) => b.kind === "crate")!.uid!);

    p.bag.forEach((s, i) => {
      if (s?.id === key) command(w, p, { op: "store", key, i });
    });
  }
  function repair(tool: "hammer" | "axe" | "pickaxe", needed = 1) {
    const parts = p.toolCondition[tool]?.parts;
    if (!parts || p.toolCondition[tool]!.hp >= needed) return;
    for (const piece of Object.values(parts)) {
      if (piece.hp >= needed) continue;
      const id = piece.id;
      if (id === "wood") ensure("wood", 1);
      else {
        if (id === "plantCord") ensure("fiber", 2);
        if (id === "hammerHead" || id === "pickHead")
          ensure("stone", id === "pickHead" ? 2 : 1);
        command(w, p, { op: "makeComponent", key: id });
        wait(150, () => !p.craft);
      }
      command(w, p, { op: "serviceTool", key: tool + ":" + id });
      wait(100, () => !p.toolCondition[tool]?.service);
    }
    if (!p.toolCondition[tool]!.hp)
      throw Error("Repair " + tool + " " + p.notice);
  }
  // A depleted tool may itself require the resource it harvests. Stop the
  // route with a useful diagnostic instead of recursing into the same request.
  const requests = new Set<Material>();
  function ensure(key: Material, count: number) {
    if (p[key] < count && requests.has(key))
      throw Error("Gathering cycle for " + key);
    requests.add(key);
    try {
      supply(key, count);
    } finally {
      requests.delete(key);
    }
  }
  function supply(key: Material, count: number) {
    travel("town");
    for (let n = 0; n < 40 && p[key] < count; n++) {
      const before = p[key];
      if (p.storage[key]) {
        const c = containers(p).find(
          (c) => c.uid && c.slots.some((s) => s?.id === key),
        );
        if (c) {
          open(c.uid);
          const i =
            currentContainer(p)?.slots.findIndex((s) => s?.id === key) ?? -1;

          command(w, p, {
            op: "take",
            key,
            i,
            x: -1,
            y: Math.min(p.storage[key], count - p[key], maxStack(key)),
          });
          travel("town");
        }
        if (p[key] > before) continue;
      }
      if (key === "plank" || key === "binding") {
        if (key === "plank") ensure("wood", 4);
        else ensure("fiber", 2);
        go(
          "bench",
          p.buildings.find((b) => b.kind === "bench")!,
        );
        command(
          w,
          p,
          key === "plank" ? { op: "saw" } : { op: "craftPart", key },
        );
        command(w, p, { op: "craftHeld", i: 1 });
        wait(160, () => !p.craft);
        collect(w, key);
      } else {
        const kind =
          key === "wood"
            ? "tree"
            : key === "stone"
              ? "rock"
              : key === "fiber"
                ? "grass"
                : key;
        // A resin scrape can leave too little cord life for a full tree.
        if (kind === "tree") repair("axe", maximumTreeWear);
        if (["rock", "copperOre", "tinOre", "ore"].includes(kind))
          repair("pickaxe");
        const sites = w.nodes
          .filter(
            (a) =>
              (kind === "food" ? a.kind === "mushroom" || a.kind === "herb" : a.kind === kind) &&
              !(
                kind === "rock" &&
                w.t % dayTicks >= daylightTicks &&
                a.zone !== p.name
              ) &&
              !a.ready &&
              [p.name, "Outskirts", "Deepwood", "Ridge", "Willowfen"].includes(
                a.zone,
              ),
          )
          .sort(
            (a, b) =>
              route(p.zone, a.zone,undefined,w).length - route(p.zone, b.zone,undefined,w).length ||
              // Within a region, preserve resin pines and save the axe edge.
              (kind==="tree" ? treeProfile(w.nodes.indexOf(a),a.zone).extra -
                treeProfile(w.nodes.indexOf(b),b.zone).extra : 0) ||
              dist(p, a) - dist(p, b),
          );
        for (const site of sites) {
          // Treat wounds at home before leaving storage for an exposed node.
          if (p.zone === p.name && site.zone !== p.name && p.hp <= 60 &&
              p.storage.food + p.food >= 4) command(w, p, { op: "eat" });
          travel(site.zone);
          go(site.kind, site);
          for (let i = 0; i < 400 && !site.ready && p.harvest >= 0; i++) {
            continueHarvest(w, p);
            tick(w);
          }
          if (site.ready) {
            if (site.loose) command(w,p,{op:"pickup",i:site.loose.id});
            const drop = w.drops
              .filter((d) => d.zone === p.zone && d.kind === key)
              .sort((a, b) => dist(p, a) - dist(p, b))[0];
            if (drop) {
              go("", drop);
              command(w, p, { op: "pickup", i: drop.id });
              wait(10);
            }
          }
          if (p[key] > before) break;
        }
      }
      if (
        p[key] <= before &&
        ["fiber", "copperOre", "tinOre", "stone", "food"].includes(key)
      ) {
        travel("town");
        if (p.gold < 10) ensure("wood", 30);
        travel("Crossroads");
        while (p.gold < 10 && p.wood >= 10) {
          const amount = p.wood;
          command(w, p, { op: "fieldSell", key: "wood" });
          if (amount === p.wood) break;
        }
        command(w, p, { op: "fieldImport", key });
        travel("town");
      }
      if (p[key] <= before)
        throw Error(
          "Gather " + key + " " + p[key] + "/" + count + " " + p.notice,
        );
    }
    travel("town");
    if (p[key] < count) throw Error("Insufficient " + key);
  }
  function build(key: Kind, upgrade = false) {
    travel("town");
    const i = p.buildings.findIndex((b) => b.kind === key);
    const costs = stages(key, upgrade ? p.buildings[i].level : 0);
    for (const stage of costs.reverse())
      for (const [k, v] of Object.entries(stage.cost)) ensure(k as Material, v);
    if (upgrade) command(w, p, { op: "upgrade", i });
    else {
      const points = [];
      for (let y = -220; y <= 220; y += 40)
        for (let x = -440; x <= 440; x += 40) points.push({ x, y });
      const spot = points
        .sort((a, b) =>
          key === "tower"
            ? dist(a, { x: 400, y: 130 }) - dist(b, { x: 400, y: 130 })
            : Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
        )
        .find((pt) => isBuildable(w, p, pt, key));
      if (!spot) throw Error("No site " + key);
      command(w, p, { op: "build", key, ...spot });
    }
    const j = p.projects.find((a) => a.kind === key);
    if (!j) throw Error("Place " + key + " " + p.notice);
    for (let t = 0; t < 3200 && p.projects.includes(j); t++) {
      repair("hammer");
      // Repairs and supply trips can use up materials for a later stage.
      // Recheck the live bill before walking back to the project.
      if (!p.target) {
        for (const k of Object.keys(stages(j.kind,j.fromLevel)[j.stage].cost) as Material[]) {
          const outstanding = needed(j,k);
          if (p[k] < outstanding) ensure(k,outstanding);
        }
      }
      if (!p.target)
        command(w, p, { op: "go", key: "work-" + j.uid, x: j.x, y: j.y });
      tick(w);
    }
    if (p.projects.includes(j)) throw Error("Build " + key + " " + p.notice);
    built.add(key);
    wait(60, () => w.t >= p.cool);
  }
  return { ensure, build, go, wait, store, travel };
}
