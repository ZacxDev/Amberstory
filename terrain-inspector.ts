import { Sprite, Texture } from "pixi.js";
import {
  terrainAt,
  terrainCell,
  terrainCenter,
  terrainHeight,
  terrainWidth,
  type TerrainSurface,
} from "./terrain";
import { pathsFor, pathId, surfaces } from "./paths";
import type { Player, World } from "./world";
import "./terrain-inspector.css";

const layers = {
  surface: "Surface",
  height: "Elevation",
  slope: "Slope",
  water: "Water depth",
  moisture: "Moisture",
  flint: "Flint habitat",
  walk: "Walking",
  wheels: "Handcart",
  build: "Building ground",
};
type Layer = keyof typeof layers;
type Sample = ReturnType<typeof terrainAt>;
const colors: Record<TerrainSurface, string> = {
  grass: "#8fbc5e",
  bank: "#c7994c",
  gravel: "#b4aaa1",
  sand: "#ffe6a7",
  mud: "#78412d",
  shallows: "#59ecdb",
  river: "#1b59bf",
};
const toggle = (enabled: boolean) => (enabled ? "#83ed94" : "#b94048");
const percent = (rate: number) => Math.round(rate * 100) + "%";
let mode: Layer | undefined;
let showCells = false;
const controls = document.createElement("div");
controls.className = "terrain-controls";
const chooser = document.createElement("select");
chooser.setAttribute("aria-label", "Terrain layer");
for (const [k, v] of Object.entries(layers)) chooser.add(new Option(v, k));
const grid = document.createElement("input");
grid.type = "checkbox";
const label = document.createElement("label");
label.append(grid, " Grid");
controls.append(chooser, label);
const panel = document.createElement("div");
panel.id = "terrain-readout";
panel.hidden = true;
const readout = document.createElement("div");
const close = document.createElement("button");
close.type = "button";
close.textContent = "×";
close.setAttribute("aria-label", "Close terrain inspector");
close.onclick = () => {
  mode = undefined;
  panel.hidden = true;
};
controls.append(close);
panel.append(controls, readout);
panel.onclick = (e) => e.stopPropagation();
chooser.onchange = () => {
  mode = chooser.value as Layer;
};
grid.onchange = () => {
  showCells = grid.checked;
};
export function inspectionButton(menu: HTMLDialogElement) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "terrain-toggle";
  b.textContent = "World inspection";
  b.onclick = () => {
    mode = chooser.value as Layer;
    document.body.append(panel);
    panel.hidden = false;
    menu.close();
  };
  return b;
}

function color(s: Sample, walk: number, wheels: number) {
  switch (mode) {
    case "height":
      return `hsl(${155 - s.elevation * 4} 64% 53%)`;
    case "slope":
      return `hsl(${Math.max(0, 120 - s.slope * 1200)} 72% 54%)`;
    case "moisture":
      return `hsl(${45 + s.moisture * 1.7} 73% 53%)`;
    case "water":
      return s.depth ? `hsl(209 82% ${78 - s.depth * 0.48}%)` : "transparent";
    case "flint":
      return s.flint ? "#ffe359" : "#31313b";
    case "walk":
    case "wheels":
      return `hsl(${Math.min(180, 110 * (mode === "walk" ? walk : wheels))} 70% 48%)`;
    case "build":
      return toggle(s.buildable);
    default:
      return colors[s.surface];
  }
}

// The overlay samples the same world cells as the simulation. The readout
// queries the exact pointer position, including the curved shoreline.
export function terrainInspector(
  canvas: HTMLCanvasElement,
  point: (e: Pick<MouseEvent, "clientX" | "clientY">) => {
    x: number;
    y: number;
  },
) {
  const sprite = new Sprite();
  sprite.visible = false;
  const left = -928,
    top = -576,
    width = 1856,
    height = 1152;
  sprite.position.set(left, top);
  sprite.alpha = 0.49;
  let image: HTMLCanvasElement | undefined;
  let cursor: { clientX: number; clientY: number } | undefined;
  let previous = "",
    lastText = "";
  const locate = (e: PointerEvent) => {
    if (mode) cursor = { clientX: e.clientX, clientY: e.clientY };
  };
  canvas.addEventListener("pointermove", locate);
  canvas.addEventListener("pointerdown", locate);
  canvas.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") cursor = undefined;
  });
  return {
    sprite,
    update(w: World, p: Player, indoor: boolean) {
      sprite.visible = !!mode && !indoor;
      if (!mode) {
        cursor = undefined;
        return;
      }
      if (indoor) {
        readout.textContent = "Step outside to inspect terrain.";
        lastText = "";
        return;
      }
      const roads = pathsFor(w, p.zone);
      const sample = (x: number, y: number) => {
        const s = terrainAt(p.zone, x, y, w.terrain);
        const road = roads[pathId(x, y)];
        const speed = s.walkable && road ? surfaces[road] : s;
        return { s, road, walk: speed.walk, wheels: speed.wheels };
      };
      const key = [
        mode,
        showCells,
        p.zone,
        w.terrain.seed,
        JSON.stringify(w.terrain.edits[p.zone]),
        mode === "walk" || mode === "wheels" ? JSON.stringify(roads) : "",
      ].join("|");
      if (previous !== key) {
        if (!image) {
          image = document.createElement("canvas");
          image.width = width;
          image.height = height;
          sprite.texture = Texture.from(image);
        }
        const c = image.getContext("2d")!;
        c.clearRect(0, 0, width, height);
        for (let y = 0; y < height; y += terrainHeight)
          for (let x = 0; x < width; x += terrainWidth) {
            const { s, walk, wheels } = sample(
              left + x + terrainWidth / 2,
              top + y + terrainHeight / 2,
            );
            if (!s.walkable && !s.depth) continue;
            c.fillStyle = color(s, walk, wheels);
            c.fillRect(
              x,
              y,
              terrainWidth - Number(showCells),
              terrainHeight - Number(showCells),
            );
          }
        sprite.texture.source.update();
        previous = key;
      }
      const { x, y } = cursor ? point(cursor) : p;
      const { s, road, walk, wheels } = sample(x, y);
      const cell = terrainCenter(terrainCell(x, y));
      const flow = s.depth
        ? " · Flow " +
          Math.round((Math.atan2(s.flow.y, s.flow.x) * 180) / Math.PI) +
          "° from east"
        : "";
      const text = [
        s.surface.toUpperCase() +
          (road && s.walkable ? " · " + road : "") +
          "  (" +
          cell.x +
          ", " +
          cell.y +
          ")",
        "Height " + s.elevation.toFixed(1) + " · Slope " + percent(s.slope),
        "Moisture " +
          Math.round(s.moisture) +
          "% · Depth " +
          Math.round(s.depth) +
          "%" +
          flow,
        s.walkable
          ? "Walk " + percent(walk) + " · Cart " + percent(wheels)
          : "Movement blocked",
        (s.buildable ? "Firm ground" : "No foundations") +
          (s.flint ? " · Flint habitat" : ""),
      ].join("\n");
      if (text !== lastText) {
        readout.textContent = text;
        lastText = text;
      }
    },
  };
}
