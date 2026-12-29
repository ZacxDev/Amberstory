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
