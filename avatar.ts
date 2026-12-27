import { hasWearable, drawWearable, dressedHead } from "./wearable-art";
import { appearanceKey, detail, drawQuiver, type AvatarGear, type Finish } from "./worn-detail";
export { appearanceKey, finishKey, type AvatarGear } from "./worn-detail";
export { playerAppearance } from "./player-appearance";

import { axeSprite } from "./axe-art";
import type { Cord } from "./axe-model";
import { paintedName } from "./material-art";
import {
  catalog,
  isTool,
  toolSlots,
  type Slot,
  type Tool,
  style,
  starter,
  type Item,
} from "./equipment";
import type { Look } from "./appearance";
import { Texture } from "pixi.js";

export type Frame = {
  view: "front" | "side" | "back";
  step: number;
  action: string;
  phase: number;
};
export const standing: Frame = { view: "front", step: 0, action: "", phase: 0 };
type Rect = [number, number, number, number];
async function atlas(name: string) {
  const image = new Image();
  image.src = "/art/avatar-" + name + ".webp";
  await image.decode();
  return image;
}
const [heads, clothes, items, bare, hats, base, axe, pickaxe, hammer, spear] =
  await Promise.all(
    [
      "heads",
      "clothes",
      "gear",
      "bare",
      "hats",
      "base",
      "axe",
      "pickaxe",
      "hammer",
      "spear",
    ].map(atlas),
  );
const toolImages = { axe, pickaxe, hammer, spear };
const implementsArt = new Map<string, HTMLImageElement>();
await Promise.all(
  [
    "woodenSpear",
    "ironSpear",
    "bow",
    "reinforcedBow",
    "basket",
    "sickle",
    "hoe",
    "fletcherKnife",
  ].map(async (name) => {
    const image = new Image();
    image.src = "/art/" + paintedName("kit-" + name) + ".webp";
    await image.decode();
    implementsArt.set(name, image);
  }),
);
implementsArt.set("spear", spear);
await Promise.all(["stone","copper","bronze"].flatMap(material =>
  ["club","flail","weight"].map(async part => {
    const key = material + "-" + part;
    const img = new Image();
    img.src = "/art/" + key + ".webp";
    await img.decode();
    implementsArt.set(key,img);
  })
));
await Promise.all(["copper","bronze"].flatMap(material=>toolSlots.map(async tool=>{
  const key=material+"-"+tool, img=new Image();
  img.src="/art/"+key+".webp";
  await img.decode();
  implementsArt.set(key,img);
})));
// The empty basket and cattails are the same painted pieces shown in the recipe.
const [basket, reeds, branch, pebble] = await Promise.all(
  ["basket", "reed", "branch", "pebble"].map(async (name) => {
    const img = new Image();
    img.src = "/art/" + name + ".webp";
    await img.decode();
    return img;
  }),
);

// All coordinates are in the original generated atlases, before scaling.
// Each costume row has three tunic views, a sleeve/glove and a booted leg.
const outfits: Rect[][] = [
  [
    [81, 31, 182, 226],
    [389, 28, 146, 229],
    [648, 33, 199, 224],
    [968, 49, 80, 191],
    [1198, 40, 103, 214],
  ],
  [
    [81, 308, 184, 225],
    [390, 307, 149, 226],
    [648, 309, 199, 226],
    [968, 325, 80, 192],
    [1197, 318, 105, 212],
  ],
  [
    [74, 580, 201, 230],
    [389, 580, 148, 230],
    [636, 583, 226, 234],
    [965, 597, 83, 200],
    [1198, 592, 104, 218],
  ],
  [
    [66, 859, 212, 235],
    [384, 859, 154, 235],
    [643, 864, 202, 230],
    [968, 873, 85, 207],
    [1195, 873, 110, 221],
  ],
];
const pins: Rect[] = [
  [174, 142, 164, 107],
  [556, 92, 190, 181],
  [973, 64, 169, 227],
];
const bags: Rect[] = [
  [143, 452, 215, 197],
  [509, 379, 272, 292],
  [916, 373, 279, 311],
];
const sword: Rect = [979, 744, 156, 393];

const cuts: Rect[][] = [
  [
    [38, 31, 300, 288],
    [390, 28, 300, 281],
    [744, 31, 299, 285],
  ],
  [
    [43, 393, 286, 283],
    [396, 391, 283, 277],
    [748, 393, 291, 280],
  ],
  [
    [32, 758, 312, 272],
    [380, 757, 337, 263],
    [761, 757, 268, 298],
  ],
  [
    [36, 1119, 300, 277],
    [385, 1117, 303, 277],
    [740, 1121, 308, 279],
  ],
];
// Masks follow the edge of the hat and the hairline, including the ponytail.
// Use local shading from the painted pixels for every palette swap.
const hairlines = [
  [
    "M38 170 L69 169 Q184 55 308 169 H350",
    "M375 125 L452 102 Q492 97 569 161 Q627 207 678 211 H722",
    "M0 155 H42 C64 240 259 240 286 157 H350",
  ],
  [
    "M0 168 L65 166 Q185 57 308 166 H360",
    "M375 123 L440 108 Q480 90 565 156 Q636 211 676 214 H720",
    "M0 145 H36 C65 225 257 231 294 145 H352",
  ],
  [
    "M0 170 L56 170 Q161 59 285 157 L294 90 276 52 H360",
    "M375 123 L425 104 Q470 88 548 154 Q592 193 631 197 L643 125 622 47 H720",
    "M0 158 H42 Q65 189 104 192 Q112 100 167 103 Q216 101 217 193 Q256 188 283 157 H351",
  ],
  [
    "M0 170 L65 168 Q183 55 306 171 H355",
    "M375 128 L449 108 Q485 93 569 159 Q628 207 676 213 H720",
    "M0 152 H42 C60 241 266 245 287 152 H355",
  ],
];
const faces = [
  [
    "M75 238 L112 267 114 229 149 187 172 248 211 220 223 185 261 228 262 268 296 236 300 327 H76Z",
    "M430 247 L450 235 451 201 474 168 Q478 206 517 227 L515 272 543 248 Q581 214 582 262 L539 295 519 286 502 318 H430Z",
  ],
  [
    "M76 241 L111 272 112 237 145 202 178 221 214 200 258 224 259 274 304 235 297 326 H72Z",
    "M426 244 L445 230 447 206 468 179 514 210 509 274 542 242 Q577 217 580 270 L520 310 423 319Z",
  ],
  [
    "M61 220 L101 270 96 232 134 177 169 237 217 172 255 220 249 274 286 223 279 280 236 319 74 310Z",
    "M411 225 L428 219 425 182 445 148 502 207 496 266 529 226 Q565 200 566 257 L499 272 479 308 408 309Z",
  ],
  [
    "M80 233 L110 266 114 230 151 203 195 228 223 200 259 224 255 268 294 234 297 316 H78Z",
    "M425 220 L443 211 444 187 465 157 511 212 500 258 539 231 Q577 212 571 263 L509 279 484 319 H424Z",
  ],
];
const eyeCenters = [
  [
    [146, 254],
    [228, 254],
    [477, 248],
  ],
  [
    [144, 254],
    [228, 254],
    [470, 244],
  ],
  [
    [132, 246],
    [213, 246],
    [458, 236],
  ],
  [
    [145, 251],
    [226, 251],
    [468, 234],
  ],
];
const hairPalette = [
  [0, 0, 0],
  [55, 52, 76],
  [235, 165, 65],
  [195, 75, 34],
  [199, 196, 198],
  [133, 64, 110],
];
const complexion = [
  [1, 1, 1],
  [0.97, 0.82, 0.69],
  [0.77, 0.55, 0.44],
  [0.53, 0.34, 0.3],
];
const eyes = [
  [0, 0, 0],
  [48, 156, 220],
  [78, 163, 88],
  [168, 96, 207],
];

const headwear: Rect[][] = [
  [
    [49, 112, 287, 162],
    [411, 112, 262, 182],
    [748, 112, 281, 192],
  ],
  [
    [35, 450, 305, 174],
    [385, 448, 297, 183],
    [737, 450, 314, 193],
  ],
  [
    [49, 803, 277, 151],
    [407, 803, 267, 172],
    [753, 803, 279, 172],
  ],
];
const linen: Rect[] = [
  [75, 1112, 229, 269],
  [434, 1102, 191, 275],
  [772, 1109, 230, 272],
];
const baseArm: Rect = [325, 67, 191, 586],
  baseLeg: Rect = [892, 37, 307, 655];
function splitPart(rect: Rect, fraction: number, bottom: boolean): Rect {
  const [x, y, w, h] = rect,
    cut = Math.round(h * fraction);
  return bottom ? [x, y + cut, w, h - cut] : [x, y, w, cut];
}
// The hand is the pivot. The axe has an off-center shaft below its blade.
function drawTool(c: CanvasRenderingContext2D, id: Tool, material?:string, cord?:Cord) {
  const sprite = cord ? axeSprite(cord,id) : implementsArt.get(material+"-"+id)??toolImages[id];
  const h = id === "spear" ? 91 : id === "hammer" ? 66 : 87;
  const w = (h * sprite.width) / sprite.height;
  c.drawImage(sprite, -w * (id === "axe" ? 0.25 : 0.5), -h * 0.76, w, h);
}
const plumeTint = "sepia(1) saturate(2.8) brightness(1.14)";
// The flail head trails the shaft on the upswing and passes it on recovery.
// The upper-left portion of the inventory sprite contains the vertical grip.
function drawBlunt(c: CanvasRenderingContext2D, id: "club" | "flail", phase: number, material = "stone") {
  const sprite = implementsArt.get(material + "-" + id)!;
  if (id === "club") {
    const width = 77 * sprite.width / sprite.height;
    c.drawImage(sprite,-width/2,-58,width,77);
    return;
  }
  const weight = implementsArt.get(material + "-weight")!;
  const bend = [1.38, 0.72, -0.67, -0.96, -0.58, 0.04, 0.86, 1.62][phase];
  const x = 36*Math.sin(bend), y = -34-36*Math.cos(bend);
  c.lineCap = "round";
  for (const [color, width] of [["#492b16",5],["#efbf73",2.5]] as const) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(0,-34);
    c.quadraticCurveTo(x*.48,(y-34)/2 + 3,x,y);
    c.stroke();
  }
  c.drawImage(sprite,0,sprite.height*.10,sprite.width*.30,sprite.height*.90,-6,-36,12,48);
  c.drawImage(weight,x-13,y-13,26,26);
}
export function itemArt(id: Item) {
  if (id === "club" || id === "flail") {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const sprite = implementsArt.get("stone-"+id)!;
    const width = 90*sprite.width/sprite.height;
    canvas.getContext("2d")!.drawImage(sprite,48-width/2,3,width,90);
    return canvas;
  }
  if (id === "bow" || isTool(id)) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const c = canvas.getContext("2d")!;
    const sprite = id === "bow" ? implementsArt.get("bow")! : toolImages[id];
    const h =
      id === "bow" ? 94 : id === "spear" ? 98 : id === "pickaxe" ? 72 : 82;
    const w = (h * sprite.width) / sprite.height;
    c.imageSmoothingQuality = "high";
    c.translate(48, 48);
    c.rotate(Math.PI / 4);
    c.drawImage(sprite, -w / 2, -h / 2, w, h);
    return canvas;
  }
  const { slot, style: s } = catalog[id];
  let sheet = clothes,
    rect: Rect;
  switch (slot) {
    case "hat":
      sheet = s ? hats : base;
      rect = s ? headwear[s - 1][0] : [1530, 166, 467, 333];
      break;
    case "accessory":
      sheet = items;
      rect = pins[s];
      break;
    case "body":
      rect = outfits[s][0];
      break;
    case "gloves":
      rect = splitPart(outfits[s][3], 0.54, true);
      break;
    default:
      rect = splitPart(outfits[s][4], 0.56, slot === "boots");
      break;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const [x, y, w, h] = rect,
    scale = 86 / Math.max(w, h);
  const context = canvas.getContext("2d")!;
  if (id === "wardenPin") context.filter = plumeTint;
  context.drawImage(
    sheet,
    x,
    y,
    w,
    h,
    48 - (w * scale) / 2,
    48 - (h * scale) / 2,
    w * scale,
    h * scale,
  );
  return canvas;
}
const headsCache = new Map<string, HTMLCanvasElement>();
function head(look: Look, view: number, beanie: boolean, sleeping: boolean) {
  const key = [
    look.hair,
    look.color,
    look.skin,
    look.eyes,
    view,
    +beanie,
    +sleeping,
  ].join("");
  const cached = headsCache.get(key);
  if (cached) return cached;
  const row = look.hair,
    [x, y, w, h] = cuts[row][view];
  const canvas = document.createElement("canvas");
  canvas.width = w + 6;
  canvas.height = h + 6;
  const ctx = canvas.getContext("2d")!;
  const offsetX = x - 3 - (view === 2 ? 730 : 0),
    offsetY = y - 3 - row * 360;
  ctx.translate(-offsetX, -offsetY);
  ctx.fillStyle = "red";
  if (beanie) ctx.fill(new Path2D(hairlines[row][view] + " V360 H0Z"));
  else ctx.fillRect(0, 0, 1086, 360);
  if (view !== 2) {
    ctx.fillStyle = "green";
    ctx.fill(new Path2D(faces[row][view]));
  }
  const mask = ctx.getImageData(0, 0, w + 6, h + 6).data;
  ctx.resetTransform();
  ctx.clearRect(0, 0, w + 6, h + 6);
  ctx.drawImage(beanie ? heads : bare, 3 - x, 3 - y);
  const pixels = ctx.getImageData(0, 0, w + 6, h + 6),
    data = pixels.data;
  const centers =
    view === 2
      ? []
      : view === 1
        ? eyeCenters[row].slice(2)
        : eyeCenters[row].slice(0, 2);
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const u = offsetX + ((i / 4) % canvas.width),
      v = offsetY + Math.floor(i / 4 / canvas.width);
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    const eye = centers.some(
      ([cx, cy]) =>
        ((u - cx) / (view === 1 ? 9 : 14)) ** 2 + ((v - cy) / 21) ** 2 < 1,
    );
    if (eye) {
      if (look.eyes && r < 155) {
        const light = Math.min(1, (g + 10) / 88);
        for (let j = 0; j < 3; j++) data[i + j] = eyes[look.eyes][j] * light;
      }
    } else if (mask[i + 1] || (view === 2 && v > 214 && r > 216)) {
      if (r - b > 30)
        for (let j = 0; j < 3; j++) data[i + j] *= complexion[look.skin][j];
    } else if (look.color && mask[i] && r < 221) {
      const shade = Math.max(0, (r - 42) / 106);
      for (let j = 0; j < 3; j++)
        data[i + j] =
          [29, 19, 21][j] +
          (hairPalette[look.color][j] - 24) * shade +
          Math.max(0, r - 152) * 0.55;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  if (sleeping) {
    // Use the same facial landmarks and skin palette as the awake portrait.
    for (const [cx, cy] of centers) {
      const x = cx - offsetX,
        y = cy - offsetY;
      const skin = complexion[look.skin].map((scale, i) =>
        Math.round(scale * [255, 207, 159][i]),
      );
      const tint = ctx.createRadialGradient(x, y, 19, x, y, 29);
      tint.addColorStop(0, "rgb(" + skin.join(",") + ")");
      tint.addColorStop(1, "rgba(" + skin.join(",") + ",0)");
      ctx.fillStyle = tint;
      ctx.fillRect(x - 30, y - 30, 60, 60);
      ctx.beginPath();
      ctx.moveTo(x - 12, y);
      ctx.quadraticCurveTo(x, y + 10, x + 12, y);
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.strokeStyle = "#482716";
      ctx.stroke();
    }
  }
  if (headsCache.size >= 40) headsCache.delete(headsCache.keys().next().value!);
  headsCache.set(key, canvas);
  return canvas;
}

// Render around the foot anchor. The wide transparent margins fit a full swing.
export function renderAvatar(
  look: Look,
  frame: Frame = standing,
  gear: AvatarGear = { pack: 0, ember: false },
) {
  const canvas = document.createElement("canvas");
  canvas.width = 560;
  canvas.height = 316;
  const c = canvas.getContext("2d")!;
  c.scale(2, 2);
  c.translate(140, 0);
  c.imageSmoothingQuality = "high";
  const { step, phase } = frame;
  const bowId = gear.bow ?? gear.equipped?.ranged;
  const ready = frame.action === "ready";
  const action = ready
    ? gear.rangedReady && bowId
      ? "carry-bow"
      : (gear.melee ?? (bowId ? "carry-bow" : ""))
    : frame.action;
  const side = frame.view === "side",
    back = frame.view === "back",
    view = side ? 1 : back ? 2 : 0;
  const worn = gear.equipped ?? starter(look);
  const hat = style(worn, "hat"),
    pin = style(worn, "accessory"),
    top = style(worn, "body"),
    gloves = style(worn, "gloves"),
    pants = style(worn, "pants"),
    boots = style(worn, "boots");
  const shooting = action === "bow";
  const held = shooting
    ? "bow"
    : action.startsWith("carry-")
      ? action.slice(6)
      : "";
  const bowName = bowId === "reinforcedBow" ? bowId : "bow";
  const issued =
    action === "spear" && gear.melee?.endsWith("Spear")
      ? gear.melee
      : undefined;
  const carried = implementsArt.get(held === "bow" ? bowName : held);
  const bow = held === "bow" || held === "reinforcedBow";
  const pole = held === "spear" || held.endsWith("Spear");
  const outfit = outfits[top],
    crafting = action === "craft",
    weaving = action === "weave",
    tool =
      action === "branch" ||
      action === "pebble" ||
      !!carried ||
      (ready && !!action) ||
      weaving ||
      crafting ||
      action === "club" ||
      action === "flail" ||
      isTool(action) ||
      action === "pick" ||
      action === "sword";
  const tuck = action === "roll",
    air = action === "jump";
  function at(x: number, y: number, a: number, draw: () => void) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    draw();
    c.restore();
  }
  function piece(
    sheet: HTMLImageElement,
    [x, y, w, h]: Rect,
    cx: number,
    top: number,
    width: number,
    height: number,
  ) {
    c.drawImage(
      sheet,
      x - 3,
      y - 3,
      w + 6,
      h + 6,
      cx - width / 2 - (width * 3) / w,
      top - (height * 3) / h,
      width * (1 + 6 / w),
      height * (1 + 6 / h),
    );
  }
  // Keep each garment on the same joint and use its view-specific cut.
  function layer(
    part: Parameters<typeof drawWearable>[1],
    sheet: HTMLImageElement,
    rect: Rect,
    top: number,
    width: number,
    height: number,
  ) {
    const slot = part === "sleeve" ? "body" : part;
    const finish = worn[slot] ? gear.worn?.[slot] : undefined;
    c.save();
    c.translate(0, top + height / 2);
    if (!drawWearable(c, part, view, finish, width, height, { sheet, rect }))
      piece(sheet, rect, 0, -height / 2, width, height);
    if (worn[slot]) {
      const y =
        part === "body" ? 7 : part === "pants" ? 6 : part === "boots" ? -5 : 0;
      detail(
        c,
        gear,
        slot,
        part === "body" ? (side ? 10 : 2) : 0,
        y,
        part === "body" ? 1.2 : 0.72,
        part !== "sleeve",
      );
    }
    c.restore();
  }
  function weapon(id: string, swing: boolean) {
    const slot: Slot = isTool(id) ? id : "spear";
    const material = gear.worn?.[slot]?.material;
    if (isTool(id) && !issued) drawTool(c, id, material, gear.cords?.[id]);
    else if (id === "club" || id === "flail") {
      if (swing) drawBlunt(c, id, phase, material);
      else {
        const sprite = implementsArt.get((material ?? "stone") + "-" + id)!;
        const width = (74 * sprite.width) / sprite.height;
        c.drawImage(
          sprite,
          -width * (id === "club" ? 0.5 : 0.2),
          -55,
          width,
          74,
        );
      }
    } else {
      const sprite = implementsArt.get(issued ?? id);
      if (!sprite) return;
      const width = (100 * sprite.width) / sprite.height;
      c.drawImage(sprite, -width / 2, -76, width, 100);
    }
    detail(c, gear, slot, 0, -14, 0.56);
  }
  function leg(sign: number) {
    const stride = sign * step;
    const angle = tuck
      ? -1.15
      : air
        ? sign === 1
          ? -0.66
          : 0.35
        : side
          ? -0.59 * stride
          : -sign * 0.055;
    at(
      sign * (side && !tool ? 3 : 10),
      112 - (stride < 0 ? 5 : 0) - (air ? 4 : 0),
      angle,
      () => {
        if (side || sign > 0) c.scale(-1, 1);
        layer(
          "pants",
          pants < 0 ? base : clothes,
          splitPart(pants < 0 ? baseLeg : outfits[pants][4], 0.56, false),
          0,
          20,
          25,
        );
        layer(
          "boots",
          boots < 0 ? base : clothes,
          splitPart(boots < 0 ? baseLeg : outfits[boots][4], 0.56, true),
          23,
          20,
          20,
        );
      },
    );
  }
  function arm(sign: number) {
    const active = tool && sign === 1;
    const chopping =
      action === "axe" ||
      action === "pickaxe" ||
      action === "hammer" ||
      action === "club" ||
      action === "flail";
    // Hold the basket steady while the nearer hand tucks reeds along its rim.
    if (weaving && active) {
      const h = 51,
        width = (h * basket.width) / basket.height;
      at(46, 111, [-0.1, -0.08, -0.03, 0, 0.04, 0.09, 0, -0.08][phase], () =>
        c.drawImage(basket, -width / 2, -h / 2, width, h),
      );
    }
    // Guard the chin with the far hand. Extend the leading elbow for the
    // strike and fold it on recovery, keeping both painted arm pieces joined.
    const punch = action === "punch";
    const reach =
      punch && sign > 0 ? [0, 0.15, 0.64, 1, 0.95, 0.59, 0.23, 0][phase] : 0;
    // Follow the release through the shoulder, then bring the empty hand back.
    const angle =
      action === "throw"
        ? sign > 0
          ? [-2.55, -2.03, -1.6, -1.18, -0.87, -0.54, -0.34, -0.21][phase]
          : [-0.75, -0.5, -0.21, 0.1, 0.36, 0.44, 0.35, 0.25][phase]
        : punch
          ? sign > 0
            ? -0.58 - reach * 1.04
            : -1.14
          : weaving
            ? active
              ? [-1.36, -1.17, -0.91, -1.08, -1.35, -1.22, -0.95, -1.12][phase]
              : -0.88
            : active
              ? carried
                ? bow
                  ? shooting
                    ? [-1.66, -1.7, -1.62, -1.55, -1.47, -1.4, -1.33, -1.25][
                        phase
                      ]
                    : -1.4 - phase * 0.02
                  : -1.03 - 0.05 * phase
                : crafting
                  ? [-1.1, -1.24, -1.34, -1.14, -0.89, -0.89, -0.96, -1.04][
                      phase
                    ]
                  : chopping
                    ? [-1.55, -1.7, -1.5, -1.32, -1.25, -1.25, -1.3, -1.38][
                        phase
                      ]
                    : -1.03
              : shooting
                ? [-1.45, -1.08, -0.84, -0.7, -0.6, -0.48, -0.3, -0.23][phase]
                : tuck
                  ? -1.4
                  : air
                    ? -sign * 1.14
                    : -sign * 0.23 + sign * step * (side ? 0.74 : 0.23);
    at(sign * (side ? 3 : 21) + reach * 6, active ? 91 : 87, angle, () => {
      if (weaving && active) {
        at(
          0,
          34,
          -angle + [0.04, 0.41, 0.84, 0.56, 0.18, -0.23, -0.58, -0.22][phase],
          () => {
            const h = 36,
              width = (h * reeds.width) / reeds.height;
            c.drawImage(reeds, -width / 2, -h, width, h);
          },
        );
      } else if (active) {
        at(
          0,
          34,
          -angle +
            (carried
              ? bow
                ? shooting
                  ? [-0.06, -0.11, -0.06, 0, 0.04, 0.08, 0.12, 0.16][phase]
                  : 0
                : pole
                  ? 0.47 + phase * 0.16
                  : held === "basket"
                    ? 0.05
                    : 0.3 + phase * 0.16
              : crafting
                ? [0.85, 0.57, 0.35, 1.12, 1.94, 1.92, 1.48, 1.1][phase]
                : action === "flail" || action === "club"
                  ? [0.14, -0.21, 0.15, 0.84, 1.51, 1.88, 1.48, 0.71][phase]
                  : chopping
                    ? [0.48, 0.28, 0.78, 1.28, 1.56, 1.56, 1.42, 1.05][phase]
                    : [0.15, 0.55, 1.23, 1.84, 1.96, 1.72, 1.34, 0.72][phase]),
          () => {
            if (ready && !carried && action) return weapon(action, false);
            if (carried) {
              const h = pole
                ? 102
                : bow
                  ? 90
                  : held === "basket"
                    ? 36
                    : held === "fletcherKnife"
                      ? 41
                      : 75;
              const width = (h * carried.width) / carried.height;
              c.drawImage(
                carried,
                -width * (bow ? 0.77 : 0.5),
                -h *
                  (bow ? 0.5 : pole ? 0.74 : held === "basket" ? 0.15 : 0.76),
                width,
                h,
              );
              if (bow) detail(c, gear, "ranged", width * 0.18, -10, 0.55);
              return;
            }
            if (action === "branch" || action === "pebble") {
              const sprite = action === "branch" ? branch : pebble;
              const h = action === "branch" ? 57 : 19;
              const width = (h * sprite.width) / sprite.height;
              c.drawImage(
                sprite,
                -width / 2,
                -h * (action === "branch" ? 0.81 : 0.5),
                width,
                h,
              );
              return;
            }
            if (crafting) {
              c.scale(0.74, 0.74);
              return weapon("hammer", true);
            }
            const id = action === "pick" ? "pickaxe" : action;
            if (id === "club" || id === "flail" || isTool(id))
              return weapon(id, true);
            if (gear.ember)
              c.filter = "sepia(1) saturate(6) hue-rotate(-32deg)";
            piece(items, sword, 0, -68, 31, 79);
          },
        );
      }
      if (sign < 0) c.scale(-1, 1);
      const width = active ? 22 : 19;
      layer(
        "sleeve",
        top < 0 ? base : clothes,
        splitPart(top < 0 ? baseArm : outfit[3], 0.54, false),
        -5,
        width,
        27,
      );
      if (gloves < 0)
        c.filter = [
          "none",
          "brightness(.89)",
          "brightness(.68)",
          "brightness(.48)",
        ][look.skin];
      if (punch) {
        c.translate(0, 20);
        c.rotate((sign > 0 ? -2.03 : 1.73) * (1 - reach));
        c.translate(0, -20);
      }
      layer(
        "gloves",
        gloves < 0 ? base : clothes,
        splitPart(gloves < 0 ? baseArm : outfits[gloves][3], 0.54, true),
        20,
        width,
        22,
      );
    });
  }
  const melee = gear.melee;
  const stowed =
    action !== "sleep" &&
    melee &&
    action !== melee &&
    held !== melee &&
    !(issued && melee === issued) &&
    !(melee === "hammer" && crafting) &&
    !(melee === "pickaxe" && action === "pick");
  const onBack = () => {
    if (action === "sleep") return;
    if (stowed) {
      at(
        back ? -14 : side ? -20 : 14,
        106,
        back ? -0.59 : side ? -0.31 : 0.59,
        () => {
          if (back || side) c.scale(-1, 1);
          c.scale(0.9, 0.9);
          weapon(melee, false);
        },
      );
    }
    if (bowId && !bow) {
      // Sling the bow behind the shoulder so both hands stay free for melee.
      const image = implementsArt.get(bowName)!;
      const width = (88 * image.width) / image.height;
      at(back ? 19 : -19, 94, back ? 3.72 : 2.56, () => {
        c.drawImage(image, -width / 2, -44, width, 88);
        detail(c, gear, "ranged", width * 0.3, -8, 0.55);
      });
    }
    if (gear.arrows) {
      const arrows = gear.arrows;
      at(back ? 29 : side ? -34 : -37, 81, back ? 0.52 : -0.61, () =>
        drawQuiver(c, arrows),
      );
    }
  };
  leg(-1);
  leg(1);
  at(
    0,
    weaving
      ? [2, 4, 6, 4, 2, 4, 6, 4][phase]
      : crafting
        ? [4, 2, 0, 4, 9, 9, 7, 5][phase]
        : action === "gather"
          ? 8
          : tool
            ? 3
            : 0,
    0,
    () => {
      if (!back) onBack();
      if (side) {
        arm(-1);
        if (gear.pack) piece(items, bags[gear.pack], -20, 85, 27, 36);
      }
      at(0, 0, 0, () => {
        if (side) c.scale(-1, 1);
        layer(
          "body",
          top < 0 ? hats : clothes,
          top < 0 ? linen[view] : outfit[view],
          73,
          side ? 41 : back ? 52 : 48,
          54,
        );
      });
      if (!side && (gear.pack || gear.arrows || bowId || gear.melee)) {
        c.beginPath();
        const slant =
          (gear.melee && !bowId && !gear.arrows ? 1 : -1) * (back ? -1 : 1);
        c.moveTo(slant * 17, 83);
        c.quadraticCurveTo(slant * 6, 98, -slant * 17, 115);
        c.strokeStyle = "#392016";
        c.lineWidth = 5;
        c.stroke();
        c.strokeStyle = "#94542a";
        c.lineWidth = 2.6;
        c.stroke();
      }
      if (back) onBack();
      // Sling keepers wrap around the shaft, between the back and the pack.
      if (action !== "sleep" && (side || back)) {
        const loop = (x: number, y: number, angle: number) =>
          at(x, y, angle, () => {
            c.fillStyle = "#754326";
            c.strokeStyle = "#321b10";
            c.lineWidth = 1.25;
            c.beginPath();
            c.roundRect(-6, -3, 14, 6, 1.6);
            c.fill();
            c.stroke();
            c.fillStyle = "#e6b05f";
            c.fillRect(3, -1.3, 2.5, 2.5);
          });
        if (stowed) loop(side ? -22 : -15, 104, side ? -0.31 : -0.59);
        if (bowId && !bow) loop(side ? -22 : 17, 98, side ? -0.38 : 0.5);
      }
      if (back && gear.pack) piece(items, bags[gear.pack], 0, 86, 36, 39);
      else piece(items, bags[0], side ? -16 : back ? -20 : 20, 108, 19, 19);
      if (!side) arm(-1);
      arm(1);
      at(side ? 3 : 0, 0, tool ? 0.06 : 0, () => {
        if (side) c.scale(-1, 1);
        const pony = look.hair === 2;
        const h = pony && back ? 82 : 77;
        const w = pony ? (side ? 96 : back ? 74 : 89) : 80;
        const cx = pony ? (side ? 10 : back ? 0 : 4) : 0;
        const special = hat >= 0 && hasWearable(gear.worn?.hat);
        const hair = head(
          look,
          view,
          hat === 0 && !special,
          action === "sleep",
        );
        if (special) {
          dressedHead(c, gear.worn!.hat!, view, () =>
            c.drawImage(hair, cx - w / 2, 9, w, h),
          );
        } else if (hat === 2 && !back) {
          // Seat the head inside the painted sun hat. Its far brim goes
          // behind the hair, while the front lip follows the curved opening.
          piece(hats, headwear[1][view], side ? 1 : 0, 9, 98, 42);
          c.save();
          c.clip(
            new Path2D(
              side
                ? "M-55 34 C-32 28 -15 35 3 40 Q27 49 44 52 L60 53 V95 H-55Z"
                : "M-55 48 Q-41 37 0 37 Q41 37 55 48 V95 H-55Z",
            ),
          );
          c.drawImage(hair, cx - w / 2, 9, w, h);
          c.restore();
        } else {
          c.drawImage(hair, cx - w / 2, 9, w, h);
          if (hat > 0) {
            c.save();
            c.shadowColor = "#30160e8c";
            c.shadowBlur = 3;
            c.shadowOffsetY = 3;
            const wide = hat === 2;
            piece(
              hats,
              headwear[hat - 1][view],
              side ? 1 : 0,
              wide ? 9 : 7,
              wide ? 98 : 82,
              wide ? 42 : side || back ? 43 : 38,
            );
            c.restore();
          }
        }
        c.filter = "none";
        if (hat >= 0) detail(c, gear, "hat", side ? -12 : 0, 26, 1);
        if (pin >= 0) {
          c.shadowColor = "#2a110da6";
          c.shadowBlur = 2;
          c.shadowOffsetY = 2;
        }
        if (pin === 0)
          piece(items, pins[0], side ? -2 : 4, hat < 0 ? 10 : 0, 23, 15);
        if (pin === 1) piece(items, pins[1], side ? 15 : -24, 19, 17, 16);
        if (pin === 2) {
          if (worn.accessory === "wardenPin") c.filter = plumeTint;
          piece(items, pins[2], side ? 19 : -26, 3, 20, 28);
        }
        if (pin >= 0) {
          c.filter = "none";
          detail(
            c,
            gear,
            "accessory",
            pin === 0 ? 4 : side ? 16 : -24,
            pin === 0 ? 9 : pin === 1 ? 26 : 17,
            0.52,
          );
        }
      });
    },
  );
  return canvas;
}
// Bound texture lifetime to each visible player's equipped appearance.
export function wardrobe() {
  const cache = new Map<
    string | number,
    { key: string; frames: Map<string, Texture> }
  >();
  return (id: string | number, look: Look, gear: AvatarGear, frame: Frame) => {
    const key = appearanceKey(look, gear);
    let entry = cache.get(id);
    if (!entry || entry.key !== key) {
      entry?.frames.forEach((t) => t.destroy(true));
      entry = { key, frames: new Map() };
      cache.set(id, entry);
    }
    const pose = [frame.view, frame.step, frame.action, frame.phase].join("/");
    let texture = entry.frames.get(pose);
    if (!texture) {
      texture = Texture.from(renderAvatar(look, frame, gear));
      entry.frames.set(pose, texture);
    }
    return texture;
  };
}

// Wildwood has no standalone atlas tile. Use its actual worn front layer.
const wildIcons = new Map<string, string>();
export function wearableIcon(g?: Finish) {
  if (g?.material !== "wildwood" || !g.id || !Object.hasOwn(catalog, g.id))
    return;
  const slot = catalog[g.id as Item].slot;
  if (
    slot !== "hat" &&
    slot !== "body" &&
    slot !== "pants" &&
    slot !== "gloves" &&
    slot !== "boots"
  )
    return;
  if (!wildIcons.has(slot)) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const c = canvas.getContext("2d")!;
    if (slot === "hat") {
      c.translate(48, 11);
      dressedHead(c, g, 0);
    } else {
      c.translate(48, 48);
      const outfit = outfits[catalog[g.id as Item].style];
      const rect =
        slot === "body"
          ? outfit[0]
          : slot === "gloves"
            ? splitPart(outfit[3], 0.54, true)
            : splitPart(outfit[4], 0.56, slot === "boots");
      c.scale(slot === "body" ? 1.5 : 3.2, slot === "body" ? 1.5 : 3.2);
      drawWearable(
        c,
        slot,
        0,
        g,
        slot === "body" ? 48 : 20,
        slot === "body" ? 54 : 22,
        { sheet: clothes, rect },
      );
    }
    wildIcons.set(slot, canvas.toDataURL());
  }
  return wildIcons.get(slot);
}
