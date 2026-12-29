import { art } from "./icons";

// Keep the same button and artwork while the hold changes state. Only the
// ring and native progress meter change on each tick.
export function craftFace(image: string, label: string, active = false) {
  return `<span class="craft-face" aria-hidden="true"><span class="craft-dial" data-working="${active}">${art(image)}</span>${label ? `<span>${label}</span>` : ""}</span>`;
}
export function paintCraftRing(root: ParentNode, fraction: number) {
  const angle = Math.round(Math.min(1, Math.max(0, fraction)) * 360) + "deg";
  for (const dial of root.querySelectorAll<HTMLElement>(
    ".craft-dial[data-working=true]",
  )) {
    if (dial.style.getPropertyValue("--turn") !== angle)
      dial.style.setProperty("--turn", angle);
  }
}
