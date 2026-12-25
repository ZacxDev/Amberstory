// Track the input outside the button. The inventory replaces its DOM as each
// part finishes, so a handler on the original button would miss the release.
export function componentHold(
  start: (op: string, key: string, count: number) => void,
  stop: (key: string, op: string, id: number) => void,
) {
  // A touch release can dispatch a compatibility click on a different control
  // after the completed recipe redraws. Only consume this pointer sequence.
  let suppressClick = false;
  let held: { input: string; key: string; op: string; id: number } | undefined;
  function release(input?: string) {
    if (!held || (input && input !== held.input)) return;
    const { key, op, id } = held;
    held = undefined;
    stop(key, op, id);
  }
  function begin(e: Event, input: string) {
    const button = (e.target as Element)?.closest?.<HTMLButtonElement>(
      "button:enabled",
    );
    const [op, key, count] = button?.dataset.op?.split(":") ?? [];
    const assembly = op === "craftTool" && button?.closest(".axe-plan");
    if (
      !assembly &&
      op !== "holdService" &&
      op !== "craftBasket" &&
      op !== "makeComponent" &&
      op !== "holdComponent" &&
      op !== "campCraft" &&
      op !== "gatherResin" &&
      op !== "processCarcass"
    )
      return;
    e.preventDefault();
    if (held) return;
    held = { input, key, op, id: Number(count ?? 1) };
    start(op, key, held.id);
  }
  window.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      const input = "pointer" + e.pointerId;
      begin(e, input);
      suppressClick = held?.input === input;
    },
    true,
  );
  window.addEventListener(
    "click",
    (e) => {
      if (!suppressClick || !e.detail) return;
      suppressClick = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  for (const event of ["pointerup", "pointercancel"] as const)
    window.addEventListener(
      event,
      (e) => release("pointer" + e.pointerId),
      true,
    );
  window.addEventListener(
    "keydown",
    (e) => {
      if (!e.repeat && (e.key === " " || e.key === "Enter")) begin(e, e.key);
    },
    true,
  );
  window.addEventListener("keyup", (e) => release(e.key), true);
  document.addEventListener("padconfirm", (e) => begin(e, "pad"));
  window.addEventListener("padrelease", () => release("pad"));
  window.addEventListener("blur", () => release());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) release();
  });
  document.addEventListener("close", () => release(), true);
  return release;
}
