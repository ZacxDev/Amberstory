import { beep } from "./audio";
import { timeAt } from "./clock";
import { place } from "./geography";
import { crossing, travelFrame } from "./travel-timing";
import "./travel-fade.css";

let blocked = false;
export const travelBlocked = () => blocked;

export function travelFade(cancelAim: () => void) {
  const overlay = document.createElement("div");
  overlay.id = "travel-fade";
  overlay.hidden = true;
  const veil = document.createElement("span");
  overlay.append(veil);
  const title = document.createElement("div");
  title.setAttribute("role", "status");
  title.setAttribute("aria-atomic", "true");
  const destination = document.createElement("strong");
  const clock = document.createElement("small");
  title.append(destination, clock);
  overlay.append(title);
  document.body.append(overlay);
  // Keep keyup and pointer releases live. No command should be issued to
  // a landmark behind the curtain while the old view is on screen.
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        blocked &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        event.key !== "Escape"
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );

  let active: ReturnType<typeof crossing> | undefined;
  let start = 0;
  function clear() {
    for (const motion of overlay.getAnimations({ subtree: true }))
      motion.cancel();
    active = undefined;
    overlay.hidden = true;
    blocked = false;
  }
  return {
    // The simulation and network snapshots keep going. Only defer scene
    // updates until the previous frame has been completely covered.
    hold(area: string, zone: string, tick: number, reduced: boolean) {
      if (!active && area === zone) return false;
      if (
        !area ||
        document.hidden ||
        (active && active.to !== zone && area === zone)
      ) {
        if (active) clear();
        return false;
      }
      const now = performance.now();
      if (active?.to !== zone) {
        clear();
        cancelAim();
        active = crossing(area, zone, reduced);
        start = now;
        title.hidden = true;
        overlay.hidden = false;
        beep(active.title ? 392 : 294);
        // Composited opacity remains smooth even when the world is expensive to draw.
        if (active.out)
          veil.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: active.out,
            fill: "forwards",
          });
      }
      let frame = travelFrame(active, now - start);
      if (area !== zone && !frame.hold) {
        // Start the reveal at full black on the actual scene swap. A slow
        // destination render should never consume the reveal or title time.
        start = now - active.out;
        frame = travelFrame(active, active.out);
        for (const motion of veil.getAnimations()) motion.cancel();
        if (active.enter)
          veil.animate([{ opacity: 1 }, { opacity: 0 }], active.enter);
        if (active.title) {
          const { day, phase } = timeAt(tick);
          destination.textContent = place(zone);
          clock.textContent = "Day " + day + " · " + phase;
          title.hidden = false;
          if (active.enter)
            title.animate(
              [
                { opacity: 0 },
                { opacity: 1, offset: 0.1 },
                { opacity: 1, offset: 0.77 },
                { opacity: 0 },
              ],
              { duration: active.title, fill: "forwards" },
            );
        }
      }
      if (frame.done) clear();
      blocked = frame.blocked;
      overlay.style.pointerEvents = blocked ? "auto" : "none";
      return frame.hold;
    },
  };
}
