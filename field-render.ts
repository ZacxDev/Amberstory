import { Graphics, Sprite, Texture, type Container } from "pixi.js";
import {
  pathCenter,
  pathId,
  pathWidth as width,
  pathHeight as height,
} from "./paths";
import { terrainAt } from "./terrain";
import { growth, soilAt } from "./fields";
import { fenceEnds } from "./fences";
import type { Soil, Crop } from "./field-types";
import type { World, Player, Point } from "./world";
import type { FieldPreview } from "./fields-ui";
import { season } from "./seasons";

type Paint = CanvasRenderingContext2D;
function brush(
  c: Paint,
  x: number,
  y: number,
  a: number,
  b: number,
  d: number,
  ink: string,
) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.lineWidth = d;
  c.strokeStyle = ink;
  c.stroke();
}
function dab(
  c: Paint,
  x: number,
  y: number,
  r: number,
  h: number,
  ink: string,
  angle = 0,
) {
  c.fillStyle = ink;
  c.beginPath();
  c.ellipse(x, y, r, h, angle, 0, Math.PI * 2);
  c.fill();
}
// Windrows, loose earth and crops are attached to the path grid, never the camera.
function stem(
  c: Paint,
  crop: Crop,
  x: number,
  y: number,
  phase: number,
  lean: number,
) {
  const ripe = phase === 4,
    top = y - (phase * 3 + 3),
    leaf = ripe && crop === "barley" ? "#d7a441" : "#99bd49";
  brush(c, x, y, x + lean, top, 2, "#3f531c");
  brush(c, x, y, x + lean, top, 1, leaf);
  for (let i = 0; i < phase + 1; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const u = x + side * 1.8 + lean * 0.5,
      v = y - 1 - i * 1.85;
    dab(c, u, v, 2.9, 1.3, "#365018", side * -0.6);
    dab(c, u, v - 0.5, 2.4, 0.85, leaf, side * -0.62);
  }
  if (phase < 3) return;
  x += lean;
  if (crop === "barley") {
    dab(c, x, top, 1.8, 4, "#826022", lean * 0.15);
    for (let i = 0; i < 5; i++)
      dab(
        c,
        x + (i % 2 ? -0.5 : 0.5),
        top + 2 - i * 1.2,
        1.4,
        0.85,
        i % 2 ? (ripe ? "#f4ab38" : "#c2ce69") : ripe ? "#ffdf86" : "#f1df91",
        i % 2 ? 0.6 : -0.6,
      );
    brush(c, x, top - 2, x + lean, top - 5, 0.75, ripe ? "#ffe1a5" : "#e0e091");
  } else if (crop === "peas" && ripe) {
    dab(c, x, top + 2, 2, 4.5, "#365720", -0.6);
    dab(c, x, top + 1.4, 1.4, 4, "#b1ce47", -0.6);
    for (let i = -1; i <= 1; i++)
      dab(c, x + i * 0.9, top + i * 1.6 + 1, 0.75, 0.8, "#ebec88");
  } else {
    for (let i = 0; i < 5; i++)
      dab(
        c,
        x + Math.sin(i * 1.26) * 1.6,
        top + Math.cos(i * 1.26) * 1.6,
        1.45,
        1.4,
        crop === "flax" ? (ripe ? "#82b7fb" : "#7995d4") : "#ffeef7",
      );
    dab(c, x, top, 0.9, 0.9, "#ffd388");
  }
}
function bed(c: Paint, t: Soil, w: World, winter: boolean) {
  const { x, y } = pathCenter(t.id);
  if (t.tilled || t.crop) {
    c.fillStyle = winter ? "#918b80" : "#805033";
    c.fillRect(x - 16, y - 12, 32, 24);
    for (let j = 0; j < 4; j++) {
      const v = y - 10 + 6 * j;
      brush(c, x - 15, v, x + 15, v, 5, winter ? "#b7b1a7" : "#ad7147");
      brush(
        c,
        x - 15,
        v - 1,
        x + 15,
        v - 1,
        1.8,
        winter ? "#e5e6d8" : "#da9b68",
      );
      for (let i = 0; i < 5; i++)
        dab(
          c,
          x - 14 + ((i * 47 + t.id * 17 + j * 9) % 29),
          v + (i % 2),
          1.5,
          1,
          "#4a2f2088",
        );
    }
  } else {
    c.fillStyle = "#82501d33";
    c.fillRect(x - 15, y - 11, 30, 22);
    brush(c, x - 13, y + 9, x + 13, y + 9, 1.6, "#ffe099cc");
    for (const dx of [-13, 13]) {
      brush(c, x + dx, y + 10, x + dx, y + 4, 2.6, "#6a4723");
      dab(c, x + dx, y + 4, 1.5, 1, "#dfb16d");
    }
  }
  if (t.crop) {
    const phase = Math.floor(growth(w, t) * 4);
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 3; i++) {
        const u = x - 10 + i * 10 + (j ? 1 : -1),
          v = y + (j ? 9 : -2);
        dab(c, u, v, 4, 1.3, "#5134149c");
        if (phase === 0) dab(c, u, v - 1, 1.65, 1.25, "#f2c079");
        else stem(c, t.crop, u, v, phase, ((i + 2 * j + t.id) % 3) - 1);
      }
  } else if (t.treated) {
    for (let i = 0; i < 7; i++)
      dab(
        c,
        x - 10 + ((t.id + i * 13) % 21),
        y - 8 + i * 2.5,
        2,
        1.5,
        "#513019",
      );
  }
  if (t.weeds || t.debris)
    for (const dx of [-8, 6]) {
      if (t.debris) {
        brush(c, x + dx - 5, y + 1, x + dx + 4, y - 4, 3, "#573622");
        brush(c, x + dx - 5, y, x + dx + 4, y - 5, 1, "#ce9761");
        dab(c, x + dx + 2, y + 2, 4, 2.8, "#57504a");
        dab(c, x + dx + 2, y + 1, 3, 1.5, "#aaa79b");
      } else
        for (const s of [-1, 0, 1])
          dab(c, x + dx + s * 3, y - 2, 1.6, 6, "#315918", s * 0.4);
    }
}

// Paint the connected rails in depth order with other world sprites.
// A leaning latch and diagonal brace distinguish a closed gate from a fence.
function rail(
  vertical: boolean,
  state: "gap" | "open" | "closed" | "rail",
  damaged: boolean,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 88;
  canvas.height = 92;
  const c = canvas.getContext("2d")!;
  c.scale(2, 2);
  c.translate(22, 40);
  c.lineCap = "round";
  const dx = vertical ? 0 : 16,
    dy = vertical ? 12 : 0;
  c.translate(0, -dy);
  const post = (x: number, y: number) => {
    dab(c, x + 2, y, 5, 1.8, "#38200c66");
    brush(c, x, y - 1, x, y - 16, 6, "#48270f");
    brush(c, x, y - 1, x, y - 16, 4, "#945022");
    brush(c, x - 1, y - 3, x - 1, y - 16, 1.4, "#d59a48");
    dab(c, x, y - 16, 2.8, 2.2, "#502b16");
    dab(c, x, y - 16, 2.2, 1.45, "#f4c675");
  };
  post(-dx, -dy);
  function board(x: number, y: number, a: number, b: number) {
    brush(c, x, y, a, b, 4.3, "#4e2f18");
    brush(c, x, y - 0.3, a, b - 0.3, 2.9, damaged ? "#8e5c30" : "#b77539");
    brush(c, x, y - 1.2, a, b - 1.2, 0.8, "#ffcd83");
  }
  if (state === "gap") {
    board(-dx, -dy - 6, -dx * 0.55, -dy * 0.55 - 2);
    board(dx, dy - 8, dx * 0.42, dy * 0.42 - 3);
  } else if (state === "open") {
    board(-dx, -dy - 11, -dx + 10, -dy - 16);
    dab(c, -dx + 4, -dy - 9, 2, 2, "#cde399");
  } else {
    for (const y of [-5, -12]) board(-dx, -dy + y, dx, dy + y);
    if (state === "closed") board(-dx, -dy - 5, dx, dy - 12);
  }
  post(dx, dy);
  if (state === "closed" || state === "open") {
    const x = vertical ? 5 : 0,
      y = vertical ? -17 : -13;
    c.fillStyle = "#523718";
    c.fillRect(x - 4, y - 2, 9, 8);
    c.fillStyle = state === "closed" ? "#f9d264" : "#9cdb71";
    c.fillRect(x - 3, y - 1, 7, 6);
    dab(c, x + 0.5, y + 2, 1.3, 1.3, "#513717");
  }
  if (damaged || state === "gap") dab(c, dx, dy - 14, 2.4, 2.2, "#fb6040");
  return Texture.from(canvas);
}
function fences(things: Container) {
  const sprites = new Map<number, Sprite>(),
    textures = new Map<string, Texture>();
  return (p?: Player) => {
    const map = p?.fences;
    for (const [id, s] of sprites)
      if (!map?.[id]) {
        s.destroy();
        sprites.delete(id);
      }
    if (!map) return;
    for (const key in map) {
      const id = +key,
        item = map[id],
        [a, b] = fenceEnds(id),
        vertical = a.x === b.x;
      const state = !item.hp
        ? "gap"
        : item.gate
          ? item.open || item.passing
            ? "open"
            : "closed"
          : "rail";
      const damaged = item.hp > 0 && item.hp < 20;
      const label = state + vertical + damaged;
      let tex = textures.get(label);
      if (!tex) {
        tex = rail(vertical, state, damaged);
        textures.set(label, tex);
      }
      let s = sprites.get(id);
      if (!s) {
        s = new Sprite(tex);
        things.addChild(s);
        sprites.set(id, s);
        s.anchor.set(0.5, 40 / 46);
        s.setSize(44, 46);
      }
      s.texture = tex;
      s.x = (a.x + b.x) / 2;
      s.y = Math.max(a.y, b.y);
      s.zIndex = s.y + 0.25;
    }
  };
}
const mapWidth = 2304,
  mapHeight = 1536;
export function fieldLayer(things: Container) {
  const ground = new Sprite(),
    rails = fences(things),
    overlay = new Graphics();
  ground.anchor.set(0.5);
  overlay.eventMode = "none";
  let c: Paint | undefined;
  let previous = "",
    lastTick = -1,
    previousOwner: Player | undefined,
    previousPreview: FieldPreview | undefined,
    lastHeat = false;
  return {
    ground,
    overlay,
    update(w: World, p: Player | undefined, preview?: FieldPreview) {
      overlay.clear();
      if (
        p !== previousOwner ||
        (!!preview && preview !== previousPreview) ||
        lastTick !== w.t ||
        lastHeat !== !!preview?.heat
      ) {
        rails(p);
        lastTick = w.t;
        previousOwner = p;
        previousPreview = preview;
        lastHeat = !!preview?.heat;
        const tiles = p?.fields?.tiles;
        const winter = season(w) === "Winter";
        const signature = tiles
          ? Object.values(tiles)
              .map((t) =>
                [
                  t.id,
                  t.crop,
                  t.tilled,
                  t.weeds,
                  t.debris,
                  t.treated,
                  t.crop && Math.floor(growth(w, t) * 4),
                  lastHeat && t.fertility,
                ].join(":"),
              )
              .join(";")
          : "";
        const key =
          signature || lastHeat
            ? [p?.name, w.terrain.seed, winter, lastHeat, signature].join("/")
            : "";
        ground.visible = !!key;
        if (p && tiles && key && key !== previous) {
          if (!c) {
            const canvas = document.createElement("canvas");
            canvas.width = mapWidth;
            canvas.height = mapHeight;
            c = canvas.getContext("2d")!;
            c.translate(mapWidth / 2, mapHeight / 2);
            c.lineCap = "round";
            ground.texture = Texture.from(canvas);
          }
          c.clearRect(-mapWidth / 2, -mapHeight / 2, mapWidth, mapHeight);
          for (const t of Object.values(tiles).sort((a, b) => a.id - b.id))
            bed(c, t, w, winter);
          if (lastHeat)
            for (let y = -576; y <= 576; y += height)
              for (let x = -928; x <= 928; x += width) {
                const id = pathId(x, y);
                if (p.paths[id] || !terrainAt(p.name, x, y, w.terrain).walkable)
                  continue;
                const fertility = (tiles[id] ?? soilAt(w, p, id)).fertility;
                c.fillStyle =
                  fertility >= 70
                    ? "#157444a6"
                    : fertility >= 40
                      ? "#e3ad32a6"
                      : "#bf492ba6";
                c.fillRect(x - 15, y - 11, 30, 22);
              }
          ground.texture.source.update();
        }
        previous = key;
      }
      if (!p) return;
      if (p.fields?.queue.length) {
        const { x, y } = pathCenter(p.fields.queue[0]);
        overlay
          .roundRect(x - 15, y - 11, 30, 22, 3)
          .stroke({ color: 0xffda62, width: 2 });
        if (p.fields.progress > 0) {
          overlay.roundRect(x - 16, y + 8, 32, 5, 2).fill(0x38271c);
          overlay.rect(x - 15, y + 9, 30 * p.fields.progress, 3).fill(0xffd354);
        }
      }
      if (!preview) return;
      const { ids, blocked, fencing, cursor } = preview;
      const highlight = (id: number, hover = false) => {
        const bad = blocked.has(id),
          color = bad ? 0xff7050 : hover ? 0xffffe0 : 0xb7f784;
        if (fencing) {
          const [a, b] = fenceEnds(id);
          overlay
            .moveTo(a.x, a.y)
            .lineTo(b.x, b.y)
            .stroke({ width: hover ? 3 : 5, color, alpha: 0.85 });
          return;
        }
        const { x, y } = pathCenter(id);
        overlay
          .roundRect(x - 15, y - 11, 30, 22, 3)
          .fill({ color, alpha: hover ? 0.1 : 0.23 })
          .stroke({ width: hover ? 2 : 1.4, color, alpha: 0.96 });
      };
      for (const id of ids) highlight(id);
      if (cursor >= 0) highlight(cursor, true);
    },
  };
}

export function nearbyGate(p: Player, reach: number) {
  let best: { id: number; at: Point; open: boolean } | undefined;
  for (const key in p.fences) {
    const segment = p.fences[+key];
    if (!segment.gate || !segment.hp) continue;
    const [a, b] = fenceEnds(+key);
    const at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d <= reach) {
      best = { id: +key, at, open: !!segment.open };
      reach = d;
    }
  }
  return best;
}
