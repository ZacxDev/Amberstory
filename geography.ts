import type { World } from "./world.ts";
export const names = ["Amberfall", "Willowmere", "Briar Glen", "Suncrest"];
// Stable zone keys keep saves, contacts and multiplayer commands compatible.
export const valley = {
  town: {
    name: "Home Vale",
    level: "1–2",
    x: 28,
    y: 78,
    art: "house",
    text: "Orchards and sunlit clearings below the western hills. Gather timber, forage and grow your settlement.",
  },
  Outskirts: {
    name: "Maplewilds",
    level: "2–3",
    x: 28,
    y: 51,
    art: "autumn-maple",
    text: "The old hunting road. Look for wild boars, forest herbs and the abandoned trail chest. Beware of slimes.",
  },
  Crossroads: {
    name: "King’s Crossing",
    level: "Trade hub",
    x: 68,
    y: 51,
    art: "produce-stall",
    text: "Merchants meet at the river crossing. Find new neighbors and visit the other valley settlements.",
  },
  Deepwood: {
    name: "Whisperwood",
    level: "7–9",
    x: 28,
    y: 24,
    art: "mushroom",
    text: "Giant caps and wolves guard the old growth and its hidden veins of ore.",
  },
  Willowfen: {
    name: "Willowfen",
    level: "4–6",
    x: 68,
    y: 78,
    art: "willow",
    text: "Copper lines the north bank near the home trail. Cross the boardwalk for richer copper and tin. Watch for marsh slimes and caps.",
  },
  Ridge: {
    name: "Moonstone Ridge",
    level: "9–12",
    x: 68,
    y: 24,
    art: "ridge-mine",
    text: "Rusty ironstone seams line the northern pass. Packs of wolves stalk the exposed stone.",
  },
};
export type Region = keyof typeof valley;
export const regions = Object.keys(valley) as Region[];
export function region(zone: string): Region {
  const key = zone.split("/")[0];
  return Object.hasOwn(valley, key) ? (key as Region) : "town";
}
export function place(zone: string) {
  return Object.hasOwn(valley, zone) ? valley[region(zone)].name : zone;
}
const trail = (kind: string, x: number, y: number) => ({
  kind,
  x,
  y,
  level: 1,
});
export const settlementTrails = names.map((n, i) =>
  trail(n, i % 2 ? 320 : -320, i < 2 ? -125 : 130),
);
export const trails: Record<Region, ReturnType<typeof trail>[]> = {
  town: [trail("Outskirts", 465, 166), trail("Willowfen", 740, 335)],
  Outskirts: [
    trail("Home", -640, -230),
    trail("Deepwood", 460, -120),
    trail("Crossroads", 380, 210),
  ],
  Deepwood: [trail("Outskirts", -485, 155), trail("Ridge", 618, -224)],
  Crossroads: [
    trail("Outskirts", -574, -100),
    trail("Willowfen", 45, 314),
    trail("Ridge", 125, -335),
  ],
  Willowfen: [trail("Home", -570, -120), trail("Crossroads", 210, -310)],
  Ridge: [trail("Deepwood", -595, -76), trail("Crossroads", 372, 293)],
};
export const bridgeSite = { x: 45, y: 314 };
export function bridgeOpen(w: World) {
  return !!w.publicWorks?.sites.some(
    (s) => s.kind === "bridge" && s.built && s.hp > 0 && !s.rubble,
  );
}
export function crossingBlocked(w: World, from: string, to: string) {
  return (
    ((from === "Crossroads" && to === "Willowfen") ||
      (from === "Willowfen" && to === "Crossroads")) &&
    !bridgeOpen(w)
  );
}
export function crossingExit<T extends { kind: string; x: number; y: number }>(
  w: World,
  from: string,
  exit: T,
): T {
  return from === "Crossroads" && exit.kind === "Willowfen" && bridgeOpen(w)
    ? { ...exit, y: 617 }
    : exit;
}
export function route(
  from: string,
  to: string,
  visible?: Region[],
  w?: World,
): Region[] {
  const goal = region(to),
    queue: Region[][] = [[region(from)]];
  const seen = new Set<Region>();
  for (const path of queue) {
    const here = path.at(-1)!;
    if (here === goal) return path;
    if (seen.has(here)) continue;
    seen.add(here);
    for (const exit of trails[here]) {
      const next = region(exit.kind);
      if (w && crossingBlocked(w, here, next)) continue;
      if (!visible || visible.includes(next)) queue.push([...path, next]);
    }
  }
  return [];
}
export function nextExit(from: string, to: string, w?: World) {
  if (from.includes("/")) return "Outside";
  const step = route(from, to, undefined, w)[1];
  return step === "town" ? "Home" : step;
}
