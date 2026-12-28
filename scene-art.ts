import { Texture } from "pixi.js";
import { paintedName } from "./material-art";
import { roomArt } from "./rooms";

type Sheet = {
  url: string;
  width: number;
  height: number;
  cells: Record<string, [number, number, number, number]>;
};
type Original = HTMLImageElement | HTMLCanvasElement;
const isBackdrop = (key: string) => /^(room-|vale-)/.test(key);
const asset = (key: string) => paintedName(roomArt(key));

async function image(url: string, priority: "high" | "auto" | "low") {
  const img = new Image();
  img.fetchPriority = priority;
  img.src = url;
  await img.decode();
  return img;
}

export function roomBackground(kind: string, furnished: boolean) {
  if (kind === "tent") return "room-tent";
  return roomArt(
    "room-" + (furnished ? (kind === "forge" ? "stone" : "timber") : kind),
  );
}

// Build-time sheets give each visible object its own painted silhouette before
// individual requests complete. Use the original dimensions from frame one:
// camera bounds, picker masks and ground coordinates must never jump.
export async function sceneArt(
  names: string[],
  textures: Record<string, Texture>,
  masks: Map<string, ImageData>,
  initial: string,
) {
  const sheets: Sheet[] = import.meta.env.AMBER_SCENE_SHEETS ?? [];
  const previews = await Promise.all(
    sheets.map((s) => image(s.url, "high").catch(() => null)),
  );
  const aliases = new Map<string, string[]>();
  for (const name of new Set([...names, ...names.map(roomArt)])) {
    const key = asset(name);
    const row = aliases.get(key) ?? [];
    row.push(name);
    aliases.set(key, row);
  }
  const loaded = new Set<string>();
  const pending = new Map<string, Promise<void>>();
  const retry = new Map<string, number>();

  function install(key: string, source: Original) {
    const texture = Texture.from(source);
    let mask: ImageData | undefined;
    if (!isBackdrop(key) && source.width < 640) {
      const canvas = document.createElement("canvas");
      canvas.width = source.width;
      canvas.height = source.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(source, 0, 0);
      mask = ctx.getImageData(0, 0, source.width, source.height);
    }
    for (const name of aliases.get(key)!) {
      textures[name] = texture;
      if (mask) masks.set(name, mask);
    }
  }

  function preview(key: string) {
    const index = isBackdrop(key) ? 1 : 0;
    const sheet = sheets[index];
    const cell = sheet?.cells[key];
    const canvas = document.createElement("canvas");
    canvas.width = cell?.[2] ?? (isBackdrop(key) ? 2340 : 64);
    canvas.height = cell?.[3] ?? (isBackdrop(key) ? 1520 : 64);
    const ctx = canvas.getContext("2d")!;
    const img = previews[index];
    if (img && cell) {
      ctx.drawImage(
        img,
        cell[0],
        cell[1],
        sheet.width,
        sheet.height,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    } else {
      // A missing file must not make the entire world unusable. Keep a
      // clickable silhouette while retrying on the next connected frame.
      ctx.fillStyle = isBackdrop(key) ? "#9fc856" : "#ad7938";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    install(key, canvas);
  }

  function request(key: string, priority: "auto" | "low") {
    if (loaded.has(key) || !aliases.has(key)) return;
    if (pending.has(key)) return pending.get(key);
    if ((retry.get(key) ?? 0) > performance.now()) return;
    // Keep the terrain cache discriminator used by pre-road saves.
    const url =
      "/art/" + key + ".webp" + (key.startsWith("vale-") ? "?terrain=2" : "");
    const job = image(url, priority)
      .then((img) => {
        install(key, img);
        loaded.add(key);
        retry.delete(key);
      })
      .catch(() => {
        retry.set(key, performance.now() + 5000);
      })
      .finally(() => pending.delete(key));
    pending.set(key, job);
    return job;
  }

  // In development, on builders without ImageMagick, or if the sheet was
  // lost, use original sprites directly. Never await a distant room or zone.
  await Promise.all(
    [...aliases.keys()].map((key) => {
      const index = isBackdrop(key) ? 1 : 0;
      if (previews[index] && sheets[index].cells[key]) return;
      if (!index || key === asset(initial)) return request(key, "auto");
    }),
  );

  function get(name: string) {
    if (loaded.has(name)) return textures[name];
    const key = asset(name);
    if (!aliases.has(key)) return textures[name];
    if (!loaded.has(key)) {
      if (!textures[name]) preview(key);
      request(key, "auto");
    }
    return textures[name];
  }
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; metered?: boolean; type?: string };
    }
  ).connection;
  const warmAfter = performance.now() + 1000;
  return {
    get,
    ready: (name: string) => loaded.has(asset(name)),
    warm(name: string) {
      if (
        performance.now() < warmAfter ||
        connection?.saveData ||
        connection?.metered ||
        connection?.type === "cellular"
      )
        return;
      request(asset(name), "low");
    },
  };
}
