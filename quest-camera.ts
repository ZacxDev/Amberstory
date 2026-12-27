// All coordinates refer to the unscaled map. Keep the point underneath
// the cursor still during wheel zoom and underneath the fingers on pinch.
export type Camera = { x: number; y: number; zoom: number };
export function cameraControls(
  view: HTMLElement,
  world: HTMLElement,
  readout: HTMLElement,
  camera: Camera,
  dimensions: () => { width: number; height: number },
  choose: (target: HTMLElement) => void,
) {
  const fingers = new Map<number, { x: number; y: number }>();
  let origin: { x: number; y: number } | undefined,
    dragged = false;
  const clamp = (x: number, min: number, max: number) =>
    Math.max(min, Math.min(max, x));
  const fitScale = () => {
    const size = dimensions();
    return Math.min(
      1.05,
      view.clientWidth / size.width,
      view.clientHeight / size.height,
    );
  };
  function apply() {
    if (!view.clientWidth || !view.clientHeight) return;
    const size = dimensions();
    // Allow an end node to sit slightly inside the viewport, but never
    // pan the entire map out of reach.
    function bound(t: number, windowSize: number, mapSize: number) {
      const full = mapSize * camera.zoom;
      const margin = Math.min(55, windowSize * 0.15);
      return full <= windowSize
        ? (windowSize - full) / 2
        : clamp(t, windowSize - full - margin, margin);
    }
    camera.x = bound(camera.x, view.clientWidth, size.width);
    camera.y = bound(camera.y, view.clientHeight, size.height);
    world.style.transform = `translate(${camera.x}px,${camera.y}px) scale(${camera.zoom})`;
    readout.textContent = Math.round(camera.zoom * 100) + "%";
  }
  function zoom(
    scale: number,
    x = view.clientWidth / 2,
    y = view.clientHeight / 2,
  ) {
    const next = clamp(scale, Math.min(0.35, fitScale()) || 0.05, 1.8);
    camera.x = x - ((x - camera.x) * next) / camera.zoom;
    camera.y = y - ((y - camera.y) * next) / camera.zoom;
    camera.zoom = next;
    apply();
  }
  function fit() {
    camera.zoom = fitScale() || 1;
    camera.x = camera.y = 0;
    apply();
  }
  function center(x: number, y: number, reset = false) {
    if (reset || camera.zoom < 0.55)
      camera.zoom = view.clientWidth < 470 ? 0.82 : 0.92;
    camera.x = view.clientWidth / 2 - camera.zoom * x;
    camera.y = view.clientHeight / 2 - camera.zoom * y;
    apply();
  }
  view.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || event.metaKey) return;
      event.stopPropagation();
      event.preventDefault();
      const box = view.getBoundingClientRect();
      const delta =
        event.deltaY *
        (event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? view.clientHeight
            : 1);
      zoom(
        camera.zoom * Math.exp(-clamp(delta, -180, 180) * 0.002),
        event.clientX - box.left,
        event.clientY - box.top,
      );
    },
    { passive: false },
  );
  view.onpointerdown = (e) => {
    if (e.button !== 0) return;
    if (!fingers.size) {
      dragged = false;
      origin = { x: e.clientX, y: e.clientY };
    } else dragged = true;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Capture on the leaf so taps still generate native button clicks.
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  view.onpointermove = (e) => {
    const finger = fingers.get(e.pointerId);
    if (!finger || !origin) return;
    if (!dragged && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 5)
      return;
    dragged = true;
    view.classList.add("is-panning");
    const other = [...fingers.values()].find((p) => p !== finger);
    const dx = e.clientX - finger.x,
      dy = e.clientY - finger.y;
    if (other) {
      const box = view.getBoundingClientRect();
      const before = Math.hypot(finger.x - other.x, finger.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      camera.x += dx / 2;
      camera.y += dy / 2;
      zoom(
        (camera.zoom * after) / Math.max(1, before),
        (e.clientX + other.x) / 2 - box.left,
        (e.clientY + other.y) / 2 - box.top,
      );
    } else {
      camera.x += dx;
      camera.y += dy;
      apply();
    }
    finger.x = e.clientX;
    finger.y = e.clientY;
  };
  function release(e: PointerEvent) {
    fingers.delete(e.pointerId);
    if (!fingers.size) view.classList.remove("is-panning");
  }
  view.onpointerup = view.onpointercancel = view.onlostpointercapture = release;
  view.onclick = (event) => {
    if (dragged && event.detail !== 0) return;
    const target = (event.target as Element).closest<HTMLElement>(
      "[data-quest-node]",
    );
    if (target) choose(target);
  };
  view.onkeydown = (e) => {
    if (e.key === "+" || e.key === "=") zoom(camera.zoom * 1.22);
    else if (e.key === "-") zoom(camera.zoom / 1.22);
    else if (e.key === "0") fit();
    else if (e.key.startsWith("Arrow")) {
      camera.x +=
        e.key === "ArrowLeft" ? 100 : e.key === "ArrowRight" ? -100 : 0;
      camera.y += e.key === "ArrowUp" ? 100 : e.key === "ArrowDown" ? -100 : 0;
      apply();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  view.addEventListener("focusin", (e) => {
    const target = (e.target as Element).closest<HTMLElement>(
      "[data-quest-node]",
    );
    if (!target || fingers.size) return;
    const a = target.getBoundingClientRect(),
      b = view.getBoundingClientRect();
    if (
      a.left < b.left ||
      a.right > b.right ||
      a.top < b.top ||
      a.bottom > b.bottom
    )
      center(
        target.offsetLeft + target.offsetWidth / 2,
        target.offsetTop + target.offsetHeight / 2,
      );
  });

  return { apply, zoom, fit, center };
}
