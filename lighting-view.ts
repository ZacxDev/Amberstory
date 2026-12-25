import type { Graphics, Sprite } from "pixi.js";
import { buildingHeight } from "./footprints";
import {
  isLampKind,
  lampPlans,
  lampPosition,
  placementReason,
  personalLight,
  lightSources,
  regionalGround,
  surveyGround,
  lightAt,
  lampOn,
  type Fixture,
  type LightSource,
} from "./lighting";
import { nightActivity } from "./night";
import { dist, type Point, type World, type Player } from "./world";
import { timeAt } from "./clock";

type Draw = (
  id: string,
  k: string,
  a: Point,
  h: number,
  click?: string,
  smooth?: boolean,
  shadow?: boolean,
) => Sprite;
function heightOffset(p: Player, f: Pick<Fixture, "kind" | "x" | "y">) {
  switch (f.kind) {
    case "wall-torch":
      return 34 + p.wall * 8;
    case "beacon": {
      const site = p.buildings.find(
        (b) => b.kind === "tower" && b.x === f.x && b.y === f.y,
      );
      return buildingHeight("tower", site?.exteriorLevel ?? site?.level) - 15;
    }
    case "hearth-light":
      return 23;
    default:
      return 0;
  }
}

export function drawLights(
  w: World,
  p: Player,
  placing: string,
  mouse: Point,
  draw: Draw,
) {
  const night = timeAt(w.t).night;
  if (night && !p.zone.includes("/")) {
    for (const a of w.players) {
      if (
        a.offline ||
        a.zone !== p.zone ||
        a.anim > w.t ||
        a.craft ||
        a.motion.rollUntil > w.t ||
        a.motion.jumpUntil > w.t
      )
        continue;
      const held = personalLight(a);
      if (!held) continue;
      const torch = held.kind === "torch";
      const side = a.motion.dir.x < 0 ? -1 : 1;
      const sprite = draw(
        "hand-light-" + a.id,
        held.kind,
        { x: a.x + side * 19, y: a.y - 18 },
        torch ? 35 : 24,
        "",
        true,
        false,
      );
      sprite.zIndex = a.y + 2;
      sprite.scale.x *= side;
      sprite.tint = 0xffffff;
    }
  }
  for (const owner of w.players)
    for (const f of owner.lighting.fixtures) {
      if ((f.zone ?? owner.name) !== p.zone) continue;
      const offset = heightOffset(owner, f);
      // Raise the sprite anchor to the fixture's mounting point. The hit target
      // stays aligned with the artwork and sorts with the structure at its feet.
      const sprite = draw(
        "light-" + owner.id + "-" + f.uid,
        f.kind,
        f,
        lampPlans[f.kind].height,
        owner === p ? "fixture-" + f.uid : "",
        false,
        !offset,
      );
      sprite.anchor.y = 1 + offset / sprite.height;
      if (offset) sprite.zIndex = f.y + 1;
      if ((f.zone && owner.offline) || !lampOn(owner, f)) {
        sprite.tint = 0x827870;
        sprite.alpha = 0.75;
      } else if (night) sprite.tint = 0xffffff;
      if (sprite.zIndex > p.y && dist(f, p) < 44) sprite.alpha = 0.5;
    }
  const key = placing.slice(6);
  if (!placing.startsWith("light-") || !isLampKind(key)) return;
  const at = lampPosition(p, key, mouse);
  const ghost = draw(
    "fixture-ghost",
    key,
    at,
    lampPlans[key].height,
    "",
    false,
    false,
  );
  ghost.anchor.y = 1 + heightOffset(p, { ...at, kind: key }) / ghost.height;
  ghost.alpha = 0.83;
  ghost.zIndex = 1200;
  ghost.tint = placementReason(w, p, key, mouse) ? 0xff7777 : 0x95ffab;
}

const coverageKeys = new WeakMap<Graphics, string>();
export function drawCoverage(
  w: World,
  p: Player,
  placing: string,
  mouse: Point,
  g: Graphics,
) {
  const key = placing.slice(6);
  if (
    !placing.startsWith("light-") ||
    !isLampKind(key) ||
    (p.zone !== p.name && !regionalGround(p.zone))
  ) {
    if (coverageKeys.delete(g)) g.clear();
    return;
  }
  const at = lampPosition(p, key, mouse);
  const invalid = !!placementReason(w, p, key, mouse);
  const signature = [
    p.zone,
    key,
    at.x,
    at.y,
    invalid,
    Math.floor(w.t / 10),
  ].join(":");
  if (coverageKeys.get(g) === signature) return;
  coverageKeys.set(g, signature);
  g.clear();
  const sources = lightSources(w, p.zone, true),
    townSamples = surveyGround(p.zone);
  const potential: LightSource[] = [
    ...sources,
    { kind: key, radius: lampPlans[key].radius, ...at },
  ];
  // Batch contiguous cells of equal color into a single span per row.
  let run = -1,
    span = 0;
  function flush(i: number) {
    if (!span) return;
    const start = townSamples[i - span];
    g.rect(start.x - 12.5, start.y - 9, 25 * span, 18).fill({
      color: [0x172442, 0xdf7e22, 0xffce58, 0xffea79][run],
      alpha: run === 3 ? 0.42 : 0.29,
    });
    span = 0;
  }
  for (let i = 0; i < townSamples.length; i++) {
    const s = townSamples[i],
      current = lightAt(sources, s),
      projected = lightAt(potential, s);
    const shade = current >= 1 ? 2 : projected >= 1 ? 3 : projected > 0 ? 1 : 0;
    const prev = townSamples[i - 1];
    if (run !== shade || !prev || s.y !== prev.y || s.x - prev.x !== 25)
      flush(i);
    run = shade;
    span++;
  }
  flush(townSamples.length);
  for (const danger of nightActivity(w, p.zone))
    g.ellipse(danger.x, danger.y, 34, 23).fill({ color: 0xc53229, alpha: 0.5 });
  const radius = lampPlans[key].radius;
  g.ellipse(at.x, at.y, radius, radius / 1.45).stroke({
    width: 2.5,
    color: invalid ? 0xfc654a : 0xffefaf,
    alpha: 0.95,
  });
}
