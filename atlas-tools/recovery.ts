import {
  assembleTool,
  freshPiece,
  fromFlake,
  toolHeads,
  weakest,
  wearCondition,
  type ComponentKey,
} from "../axe-model.ts";
import { place } from "../geography.ts";
import { toolSlots } from "../equipment.ts";
import { flintDirection, questTargets } from "../journal.ts";
import { toolError } from "../tools.ts";
import { command, doors, tick, world } from "../world.ts";

type Case = (typeof toolSlots)[number] | "flint";
class Blocked extends Error {}

// Only the setback is injected. All recovery steps use ordinary commands.
// A stalled route is evidence about this policy, not proof of a softlock.
function run(seed: number, scenario: Case, headBreak = false) {
  const w = world(seed, true);
  const p = w.players[0];
  p.customized = true;
  const start = w.t;
  const id = "recovery-" + scenario + (headBreak ? "-head-" : "-") + seed;
  const flint = scenario === "flint";
  const title = flint
    ? "Exhausted local flint"
    : "Broken " + scenario + (headBreak ? " head" : " binding");
  function wait(label: string, done: () => boolean) {
    for (let i = 0; i < 450 && !done(); i++) tick(w);
    if (!done()) throw new Blocked(label + " timed out in " + p.zone);
  }
  function travel(key?: string) {
    const d = doors(p).find((exit) => exit.kind === key);
    if (!d) throw new Blocked("No exit for " + (key ?? "the suggested route"));
    const from = p.zone;
    command(w, p, { op: "go", key: d.kind, x: d.x, y: d.y });
    wait("Crossing " + d.kind, () => p.zone !== from);
  }
  function gather(material: "stone" | "fiber" | "wood" | "flintStone") {
    const choices = questTargets(w, p, [material], true);
    const n = w.nodes.find((node) => choices.has(node));
    if (!n) throw new Blocked("No loose " + material + " target in " + p.zone);
    const before = p[material];
    command(w, p, { op: "go", key: n.kind, x: n.x, y: n.y });
    wait("Gather " + material, () => p[material] > before);
  }
  function craft(key: ComponentKey | "axe") {
    if (key === "axe")
      command(w, p, { op: "assembleTool", key: "axe:plantCord" });
    else command(w, p, { op: "makeComponent", key });
    if (!p.craft) throw new Blocked("Could not start " + key);
    wait("Craft " + key, () => !p.craft);
  }
  function result(status: "pass" | "review", message: string) {
    const ticks = w.t - start;
    return {
      id,
      title,
      status,
      ticks,
      detail: "Seed " + seed + " · " + ticks + " ticks. " + message,
    };
  }
  function fetchFlint() {
    const local = w.nodes.filter(
      (n) => n.zone === p.name && n.kind === "flintStone",
    );
    if (!local.length) throw new Blocked("No starting flint to deplete");
    for (const n of local) n.ready = n.hits = 1;
    travel(flintDirection(w, p).hint);
    const zone = p.zone;
    gather("flintStone");
    travel("Home");
    if (p.zone !== p.name || !p.flintStone || local.some((n) => !n.ready))
      throw new Blocked("Return with flint did not preserve depletion");
    return { count: local.length, location: place(zone) };
  }
  try {
    if (flint) {
      const { count, location } = fetchFlint();
      gather("wood");
      gather("fiber");
      gather("fiber");
      craft("flake");
      craft("axeHead");
      craft("plantCord");
      craft("axe");
      command(w, p, {
        op: "equip",
        key: "axe",
        i: p.bag.findIndex((s) => s?.id === "axe"),
      });
      if (toolError(p, "axe"))
        throw new Blocked("Could not equip a working axe");
      return result(
        "pass",
        "With all " +
          count +
          " home deposits depleted, gathered flint in " +
          location +
          ", returned home, crafted and equipped the first axe.",
      );
    }
    const tool = assembleTool(scenario, "plantCord");
    const uses = tool.hp;
    for (let i = 0; i < uses; i++) wearCondition(tool);
    p.equipped[scenario] = scenario;
    p.toolCondition[scenario] = tool;
    if (headBreak) {
      // Model the remaining service life after an earlier cord replacement.
      tool.parts.cord = freshPiece("plantCord", false, scenario);
      tool.hp = weakest(tool.parts);
      const remaining = tool.hp;
      for (let i = 0; i < remaining; i++) wearCondition(tool);
      if (tool.parts.head.hp || !toolError(p, scenario))
        throw new Blocked("Fixture no longer produces a broken head");
      const cord = tool.parts.cord.hp;
      let source = "Gathered loose pebbles at home.";
      if (fromFlake(scenario)) {
        const { location } = fetchFlint();
        source =
          "With local flint gone, fetched a nodule from " +
          location +
          " and returned home.";
        craft("flake");
      } else {
        gather("stone");
        if (scenario === "pickaxe") gather("stone");
      }
      const key = toolHeads[scenario];
      craft(key);
      command(w, p, { op: "serviceTool", key: scenario + ":" + key });
      wait("Fit component", () => !p.toolCondition[scenario]?.service);
      const handleBroken = tool.parts.handle.hp === 0;
      if (handleBroken) {
        gather("wood");
        command(w, p, { op: "serviceTool", key: scenario + ":wood" });
        wait("Fit component", () => !p.toolCondition[scenario]?.service);
      }
      if (toolError(p, scenario) || p[key] || tool.parts.cord.hp !== cord)
        throw new Blocked("Tool still unusable or part wear lost");
      return result(
        "pass",
        source +
          " Replaced the broken head" +
          (handleBroken ? " and handle" : "") +
          " with " +
          tool.hp +
          " uses left.",
      );
    }
    if (tool.parts.cord.hp || !toolError(p, scenario))
      throw new Blocked("Fixture no longer produces a broken binding");
    const head = tool.parts.head.hp;
    const handle = tool.parts.handle.hp;
    gather("fiber");
    gather("fiber");
    craft("plantCord");
    command(w, p, { op: "serviceTool", key: scenario + ":plantCord" });
    wait("Fit component", () => !p.toolCondition[scenario]?.service);
    if (
      toolError(p, scenario) ||
      p.plantCord ||
      tool.parts.head.hp !== head ||
      tool.parts.handle.hp !== handle
    )
      throw new Blocked(
        "Binding replacement did not restore use and preserve wear",
      );
    return result(
      "pass",
      "Started with a worn-out plant binding and no supplies. Gathered fiber and replaced the cord. Remaining uses with the original head and handle total " +
        tool.hp +
        ".",
    );
  } catch (e) {
    if (!(e instanceof Blocked)) throw e;
    return result(
      "review",
      e.message + ". This route stalled. Other routes may work.",
    );
  }
}

export function recovery() {
  const results = [
    ...toolSlots.flatMap((tool) => [run(5174, tool), run(5174, tool, true)]),
    ...[1, 2, 5174].map((seed) => run(seed, "flint")),
  ];
  return {
    checks: results.map(({ ticks, ...check }) => check),
    milestones: results
      .filter((r) => r.status === "pass")
      .map(({ id, ticks }) => ({ id, ticks })),
  };
}
