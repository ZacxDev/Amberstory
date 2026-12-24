import { toolSlots, type Tool } from "./equipment";
import { toolHeads, headTool, type Head } from "./axe-model";
import { axeTemplate, cords, type Cord } from "./axe-model";

const specs = axeTemplate.parts;
const layers = new Map<string, HTMLImageElement>();
await Promise.all(
  Object.values(specs)
    .map((s) => s.layer)
    .map(async (key) => {
      const img = new Image();
      img.src = "/art/" + key + ".webp";
      await img.decode();
      layers.set(key, img);
    }),
);

// Vertical tools share a centered grip. The axe has an offset haft.
const sprites = new Map<string, { sprite: HTMLCanvasElement; image: string }>();
for (const tool of toolSlots)
  for (const cord of cords) {
    const sprite = document.createElement("canvas");
    const spear = tool === "spear";
    sprite.width = tool === "axe" ? 146 : spear ? 68 : 216;
    sprite.height = 260;
    const c = sprite.getContext("2d")!;
    c.imageSmoothingQuality = "high";
    const head = layers.get(specs[toolHeads[tool]].layer)!;
    const wrap = layers.get(specs[cord].layer)!;
    const shaft = layers.get(specs.wood.layer)!;
    if (tool === "axe") {
      c.drawImage(shaft, 10, 0, 50, 260);
      c.drawImage(head, 29, 12, 117, 105);
      c.drawImage(wrap, 0, 21, 72, 86);
    } else if (spear) {
      c.drawImage(shaft, 23, 65, 22, 195);
      c.drawImage(head, 7, 0, 54, 91);
      c.drawImage(wrap, 17, 72, 34, 31);
    } else {
      c.drawImage(shaft, 85, 0, 46, 260);
      if (tool === "pickaxe") c.drawImage(head, 0, 15, 216, 78);
      else c.drawImage(head, 21, 11, 174, 92);
      c.drawImage(wrap, 78, 11, 60, 82);
    }
    const icon = document.createElement("canvas");
    icon.width = icon.height = 144;
    const ctx = icon.getContext("2d")!;
    ctx.translate(70, 76);
    ctx.rotate(Math.PI / 4);
    const scale = spear ? 0.54 : tool === "axe" ? 0.5 : 0.42;
    ctx.drawImage(
      sprite,
      (-sprite.width * scale) / 2,
      (-sprite.height * scale) / 2,
      sprite.width * scale,
      sprite.height * scale,
    );
    sprites.set(tool + cord, {
      sprite,
      image:
        '<img alt="" class="assembled-axe" src="' + icon.toDataURL() + '">',
    });
  }
export const axeSprite = (cord: Cord, tool: Tool = "axe") =>
  sprites.get(tool + cord)!.sprite;
export const axeIcon = (cord: Cord, head: Head = "axeHead") =>
  sprites.get(headTool[head] + cord)!.image;
