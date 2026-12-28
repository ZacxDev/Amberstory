import { avatarSources } from "./avatar-sources";

export type AvatarImage = HTMLImageElement | HTMLCanvasElement;
type Images = Record<string, AvatarImage>;
type Preview = [number, number, string];

async function decode(src: string, background = false) {
  const image = new Image();
  if (background) image.fetchPriority = "low";
  image.src = src;
  await image.decode();
  return image;
}

// Restore source coordinates once so every subsequent draw, crop and mask
// uses the same units as the full artwork, including custom hair and armor.
async function preview([w, h, data]: Preview) {
  const image = await decode("data:image/webp;base64," + data);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, w, h);
  return canvas;
}

async function originals(fallback?: Images) {
  const images: Images = {};
  const queue = [...avatarSources];
  async function worker() {
    for (let name; (name = queue.shift());) {
      const src = "/art/" + name + ".webp";
      try {
        images[name] = await decode(src, !!fallback);
      } catch {
        // Keep the corresponding preview if connectivity disappeared.
        images[name] = fallback?.[name] ?? (await decode(src));
      }
    }
  }
  await Promise.all(Array.from({ length: fallback ? 3 : 8 }, worker));
  return images;
}

export async function loadAvatar(install: (images: Images) => void) {
  const packet = document.querySelector<HTMLLinkElement>("#avatar-preview");
  if (packet) {
    try {
      const response = await fetch(packet.href);
      if (!response.ok) throw new Error(String(response.status));
      const data: Record<string, Preview> = await response.json();
      const first: Images = {};
      await Promise.all(
        avatarSources.map(async (key) => {
          first[key] = await preview(data[key]);
        }),
      );
      install(first);
      performance.mark("amberstory:avatar-preview");
      window.addEventListener(
        "amberstory:playable",
        async () => {
          const full = await originals(first);
          install(full);
          performance.mark("amberstory:avatar-restored");
          window.dispatchEvent(new Event("amberstory:avatar-restored"));
        },
        { once: true },
      );
      return;
    } catch (error) {
      console.warn(
        "Loading original avatar artwork after preview error",
        error,
      );
    }
  }
  install(await originals());
  performance.mark("amberstory:avatar-restored");
}
