// Navigation-relative timings for this tab only. The first input includes any
// time the player spent deciding what to do and is separate from launch time.
let ready = false;
let accepted = false;

export function firstInput() {
  if (!accepted && ready) {
    accepted = true;
    performance.mark("amberstory:first-input");
  }
}

export function playable() {
  if (ready) return;
  ready = true;
  performance.mark("amberstory:playable");
  window.dispatchEvent(new Event("amberstory:playable"));
  // Pixi's ticker submits the first painted world at the next animation frame.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => performance.mark("amberstory:world-visible")),
  );
}

export function launchStats() {
  const rows = [
    ["scene-start", "Game loaded"],
    ["scene-ready", "Art and renderer ready"],
    ["playable", "Controls ready"],
    ["world-visible", "First world frame (estimate)"],
    ["first-input", "First input, including player wait"],
  ].map(([name, label]) => {
    const mark = performance.getEntriesByName("amberstory:" + name, "mark")[0];
    return mark ? `<li>${label} · ${Math.round(mark.startTime)} ms</li>` : "";
  });
  return `<details><summary>Launch timings</summary><p>Time since this page opened, on this device.</p><ul>${rows.join("")}</ul></details>`;
}
