import { Graphics, Sprite, Texture, type Container } from "pixi.js";
import type { Point } from "./world";

// A single reusable alpha rim follows the actual painted frame, including
// reflected animation, hover scale and non-central anchors. No shader needed.
export function targetOutline(parent: Container) {
  const canvas = document.createElement("canvas");
  const size = 192;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const rim = new Sprite(Texture.from(canvas));
  const marker = new Graphics();
  parent.addChild(rim, marker);
  rim.label = "controller-outline";
  let source: Texture | undefined;
  let width = 0,
    height = 0;
  function clear() {
    rim.visible = false;
    marker.clear();
  }
  clear();
  function draw(s: Sprite | undefined, at: Point, color: number) {
    const sx = Math.abs(parent.scale.x),
      sy = Math.abs(parent.scale.y);
    const image = s?.texture.source.resource;
    if (
      !s?.visible ||
      !s.width ||
      !s.height ||
      !(
        image instanceof HTMLImageElement ||
        image instanceof HTMLCanvasElement ||
        image instanceof ImageBitmap
      )
    ) {
      // Door signs and text-only interactions have no Pixi silhouette.
      marker
        .ellipse(at.x, at.y, 13 / sx, 5 / sy)
        .stroke({ color: 0x45290e, width: 4 / sx })
        .ellipse(at.x, at.y, 13 / sx, 5 / sy)
        .stroke({ color, width: 2 / sx });
      return;
    }
    const w = Math.max(1, Math.round(s.width * sx)),
      h = Math.max(1, Math.round(s.height * sy));
    const dx = size / (w + 6),
      dy = size / (h + 6);
    if (source !== s.texture || width !== w || height !== h) {
      source = s.texture;
      width = w;
      height = h;
      const f = source.frame,
        r = source.source.resolution;
      ctx.clearRect(0, 0, size, size);
      const stamp = (x: number, y: number) =>
        ctx.drawImage(
          image,
          f.x * r,
          f.y * r,
          f.width * r,
          f.height * r,
          (3 + x) * dx,
          (3 + y) * dy,
          w * dx,
          h * dy,
        );
      for (let i = 0; i < 8; i++)
        stamp(2 * Math.cos((i * Math.PI) / 4), 2 * Math.sin((i * Math.PI) / 4));
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, size, size);
      ctx.globalCompositeOperation = "destination-out";
      stamp(0, 0);
      ctx.globalCompositeOperation = "source-over";
      rim.texture.source.update();
    }
    rim.anchor.set(
      (3 + s.anchor.x * w) / (6 + w),
      (3 + s.anchor.y * h) / (6 + h),
    );
    rim.scale.set(
      (Math.sign(s.scale.x) * (s.width + 6 / sx)) / size,
      (Math.sign(s.scale.y) * (s.height + 6 / sy)) / size,
    );
    rim.position.copyFrom(s.position);
    rim.rotation = s.rotation;
    rim.tint = color;
    rim.visible = true;
  }
  return { clear, draw };
}
