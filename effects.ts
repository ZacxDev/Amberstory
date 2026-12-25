import { pickupSprite } from "./material-ui";
import { Container, Graphics, Sprite, type Texture } from "pixi.js";
import type { Impact } from "./feedback";
import type { Player, Point } from "./world";
import { sound } from "./audio";

const palettes = {
  branch: [0xffdaa0],
  flintStone: [0x697184, 0xafb5c4],
  pebble: [0xeee5d3],
  grass: [0xaaff66],
  reed: [0xffdc78, 0xd39c37],
  fern: [0xaaff66, 0x6e9238],
  tree: [0xffdaa0, 0xd68b46, 0xbbdc67],
  copperOre: [0xffae68, 0xb75c35, 0x78cfac],
  tinOre: [0xedf8ff, 0xb3bdd3, 0x697b93],
  ore: [0x83eaff, 0x579bf6, 0xecffff],
  rock: [0xb3a393, 0xeee5d3, 0xffcc6c],
  herb: [0xb1ef70, 0x5ab879, 0xffed9c],
  mushroom: [0xff9374, 0xffefc0, 0xe5be71],
  parry: [0x83d7ff, 0xfaffff, 0xb0f2fc],
  combat: [0xffb463, 0xffec99, 0xfffaf0],
  jump: [0xf9deb4, 0xfff5dd, 0xffecbe],
  roll: [0xeac28a, 0xffe6c3, 0xd0a265],
  hurt: [0xff6860, 0xffb46c, 0xffece4],
  wildlife: [0xf1d59e, 0xd5e99b, 0xfff6ce],
  build: [0xffda79, 0xd68335, 0xfff2b0],
  craft: [0xffe495, 0xffae47, 0xfffbde],
  latch: [0xffdf8b, 0xffc052, 0xfffada],
  treasure: [0xffb929, 0xffe88b, 0xfffecc],
  pickup: [0xffdf69, 0xfff4ae, 0xffffff],
};

export function effects(root: Container, textures: Record<string, Texture>) {
  const layer = root.addChild(new Container());
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const active = new Set<{
    node: Container;
    start: number;
    event: Impact;
    icon?: Sprite;
  }>();
  const arrows = new Set<{
    node: Graphics;
    start: number;
    event: Extract<Impact, { type: "arrow" }>;
  }>();
  function burst(event: Impact) {
    if (document.hidden) return;
    sound(event);
    if (event.type === "equip") return;
    if (event.type === "arrow") {
      if (reduced.matches) return;
      const node = layer.addChild(new Graphics());
      node.moveTo(-31, 0).lineTo(0, 0).stroke({ width: 4, color: 0x542911 });
      node.moveTo(-30, 0).lineTo(0, 0).stroke({ width: 2, color: 0xffcf66 });
      node.poly([-6, -3, 3, 0, -6, 3]).fill(0xfff7ce);
      node.poly([-22, 0, -31, -4, -28, 0, -31, 4]).fill(0xbf4923);
      arrows.add({ node, start: performance.now(), event });
      return;
    }
    const node = layer.addChild(new Container());
    const key = event.type === "harvest" ? event.source : event.type;
    const colors = palettes[key];
    const large = "final" in event && event.final;
    const movement = key === "roll" || key === "jump";
    const count = reduced.matches ? 3 : movement ? 6 : large ? 16 : 9;
    for (let i = 0; i < count; i++) {
      const g = node.addChild(new Graphics());
      if (movement) g.ellipse(0, 0, 7, 5);
      else if (
        i % 3 === 0 ||
        key === "pickup" ||
        key === "treasure" ||
        (key === "build" && large)
      ) {
        g.poly([
          0, -7, 1.6, -1.6, 5, 0, 1.6, 1.6, 0, 7, -1.6, 1.6, -5, 0, -1.6, -1.6,
        ]);
      } else if (key === "tree" || key === "herb" || key === "wildlife") {
        g.ellipse(0, 0, 5, 2);
      } else g.poly([-4, -3, 3, -2, 5, 2, -2, 4]);
      g.fill(colors[i % colors.length]);
    }
    const ring = node.addChild(new Graphics());
    if (key === "parry") {
      ring
        .arc(0, 0, 26, -Math.PI * 0.9, -Math.PI * 0.1)
        .stroke({ width: 4, color: 0x63caf1 });
      ring
        .arc(0, 0, 23, -Math.PI * 0.85, -Math.PI * 0.15)
        .stroke({ width: 2, color: 0xffffff });
      ring
        .poly([-14, -6, -2, -11, 13, -26, 2, -10, -4, 0, -3, -9])
        .fill(0xffffff);
    } else ring.circle(0, 0, 17).stroke({ width: 2, color: colors[colors.length - 1] });
    if (key === "combat" || key === "hurt") {
      ring.poly([-31, 19, -5, -4, 31, -19, 6, 4]).fill(0xfff7bf);
    }
    let icon: Sprite | undefined;
    if (event.type === "pickup") {
      icon = node.addChild(new Sprite(textures[pickupSprite(event.source)]));
      icon.anchor.set(0.5);
    }
    active.add({ node, start: performance.now(), event, icon });
  }
  function frame(players: Player[], zone: string) {
    const now = performance.now();
    for (const shot of arrows) {
      const { event: e, node } = shot;
      const t = (now - shot.start) / 240;
      if (t >= 1 || zone !== e.zone) {
        node.destroy();
        arrows.delete(shot);
        continue;
      }
      const dx = e.to.x - e.x,
        dy = e.to.y - e.y + 12;
      node.x = e.x + dx * t;
      node.y = e.y - 33 + dy * t - 70 * t * (1 - t);
      node.rotation = Math.atan2(dy - 70 + 140 * t, dx);
    }
    for (const item of active) {
      const { node, start, event: e, icon } = item;
      const complete = e.type === "build" && e.final;
      const t = (now - start) / (complete ? 950 : icon ? 490 : 560);
      if (t >= 1 || zone !== e.zone) {
        node.destroy({ children: true });
        active.delete(item);
        continue;
      }
      const u = 1 - (1 - t) ** 3;
      const to =
        e.type === "pickup"
          ? players.find((p) => p.id === e.player && p.zone === zone)
          : undefined;
      const travel = to && !reduced.matches ? t * t : 0;
      node.x = e.x + ((to?.x ?? e.x) - e.x) * travel;
      node.y =
        e.y -
        (e.type === "roll" || e.type === "jump" ? 3 : 24) +
        ((to?.y ?? e.y) - e.y - 20) * travel -
        (icon && !reduced.matches ? Math.sin(Math.PI * t) * 42 : 0);
      node.alpha = Math.min(1, (1 - t) * 2);
      if (complete && !reduced.matches) {
        node.y -= 58 * u;
        node.scale.set(1 + 0.95 * u);
      }
      const count = node.children.length - (icon ? 2 : 1);
      for (let i = 0; i < count; i++) {
        const bit = node.children[i],
          angle = i * 2.4;
        const radius = (reduced.matches ? 10 : 20 + (i % 5) * 6) * u;
        bit.x = Math.cos(angle) * radius;
        bit.y =
          Math.sin(angle) * radius * 0.65 +
          (reduced.matches ? 0 : icon ? 8 * t : 66 * t * t - 56 * t);
        bit.rotation = i % 3 === 0 ? 0 : angle + 5 * t;
        bit.scale.set(1 - t * 0.7);
      }
      const ring = node.children[count];
      ring.scale.set(0.35 + u * 1.35);
      if (e.type === "jump" || e.type === "roll") ring.scale.y *= 0.4;
      ring.alpha = Math.max(0, 1 - t * 2.6);
      if (icon) icon.scale.set((32 / icon.texture.height) * (1 - t * t));
    }
  }
  function building(sprite: Sprite, uid: number) {
    if (reduced.matches) return;
    for (const { start, event } of active) {
      if (event.type !== "build" || event.uid !== uid) continue;
      const t = (performance.now() - start) / (event.final ? 620 : 220);
      if (t >= 1) continue;
      // Keep the foot anchor fixed through a tap or the final settling bounce.
      const bounce = event.final
        ? -0.22 * Math.cos(3 * Math.PI * t) * (1 - t) ** 2
        : -0.055 * Math.sin(Math.PI * t);
      sprite.scale.y *= 1 + bounce;
      sprite.scale.x *= 1 - bounce * 0.35;
    }
  }
  function recoil(sprite: Sprite, mob: Point & { kind: string }) {
    for (const { start, event: e } of active) {
      if (
        e.type !== "combat" ||
        e.final ||
        e.source !== mob.kind ||
        Math.hypot(mob.x - e.x, mob.y - e.y) > 18
      )
        continue;
      const t = (performance.now() - start) / 260;
      if (t >= 1) continue;
      if (t < 0.45) sprite.tint = 0xff967e;
      if (!reduced.matches) {
        const squash = Math.sin(Math.PI * t) * 0.19;
        sprite.scale.x *= 1 + squash;
        sprite.scale.y *= 1 - squash;
      }
      break;
    }
  }
  return { burst, frame, building, recoil, reduced };
}
