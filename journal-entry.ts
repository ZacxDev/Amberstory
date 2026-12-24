import { ChevronDown } from "lucide";
import { icon } from "./icons";

// HUD and journal are independent. Keep the fold keyed to the objective,
// even when its counts change or an earlier entry is completed.
export function entry(id: string, heading: string, content: string) {
  return `<details class="objective-entry" data-entry="${id}"><summary>${heading}${icon(ChevronDown)}</summary>${content}</details>`;
}
const folded = new Map<string, boolean>();
export function restoreEntries(root: HTMLElement) {
  for (const panel of root.querySelectorAll<HTMLDetailsElement>(
    "details[data-entry]",
  )) {
    const key =
      "maple.entry." +
      (root.tagName === "DIALOG" ? "journal." : "hud.") +
      panel.dataset.entry;
    if (!folded.has(key))
      folded.set(key, localStorage.getItem(key) === "closed");
    panel.open = !folded.get(key);
    panel.ontoggle = () => {
      if (!panel.isConnected || folded.get(key) === !panel.open) return;
      folded.set(key, !panel.open);
      localStorage.setItem(key, panel.open ? "open" : "closed");
    };
  }
}
