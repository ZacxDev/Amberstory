// Small details use the local coordinates of the moving limb or item.
import { quiverCount, wearStage } from "./wear-state";
import {
  gearKey,
  slots,
  starter,
  toolSlots,
  type Equipped,
  type Slot,
  type Tool,
} from "./equipment";
import { encodeLook, type Look } from "./appearance";
import type { Cord } from "./axe-model";

export type Finish = {
  id?: string;
  material?: string;
  set?: string;
  durability?: number;
  maxDurability?: number;
  sockets?: readonly (string | null)[];
};
type Worn = Partial<Record<Slot, Finish>>;
export type AvatarGear = {
  pack: number;
  ember: boolean;
  equipped?: Equipped;
  worn?: Worn;
  cords?: Partial<Record<Tool, Cord>>;
  melee?: string;
  bow?: string;
  arrows?: number;
  rangedReady?: boolean;
  wear?: Partial<Record<Slot, number>>;
};

function stage(g?: Finish, fraction?: number) {
  return wearStage(
    fraction ??
      (g?.maxDurability && g.durability !== undefined
        ? g.durability / g.maxDurability
        : 1),
  );
}
export function finishKey(worn?: Worn, wear?: AvatarGear["wear"]) {
  return slots
    .map((slot) => {
      const g = worn?.[slot];
      return g || wear?.[slot] != null
        ? [
            g?.material,
            g?.set,
            stage(g, wear?.[slot]),
            g?.sockets?.join(","),
          ].join("|")
        : "";
    })
    .join(":");
}
export function appearanceKey(look: Look, gear: AvatarGear) {
  return [
    encodeLook(look),
    gearKey(gear.equipped ?? starter(look)),
    finishKey(gear.worn, gear.wear),
    gear.pack,
    Number(gear.ember),
    gear.melee,
    gear.bow,
    Number(!!gear.rangedReady),
    quiverCount(gear.arrows),
    ...toolSlots.map((id) => gear.cords?.[id]),
  ].join("/");
}

const facets: Record<string, string> = {
  ruby: "#ef4c51",
  sapphire: "#4799ff",
  emerald: "#48da99",
  amber: "#ffac21",
  diamond: "#dafaff",
};
type Brush = CanvasRenderingContext2D;
function jewel(c: Brush, x: number, y: number, r: number, gem: string) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.lineJoin = "round";
  const cut = new Path2D("M0 -1 L.84 0 0 1 -.84 0 Z");
  c.strokeStyle = "#382217";
  c.lineWidth = 0.77;
  c.stroke(cut);
  c.strokeStyle = "#f5bc62";
  c.lineWidth = 0.4;
  c.stroke(cut);
  c.fillStyle = facets[gem] ?? "#fff";
  c.fill(cut);
  c.fillStyle = "#20143787";
  c.fill(new Path2D("M-.8 0 L0 .14 .8 0 0 .99Z"));
  c.fillStyle = "#fff";
  c.fill(new Path2D("M-.56 -.08 L0 -.8 .08 -.27Z"));
  c.restore();
}

export function detail(
  c: Brush,
  gear: AvatarGear,
  slot: Slot,
  x: number,
  y: number,
  scale = 1,
  showGems = true,
) {
  const g = gear.worn?.[slot],
    level = stage(g, gear.wear?.[slot]);
  if (!level && !g?.sockets?.some(Boolean)) return;
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  if (level) {
    c.lineCap = "round";
    c.lineJoin = "round";
    const scuffs = new Path2D("M-6 -2 l4 -3 m-1 3 l2 -1");
    if (level === 2)
      scuffs.addPath(new Path2D("M1 4 l4 -5 -1 -1 3 -3 M-7 3 l3 -1"));
    c.strokeStyle = "#ffda9d9e";
    c.lineWidth = 1.35;
    c.translate(0, 0.8);
    c.stroke(scuffs);
    c.translate(0, -0.8);
    c.strokeStyle = "#341a10d4";
    c.lineWidth = 1.6;
    c.stroke(scuffs);
  }
  if (showGems && g?.sockets) {
    const stones = g.sockets.filter((gem): gem is string => !!gem);
    stones.forEach((gem, i) =>
      jewel(c, (i - (stones.length - 1) / 2) * 6.5, 0, 3.3, gem),
    );
  }
  c.restore();
}

// Quiver mouth at the shoulder, angled away from the pack. Feather count
// changes at the same boundaries as the remote appearance and texture cache.
export function drawQuiver(c: Brush, arrows: number) {
  const amount = quiverCount(arrows);
  if (!amount) return;
  c.save();
  c.lineJoin = "round";
  const paint = (
    d: string,
    fill: string | CanvasGradient,
    outline = "#392116",
    width = 1.4,
  ) => {
    const path = new Path2D(d);
    c.lineWidth = width;
    c.strokeStyle = outline;
    c.stroke(path);
    c.fillStyle = fill;
    c.fill(path);
  };
  paint("M-8 0 Q0 -5 8 0 Q0 5 -8 0", "#27130e");
  const count = amount === 1 ? 1 : amount === 5 ? 3 : 5;
  for (let i = 0; i < count; i++) {
    const u = i - (count - 1) / 2;
    c.save();
    c.translate(u * 2.7, 0);
    c.rotate(u * 0.075);
    const y = -21 + Math.abs(u) * 2 + (i % 2) * 2;
    paint(`M-.8 3 V${y} h1.6 V3Z`, "#e8b567");
    c.translate(0, y);
    paint("M0 0 L3 -3 V5 L0 9 -3 5 -3 -3 Z", i % 2 ? "#da5335" : "#ffe3aa");
    c.fillStyle = "#593219";
    c.fillRect(-0.45, -1, 0.9, 10);
    c.restore();
  }
  const leather = c.createLinearGradient(-8, 0, 8, 0);
  for (const [x, col] of [
    [0, "#58301c"],
    [0.25, "#bb7038"],
    [0.57, "#91451f"],
    [1, "#4c2716"],
  ] as const)
    leather.addColorStop(x, col);
  paint("M-8 0 Q0 4 8 0 L6 34 Q0 39 -6 34Z", leather);
  for (const y of [0, 27]) {
    c.save();
    c.translate(0, y);
    paint("M-8 0 Q0 4 8 0 V4 Q0 8 -8 4Z", "#d59948");
    c.fillStyle = "#fff0ac";
    c.fillRect(-5, 2, 4, 1);
    c.restore();
  }
  c.strokeStyle = "#f4bd76";
  c.lineWidth = 0.8;
  c.setLineDash([1, 2]);
  c.beginPath();
  c.moveTo(-4, 7);
  c.lineTo(-3, 27);
  c.stroke();
  c.restore();
}
