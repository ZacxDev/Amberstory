import type { Player, Point } from "./world";
import { rescueProgress } from "./rescue";
import { art, icon } from "./icons";
import { ArrowUp } from "lucide";
import "./rescue-hud.css";

// These markers are guidance only. They never capture clicks over the map.
export function rescueHud() {
  const hud = document.createElement("div");
  hud.id = "moss-wave";
  hud.hidden = true;
  hud.innerHTML = `<div role="status">${art("kit-bow")}<div><strong></strong><small></small></div></div>`;
  const title = hud.querySelector("strong")!,
    detail = hud.querySelector("small")!;
  const signs = Array.from({ length: 3 }, () => {
    const marker = document.createElement("div");
    marker.className = "moss-bearing";
    marker.innerHTML = icon(ArrowUp);
    hud.append(marker);
    return marker;
  });
  document.querySelector("#ui")!.append(hud);
  return (p: Player, t: number, project: (a: Point) => Point) => {
    const { phase, wave, enemies, nextAt, arrived } = p.rescue;
    const active = phase === "fighting" && !p.dead && p.zone === "Outskirts";
    if (hud.hidden === active) hud.hidden = !active;
    if (!active) return;
    const label = "Wave " + wave + " of 2";
    const left = 5 - rescueProgress(p);
    const status = !arrived
      ? (wave === 1 ? "Wolves in " : "Regroup · ") +
        Math.max(1, Math.ceil((nextAt - t) / 20)) +
        "s"
      : (wave === 1 ? left - 3 : left) + " left";
    if (label !== title.textContent) title.textContent = label;
    if (status !== detail.textContent) detail.textContent = status;
    const at = project(p);
    const used: Point[] = [];
    signs.forEach((sign, i) => {
      const enemy = enemies[i];
      if (!enemy) {
        sign.hidden = true;
        return;
      }
      const { x, y } = project(enemy);
      if (x >= 0 && x < innerWidth && y >= 0 && y < innerHeight) {
        sign.hidden = true;
        return;
      }
      const dx = x - at.x,
        dy = y - at.y;
      const clamp = (a: number, l: number, r: number) =>
        Math.min(Math.max(a, l), r);
      const pad = 28,
        top = Math.min(155, innerHeight * 0.3),
        bottom = innerHeight - Math.min(135, innerHeight * 0.27);
      const scale = Math.min(
        dx > 0
          ? (innerWidth - pad - at.x) / dx
          : dx < 0
            ? (pad - at.x) / dx
            : Infinity,
        dy > 0 ? (bottom - at.y) / dy : dy < 0 ? (top - at.y) / dy : Infinity,
      );
      const point = {
        x: clamp(at.x + dx * scale, pad, innerWidth - pad),
        y: clamp(at.y + dy * scale, top, bottom),
      };
      for (const last of used)
        if (Math.hypot(point.x - last.x, point.y - last.y) < 42) {
          if (Math.abs(dx) > Math.abs(dy))
            point.y = last.y + (last.y > innerHeight / 2 ? -44 : 44);
          else point.x = last.x + (last.x > innerWidth / 2 ? -44 : 44);
        }
      used.push(point);
      sign.hidden = false;
      sign.style.left = Math.round(point.x) + "px";
      sign.style.top = Math.round(point.y) + "px";
      sign.style.setProperty(
        "--bearing",
        Math.atan2(dy, dx) + Math.PI / 2 + "rad",
      );
      if (sign.dataset.kind !== enemy.kind) {
        sign.dataset.kind = enemy.kind;
        sign.setAttribute("aria-label", enemy.kind + " approaching");
        sign.querySelector("img")?.remove();
        sign.insertAdjacentHTML("beforeend", art(enemy.kind));
      }
    });
  };
}
