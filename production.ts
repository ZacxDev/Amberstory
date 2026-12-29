import { fieldWorkTicks } from "./fields.ts";
import { stationTicks } from "./station-xp.ts";
import { woodworkingBench } from "./woodworking.ts";
import type { Player, Site } from "./world.ts";
import { furnishings } from "./rooms.ts";
import { tanTicks, dryTicks } from "./tanning.ts";

export const craftTicks = 100,
  forageTicks = 900,
  growthTicks = 1200,
  restockTicks = 400;
export const arrowTicks = 200;
export type Output = { at: number; text: string; item?: Product };
export type Product =
  | "leather"
  | "driedSinew"
  | "food"
  | "fiber"
  | "wood"
  | "gold"
  | "plank"
  | "piglet"
  | "smith"
  | "arrows";
export type Activity = {
  state: "working" | "ready" | "delivered" | "waiting";
  label: string;
  item: Product;
  fraction?: number;
  seconds?: number;
};

export function farmSite(p: Player) {
  return p.buildings.find(
    (b) =>
      b.kind === "farm" && (!b.placed || b.placed.some((f) => f.index === 2)),
  );
}

function working(
  item: Product,
  label: string,
  progress: number,
  total: number,
): Activity {
  return {
    state: "working",
    item,
    label,
    fraction: Math.max(0, Math.min(1, progress / total)),
  };
}
function timed(item: Product, label: string, left: number, total: number) {
  const seconds = Math.ceil(left / 20);
  return {
    ...working(item, label + " · " + seconds + "s", total - left, total),
    seconds,
  };
}

// Only free restocking stations have goods waiting for pickup.
const indoor: Record<string, { item: Product; pickup?: string }> = {
  Treasury: { item: "gold", pickup: "Market dues" },
  Hearth: { item: "food" },
  Furnace: { item: "gold" },
  Scales: { item: "gold" },
};
export function stationActivity(
  p: Player,
  b: Site,
  slot: number,
  t: number,
): Activity | undefined {
  const item = furnishings[b.kind]?.[b.placed?.[slot]?.index ?? slot];
  const product = indoor[item];
  if (!product) return;
  const end = p.restock[b.placed ? (b.uid ?? 0) + "-placed-" + slot : item];
  if (!end) return;
  if (end > t) return timed(product.item, item, end - t, restockTicks);
  if (
    product.pickup &&
    (item !== "Treasury" || p.buildings.some((s) => s.kind === "market"))
  )
    return {
      state: "ready",
      label: product.pickup + " ready",
      item: product.item,
    };
}

export function productionStatus(
  p: Player,
  b: Site,
  t: number,
): Activity | undefined {
  // Show the earliest ready personal item, then the nearest completion.
  const batch = !b.secondBatch ? b.batch : [b.batch,b.secondBatch].filter(s=>!!s)
    .sort((a,b)=>Number(b.ready<=t&&!b.worker)-Number(a.ready<=t&&!a.worker)||a.ready-b.ready)[0];
  if (b.kind === "rack" && batch) {
    if (batch.sinew)
      return batch.ready > t
        ? timed(
            "driedSinew",
            "Drying",
            batch.ready - t,
            stationTicks(b, dryTicks),
          )
        : { state: "ready", label: "Collect dried sinew", item: "driedSinew" };
    if (batch.ready > t)
      return timed(
        "leather",
        "Tanning",
        batch.ready - t,
        stationTicks(b, tanTicks),
      );
    return batch.worker
      ? { state: "waiting", item: "leather", label: "Awaiting tanner" }
      : { state: "ready", label: "Collect leather", item: "leather" };
  }
  let cooldown: Activity | undefined;
  const slots = b.placed ?? furnishings[b.kind];
  for (let i = 0; i < (slots?.length ?? 0); i++) {
    const status = stationActivity(p, b, i, t);
    if (status?.state === "ready") return status;
    cooldown ??= status;
  }
  // Automatic payouts and instant recipes briefly acknowledge delivery.
  if (b.output && t - b.output.at < 32)
    return {
      state: "delivered",
      item:
        b.output.item ??
        (b.kind === "rack"
          ? "leather"
          : b.kind === "bench"
            ? "plank"
            : b.kind === "market"
              ? "gold"
              : "food"),
      label: b.output.text,
    };
  if (
    b.kind === "bench" &&
    b === woodworkingBench(p) &&
    p.production.plank > 0 &&
    p.residents.some((r) => r.status === "Sawing" || r.status === "Splitting")
  ) {
    return working(
      "plank",
      b.bronzeSaw ? "Sawing" : "Splitting",
      p.production.plank,
      craftTicks,
    );
  }
  if (b.kind === "bench" && b === p.buildings.find((s) => s.kind === "bench")) {
    const fletcher = p.residents.find((r) => r.status === "Fletching");
    if (fletcher)
      return working(
        "arrows",
        "Fletching arrows",
        fletcher.progress,
        arrowTicks,
      );
  }
  // A single shed reports work on the actual outdoor cells, including
  // ordinary farmers. Indoor furnishings no longer refill themselves.
  if (
    b.kind === "farm" &&
    b === (farmSite(p) ?? p.buildings.find((site) => site.kind === "farm"))
  ) {
    const worker = p.residents.find(
      (r) => r.status === "Farming" && r.fieldTask && r.fieldCell !== undefined,
    );
    if (worker?.fieldTask && worker.fieldCell !== undefined) {
      const task = worker.fieldTask;
      const label = {
        clear: "Clearing debris",
        till: "Tilling",
        sow: "Sowing",
        weed: "Weeding",
        harvest: "Harvesting",
        compost: "Composting",
      }[task];
      const item =
        p.fields.tiles[worker.fieldCell]?.crop === "flax" ? "fiber" : "food";
      return working(item, label, worker.progress, fieldWorkTicks(task));
    }
    const load = p.residents.find((r) => r.cargo?.farmLevel)?.cargo;
    if (load) {
      const item = load.kind === "fiber" ? "fiber" : "food";
      return { state: "waiting", item, label: "Delivering " + item };
    }
  }
  if (b.kind === "farm" && b === farmSite(p)) {
    if (p.herd.growth)
      return timed("piglet", "Piglet", p.herd.growth, growthTicks);
    if (p.herd.adults)
      return timed(
        "food",
        "Foraging",
        forageTicks - p.herd.forage,
        forageTicks,
      );
  }
  if (
    b.kind === "market" &&
    b === p.buildings.find((s) => s.kind === "market")
  ) {
    const trader = p.residents.find(
      (r) => r.specialty === "market" && r.status === "Trading",
    );
    if (trader) return working("gold", "Trading", trader.progress, craftTicks);
  }
  if (
    b.kind === "forge" &&
    b === p.buildings.find((s) => s.kind === "forge") &&
    p.residents.some((r) => r.status === "Smithing") &&
    !cooldown
  )
    return { state: "working", item: "smith", label: "Smithing" };
  return cooldown;
}
