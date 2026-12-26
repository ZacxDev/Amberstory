import { Texture, type Sprite } from "pixi.js";
import type { Point } from "./world";
import { warning, type Threat } from "./combat";

const birds = ["bluebird", "owl", "eagle"];
const bounds = ["fox", "cat", "squirrel", "chipmunk", "marmot"];
export const strideArt = [...birds, ...bounds].flatMap((name) =>
  [0, 1].map((i) => "stride-" + name + "-" + i),
);

// Fractional hinge height and cuts between paws in the left-facing paintings.
// Separate feet take turns carrying weight. Wider stances use diagonal pairs.
const feet: Record<string, number[]> = {
  hen: [0.85, 0.51],
  pigeon: [0.84, 0.47],
  duck: [0.84, 0.45],
  heron: [0.71, 0.42],
  horse: [0.71, 0.34, 0.53, 0.71],
  mule: [0.73, 0.38, 0.56, 0.74],
  stag: [0.73, 0.38, 0.56, 0.72],
  goat: [0.75, 0.38, 0.55, 0.72],
  otter: [0.84, 0.32, 0.61, 0.81],
  muskrat: [0.82, 0.26, 0.48, 0.66],
  turtle: [0.76, 0.35, 0.68],
  wolf: [0.72, 0.31, 0.49, 0.7],
  timberwolf: [0.73, 0.3, 0.46, 0.66],
  nightfang: [0.73, 0.3, 0.47, 0.65],
  hollowhound: [0.73, 0.3, 0.46, 0.66],
  duskrat: [0.79, 0.28, 0.53],
  bear: [0.74, 0.29, 0.53, 0.75],
  ram: [0.73, 0.38, 0.54, 0.75],
  leopard: [0.72, 0.25, 0.51, 0.73],
  briarback: [0.81, 0.32, 0.54, 0.72],
  reedlurker: [0.79, 0.28, 0.48, 0.69],
  tusker: [0.73, 0.35, 0.55, 0.74],
  matriarch: [0.77, 0.33, 0.62, 0.8],
  nightcrawler: [0.69, 0.22, 0.43, 0.62, 0.8],
  crawler: [0.74, 0.19, 0.48, 0.79],
  sporecap: [0.81, 0.5],
  direcap: [0.81, 0.5],
  mooncap: [0.8, 0.5],
  cap: [0.83, 0.5],
  golem: [0.8, 0.5],
  titan: [0.78, 0.5],
  barkbound: [0.76, 0.5],
  npc3: [0.82, 0.5],
  hollow: [0.81, 0.28, 0.53, 0.76],
  briarking: [0.82, 0.32, 0.49, 0.68],
  thornvine: [0.84, 0.31, 0.54, 0.76],
};
const flap: Record<string, number[]> = {
  bee: [0.53, 0.47],
  dragonfly: [0.47, 0.53],
  butterfly: [0.36, 0.62],
  duskmoth: [0.38, 0.55],
  shardwing: [0.5, 0.4],
};

// Split the painted lower limbs along the gaps between hooves. Each pair
// gives the cut at the knee and the hoof. The tail stays on the body layer.
const legs: Record<string, [number, ...[number, number][]]> = {
  horse: [0.72, [0.374, 0.344], [0.55, 0.516], [0.72, 0.691], [0.931, 0.875]],
  mule: [0.758, [0.413, 0.39], [0.578, 0.56], [0.743, 0.713], [0.895, 0.89]],
  timberwolf: [
    0.76,
    [0.308, 0.25],
    [0.48, 0.47],
    [0.648, 0.618],
    [0.82, 0.824],
  ],
  stag: [0.8, [0.409, 0.368], [0.6, 0.54], [0.815, 0.764], [1, 1]],
  goat: [0.809, [0.41, 0.39], [0.62, 0.585], [0.79, 0.766], [1, 1]],
};

function stepLegs(
  skin: string,
  frame: number,
  w: number,
  h: number,
  src: Uint32Array,
  out: Uint32Array,
) {
  const model = legs[skin];
  const [pivot, ...cuts] = model;
  const top = Math.ceil(h * pivot);
  const edge = (i: number, y: number) => {
    if (i < 0) return 0;
    const [upper, lower] = cuts[i];
    return Math.round(
      w * (upper + (lower - upper) * Math.min(1, (y - top) / (h - top))),
    );
  };
  // Clear only the legs. Draw the far pair first so the near hooves
  // naturally pass in front of them, without clipping at a strip boundary.
  for (let y = top; y < h; y++) out.fill(0, y * w, y * w + edge(3, y));
  for (const i of [0, 2, 1, 3]) {
    const cycle = (frame / 16 + [0, 0.5, 0.75, 0.25][i]) % 1;
    const swing = Math.max(0, Math.sin((cycle - 0.5) * 2 * Math.PI));
    const reach = 0.054 * h * (1 - Math.abs(4 * cycle - 2));
    const rise = Math.round(swing * 0.046 * h);
    const bottom = h - 1 - rise;
    for (let y = top; y <= bottom; y++) {
      const depth = (y - top) / (bottom - top);
      const sy = Math.min(h - 1, Math.round(y + rise * depth));
      const bend =
        Math.sin(depth * Math.PI) * swing * h * (i < 2 ? -0.023 : 0.019);
      const dx = Math.round(reach * depth + bend);
      const limit = edge(i, sy);
      for (let x = edge(i - 1, sy); x < limit; x++) {
        const dest = x + dx;
        if (dest < 0 || dest >= w) continue;
        const pixel = src[sy * w + x];
        if (pixel >>> 24 > 12) out[y * w + dest] = pixel;
      }
    }
  }
}

// Assemble small, reusable cutout frames from each original sprite's pixels.
// Keep the moving silhouette as the pointer mask, including mirrored poses.
export function creatureFrames(
  textures: Record<string, Texture>,
  masks: Map<string, ImageData>,
) {
  return (skin: string, frame: number) => {
    const key = skin + "-pose-" + frame;
    if (!frame || (!feet[skin] && !flap[skin])) return skin;
    if (textures[key]) return key;
    const pixels = masks.get(skin);
    if (!pixels) return skin;
    const { width: w, height: h } = pixels;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    const wave = Math.sin((frame * Math.PI) / 4);
    const dest = ctx.createImageData(w, h);
    const src = new Uint32Array(pixels.data.buffer);
    const output = new Uint32Array(dest.data.buffer);
    output.set(src);
    // Bind each wing or foot to its own pivot. Weight falls to zero at
    // neighboring joints so the skin stays connected through the swing.
    function hinge(
      x0: number,
      x1: number,
      px: number,
      py: number,
      angle: number,
      raise: number,
      wing: boolean,
    ) {
      const cos = Math.cos(angle),
        sin = Math.sin(angle);
      const reach = wing ? py : h - py;
      for (let y = wing ? 0 : py; y < (wing ? py : h); y++) {
        const dy = y - py;
        const weight = Math.min(1, Math.abs(dy) / (reach * 0.54));
        for (let x = x0; x < x1; x++) {
          const dx = x - px;
          const side = Math.min(
            1,
            (x - x0) / (w * 0.06),
            (x1 - x) / (w * 0.06),
          );
          const influence = weight * side;
          const u = Math.round(x + influence * (dx * (cos - 1) + dy * sin));
          const v = Math.round(
            y + influence * (dy * (cos - 1) - dx * sin + raise),
          );
          output[y * w + x] =
            u < 0 || u >= w || v < 0 || v >= h ? 0 : src[v * w + u];
        }
      }
    }
    if (legs[skin]) stepLegs(skin, frame - 1, w, h, src, output);
    else if (flap[skin]) {
      const [x, y] = flap[skin],
        px = Math.round(x * w),
        py = Math.round(y * h);
      if (skin === "shardwing") {
        const span = Math.round(w * 0.34);
        hinge(0, span, span, py, -(wave + 1) * 0.14, 0, true);
        hinge(w - span, w, w - span, py, (wave + 1) * 0.14, 0, true);
      } else hinge(px, w, px, py, (wave + 1) * 0.14, 0, true);
    } else {
      const [pivot, ...cuts] = feet[skin],
        py = Math.round(pivot * h);
      let x = 0;
      for (const [i, end] of [...cuts, 1].entries()) {
        const r = Math.round(end * w);
        const gait = (i % 2 ? -1 : 1) * wave;
        hinge(
          x,
          r,
          (x + r) / 2,
          py,
          gait * 0.29,
          Math.max(0, (i % 2 ? -1 : 1) * Math.cos((frame * Math.PI) / 4)) *
            h *
            0.057,
          false,
        );
        x = r;
      }
    }
    ctx.putImageData(dest, 0, 0);
    masks.set(key, dest);
    textures[key] = Texture.from(canvas);
    return key;
  };
}

export function locomotion() {
  const history = new Map<
    string,
    Point & {
      tick: number;
      phase: number;
      moving: boolean;
      left: boolean;
      skin: string;
    }
  >();
  return {
    reset: () => history.clear(),
    sample(
      id: string,
      skin: string,
      at: Point,
      t: number,
      height: number,
      left: boolean,
    ) {
      let prev = history.get(id);
      if (!prev || prev.skin !== skin || t < prev.tick || t - prev.tick > 12) {
        prev = {
          x: at.x,
          y: at.y,
          tick: t,
          phase: 0,
          moving: false,
          left,
          skin,
        };
        history.set(id, prev);
      } else if (prev.tick !== t || at.x !== prev.x || at.y !== prev.y) {
        const dx = at.x - prev.x,
          dist = Math.hypot(dx, at.y - prev.y);
        if (dist > 0 && dist < 0.012 && t === prev.tick) return prev;
        prev.moving = dist >= 0.012 && dist < 100;
        if (prev.moving) {
          if (Math.abs(dx) > 0.012) prev.left = dx < 0;
          const stride = legs[skin]
            ? 0.218
            : // Twice the foot sweep per cycle. Keep the support leg
              // traveling backwards at roughly the speed of the body.
              feet[skin]
              ? Math.max(0.2, (1 - feet[skin][0]) * 1.16)
              : skin === "boar" || skin === "deer"
                ? 0.73
                : skin === "rabbit"
                  ? 0.95
                  : skin === "duskrat" || skin === "nightcrawler"
                    ? 0.45
                    : skin === "golem" || skin === "titan"
                      ? 0.89
                      : 0.68;
          prev.phase = (prev.phase + dist / (height * stride)) % 1;
        } else prev.phase = 0;
        Object.assign(prev, { x: at.x, y: at.y, tick: t });
      }
      return prev;
    },
  };
}

export function creaturePose(
  skin: string,
  t: number,
  seed: number,
  phase: number,
  moving: boolean,
  reduced: boolean,
  threat?: Threat,
) {
  const bird = birds.includes(skin),
    wing = flap[skin],
    flight = bird || !!wing;
  const spirit = ["wisp", "gloomwisp", "phantom", "drownedlantern"].includes(
    skin,
  );
  let lift = flight ? 35 : spirit ? 10 : 0,
    texture = skin,
    frame = 0,
    scale = 1,
    sway = 0;
  if (reduced) return { texture, frame, lift, scale, sway };
  const clock = t + seed * 13;
  const breath = Math.sin(clock * 0.14);
  scale += breath * 0.014;
  const pulse = Math.sin(phase * 2 * Math.PI);
  if (flight) {
    const period =
      skin === "bee"
        ? 4
        : skin === "dragonfly"
          ? 5
          : skin === "bluebird"
            ? 8
            : skin === "eagle"
              ? 18
              : 13;
    const beat = (clock % period) / period;
    if (bird) texture = "stride-" + skin + "-" + Number(beat >= 0.5);
    else frame = Math.floor(beat * 8);
    lift += Math.sin(beat * Math.PI * 2 - 1) * 3 + 6 * Math.sin(clock * 0.11);
  } else if (spirit) {
    lift += 7 * Math.sin(clock * 0.17);
    sway = Math.sin(clock * 0.12) * 0.1;
  } else if (moving) {
    if (bounds.includes(skin)) {
      texture = "stride-" + skin + "-" + Number(phase > 0.52);
      lift = Math.max(0, pulse) * (skin === "cat" ? 1 : 6);
    } else if (
      [
        "slime",
        "bogslime",
        "sapling",
        "shadowslime",
        "hare",
        "goldenhare",
        "frog",
      ].includes(skin)
    ) {
      const jump = Math.max(0, Math.sin(((phase - 0.14) * Math.PI) / 0.72));
      lift = jump * (skin === "frog" ? 13 : 8);
      scale += 0.09 * jump - 0.15 * Math.max(0, Math.cos(phase * 2 * Math.PI));
    } else {
      frame = legs[skin] ? 1 + Math.floor(phase * 16) : Math.floor(phase * 8);
      const heavy = skin === "titan" || skin === "golem";
      sway = pulse * (heavy ? 0.085 : 0.038);
      lift = 0;
      scale -= pulse * pulse * (heavy ? 0.032 : 0.019);
    }
  } else if (["hollow", "thornvine", "briarking"].includes(skin))
    sway = 0.042 * breath;
  if (threat) {
    const { progress } = warning(threat, t);
    const brace = Math.sin(Math.PI * progress);
    scale -= brace * (threat.move === "Slam" ? 0.21 : 0.11);
    sway += brace * (threat.move === "Sweep" ? 0.22 : 0.095);
    if (feet[skin]) frame = progress > 0.74 ? 6 : 2;
  }
  return { texture, frame, lift, scale, sway };
}

export function poseBody(
  sprite: Sprite,
  shadow: Sprite | undefined,
  pose: ReturnType<typeof creaturePose>,
  left: boolean,
) {
  sprite.scale.x *= (left ? 1 : -1) / Math.sqrt(pose.scale);
  sprite.scale.y *= pose.scale;
  sprite.skew.x = pose.sway * (left ? 1 : -1);
  sprite.anchor.y = 1 + pose.lift / sprite.height;
  if (shadow && pose.lift > 0) {
    const size = 1 - Math.min(0.45, pose.lift * 0.009);
    shadow.alpha *= size;
    shadow.scale.x *= size;
  }
}
