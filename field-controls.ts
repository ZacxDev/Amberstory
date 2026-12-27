export function vitalIcon(kind: "health" | "rest" | "hunger") {
  const drawing = {
    health:
      '<path fill="#f56755" d="M12 21C6 16 2 13 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 5-4 8-10 13Z"/><path stroke="#ffe0b2" fill="none" d="M5 9q0-3 3-3"/>',
    hunger:
      '<path fill="#ffcb75" d="m5 15 4 4-3 3q-4 1-4-3 0-2 3-4Z"/><path fill="#d98436" d="M5 15Q5 4 14 2q8-1 8 7 0 8-13 10Z"/><path stroke="#ffe5a1" fill="none" d="M9 11q1-4 5-5"/>',
    rest: '<path fill="#d9b9ff" d="M14 2a10 10 0 1 0 8 14A11 11 0 0 1 14 2Z"/><path fill="#ffdf80" d="m19 2 1 4 3 1-3 1-1 4-1-4-3-1 3-1Z"/>',
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="#3a1a0e" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${drawing[kind]}</svg>`;
}

export function bindWorldZoom(change: (delta: number) => void) {
  window.addEventListener(
    "wheel",
    (e) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        !e.deltaY ||
        !(e.target instanceof Element) ||
        !e.target.closest("#game, #places")
      )
        return;
      e.preventDefault();
      const pixels =
        e.deltaY *
        (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1);
      change(-Math.sign(pixels) * Math.min(0.14, Math.abs(pixels) * 0.0014));
    },
    { passive: false },
  );
}

// Only the outer summary moves the card. A tap still opens the journal or
// disclosure and the scrollable body keeps native touch scrolling.
export function bindTrackerDrag(panel: HTMLDetailsElement) {
  const handle = panel.querySelector("summary")!;
  const key = "maple.position." + panel.id;
  let drag:
    { id: number; x: number; y: number; left: number; top: number } | undefined;
  let moved = false;
  function place(x: number, y: number) {
    panel.classList.add("detached");
    panel.style.left =
      Math.max(6, Math.min(x, innerWidth - panel.offsetWidth - 6)) + "px";
    panel.style.top =
      Math.max(6, Math.min(y, innerHeight - panel.offsetHeight - 8)) + "px";
  }
  function clamp() {
    if (panel.offsetWidth && panel.classList.contains("detached") && !drag)
      place(panel.offsetLeft, panel.offsetTop);
  }
  const saved = localStorage.getItem(key)?.split(",").map(Number);
  if (saved?.length === 2 && saved.every(Number.isFinite))
    place(saved[0], saved[1]);
  new ResizeObserver(clamp).observe(panel);
  window.addEventListener("resize", clamp);
  handle.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button || (e.target as Element).closest("button"))
      return;
    const rect = panel.getBoundingClientRect();
    moved = false;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: rect.left,
      top: rect.top,
    };
    (e.target as Element).setPointerCapture(e.pointerId);
  });
  handle.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    panel.classList.add("dragging");
    place(drag.left + dx, drag.top + dy);
  });
  handle.addEventListener("lostpointercapture", () => {
    drag = undefined;
    panel.classList.remove("dragging");
    if (moved)
      localStorage.setItem(key, [panel.offsetLeft, panel.offsetTop].join(","));
  });
  handle.addEventListener(
    "click",
    (e) => {
      if (moved && e.detail) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      moved = false;
    },
    true,
  );
  handle.addEventListener("keydown", (e) => {
    if (e.key !== "Home" || !e.shiftKey) return;
    e.preventDefault();
    panel.classList.remove("detached");
    panel.style.removeProperty("left");
    panel.style.removeProperty("top");
    localStorage.removeItem(key);
  });
  handle.title = "Drag to move · Shift + Home to reset";
}
