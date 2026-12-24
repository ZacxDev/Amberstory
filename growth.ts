import { isMineOre } from "./mining.ts";
import {
  maturityTicks,
  resources,
  type NodeKind,
} from "./resource-calendar.ts";
export type Plant = "reed" | "fern";

// Only the simulation clears ready. Never show a ripe plant during a delayed
// snapshot or while regrowth is held back by a building.
export function growthFrame(
  kind: Plant,
  ready: number,
  tick: number,
  seconds: number,
) {
  const mature = kind === "reed" ? 52 : 36;
  if (!ready) return { stage: "mature", height: mature, remaining: 0 };
  const remaining = Math.max(1, Math.ceil((ready - tick) / 20));
  const total = seconds * 20;
  const elapsed = Math.max(0, Math.min(1, (total - (ready - tick)) / total));
  const cut = kind === "reed" ? 13 : 10;
  if (elapsed < 0.1) return { stage: "cut", height: cut, remaining };
  return {
    stage: elapsed < 0.5 ? "sprout" : "growing",
    height: cut + 1 + (elapsed - 0.1) * (mature * 0.78 - cut),
    remaining,
  };
}

// Clip just two alternate silhouettes from each painted plant. Stubble keeps
// the original foot anchor, and young cattails have leaves but no seed heads.
export function regrowthArt(
  kind: Plant,
  source: HTMLImageElement,
  cut: boolean,
) {
  const canvas = document.createElement("canvas");
  const reed = kind === "reed";
  const width = source.width,
    height = source.height;
  canvas.width = Math.round(width * (cut ? 0.68 : 1));
  canvas.height = Math.round(height * (cut ? 0.28 : reed ? 0.79 : 0.69));
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width,
    h = canvas.height;
  ctx.beginPath();
  ctx.moveTo(0, h);
  if (cut) {
    // Uneven cut ends, retaining the warm outlines on each stem.
    const tips = reed
      ? [0.47, 0.36, 0.42, 0.1, 0.35, 0.02, 0.28, 0.16, 0.41, 0.3, 0.46]
      : [0.52, 0.42, 0.25, 0.08, 0.21, 0.1, 0.05, 0.34, 0.17, 0.36, 0.48];
    tips.forEach((y, i) => ctx.lineTo((i * w) / (tips.length - 1), y * h));
  } else if (reed) {
    ctx.lineTo(0, 0);
    ctx.lineTo(0.22 * w, 0);
    ctx.lineTo(0.42 * w, 0.4 * h);
    ctx.lineTo(0.62 * w, 0.4 * h);
    ctx.lineTo(0.77 * w, 0);
    ctx.lineTo(w, 0);
  } else {
    // Keep the low lateral fronds, allowing the tall central curl to appear
    // only at maturity.
    ctx.lineTo(0, 0.27 * h);
    ctx.quadraticCurveTo(0.5 * w, -0.13 * h, w, 0.27 * h);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(source, (w - width) / 2, h - height);
  if (cut) {
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "#87522a70";
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffdc97";
    ctx.stroke();
  }
  return canvas;
}

export const growthSprites = [
  "seedling",
  "young-tree",
  "young-pine",
  "rock-fragments",
  "ore-fragments",
  "small-rock",
  "mushroom-shoot",
  "herb-shoot",
];

// A growth marker is never an interaction target. Regrowth depends on the
// saved deadline rather than on discovery, visits, frame rate or camera zoom.
export function depositFrame(
  n: { kind: NodeKind; zone: string; ready: number },
  tick: number,
) {
  if (n.kind === "flintStone") return { stage:"depleted", texture:n.kind, height:0 };
  const elapsed = 1 - (n.ready - tick) / maturityTicks(n);
  const phase = elapsed < 0.2 ? 0 : elapsed < 0.58 ? 1 : 2;
  const kind = n.kind;
  if (kind === "reed" || kind === "fern") {
    const details = growthFrame(kind, n.ready, tick, resources[kind].seconds);
    return {
      ...details,
      texture: kind + (details.stage === "cut" ? "-cut" : "-young"),
    };
  }
  if (kind === "tree") {
    const oldGrowth = n.zone === "Deepwood";
    return {
      stage: ["stump", "seedling", "young"][phase],
      texture: ["stump", "seedling", oldGrowth ? "young-pine" : "young-tree"][
        phase
      ],
      height: [31, 47, 86][phase],
    };
  }
  if (kind === "rock" || kind === "ore" || isMineOre(kind)) {
    return {
      stage: ["excavation", "fragments", "forming"][phase],
      texture:
        phase === 2
          ? "small-rock"
          : kind === "ore"
            ? "ore-fragments"
            : "rock-fragments",
      height: [15, 26, 38][phase],
    };
  }
  if (kind === "herb" || kind === "mushroom") {
    return {
      stage: ["cut", "sprout", "growing"][phase],
      texture: kind + "-shoot",
      height: [11, 18, 28][phase],
    };
  }
  return {
    stage: "depleted",
    texture: kind,
    height: kind === "grass" ? 11 : 9,
  };
}
