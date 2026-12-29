import { roomFor, type Stack } from "./inventory";
import type { Player } from "./world";

type Choice = { label: string; target?: HTMLElement; run?: () => void };

// Drive the same validated transfers as drag, Shift-click and the rack buttons.
// No guessed recipe, automatic crafting, or spending on upgrades.
export function stationNext(
  modal: HTMLDialogElement,
  player: () => Player,
  collect: (el: HTMLElement) => void,
  stage: (el: HTMLElement) => void,
  load: (el: HTMLElement, rack: HTMLElement) => void,
) {
  const find = (selector: string) => modal.querySelector<HTMLElement>(selector);
  const button = () => find("[data-station-next]");
  const label = (el: HTMLElement) =>
    el.getAttribute("aria-label")?.split(" · ")[0] || el.dataset.item!;
  function choice(): Choice {
    const full = "Make room in your pack";
    const output = find(".station-output [data-stack-key]");
    if (output) {
      const fits = roomFor(player(), output.dataset.item as Stack["id"]);
      return {
        label: fits ? "Collect " + label(output) : full,
        target: output,
        run: fits ? () => collect(output) : undefined,
      };
    }
    const ready = find('[data-op^="takeRack"]');
    if (ready)
      return {
        label: ready.matches(":disabled") ? full : label(ready),
        target: ready,
        run: ready.matches(":disabled") ? undefined : () => ready.click(),
      };
    const rack = find("[data-rack]");
    const input =
      find(
        ".pack-pane [data-fit=true]:focus, [data-service-worn][data-fit=true]:focus",
      ) ??
      find(".pack-pane [data-fit=true]") ??
      find("[data-service-worn][data-fit=true]");
    if (rack && input)
      return {
        label: "Load " + input.dataset.item!.replace("rawSinew", "raw sinew"),
        target: input,
        run: () => load(input, rack),
      };
    const resume = find('[data-op="industryWork"]:enabled');
    const queue = find(".work-queue");
    if (queue) {
      const status = decodeURIComponent(
        queue.dataset.status || "Work in progress",
      );
      if (status === "Resume work" && resume)
        return { label: status, target: resume, run: () => resume.click() };
      if (status === "Ready to refuel") {
        const fuel = find('[data-op^="industryFuel:"]:enabled');
        if (fuel)
          return {
            label: fuel.getAttribute("aria-label")!,
            target: fuel,
            run: () => fuel.click(),
          };
      }
      return { label: status, target: queue };
    }
    const meter = find(".work-meter");
    if (meter) return { label: "Work in progress", target: meter };
    if (rack) return { label: "Bring hide or raw sinew", target: rack };
    const back =
      find('[data-op="equipWork"]:enabled') ?? find('[data-op="takeWork"]');
    if (back)
      return {
        label: back.matches(":disabled")
          ? back.dataset.tip || full
          : back.innerText,
        target: back,
        run: back.matches(":disabled") ? undefined : () => back.click(),
      };
    if (input && find("[data-service-drop]")) {
      const name = input.dataset.item!.replace(/([A-Z])/g, " $1").toLowerCase();
      return { label: "Load " + name, target: input, run: () => stage(input) };
    }
    return {
      label: find("[data-service-drop]")
        ? "Bring gear or choose a recipe"
        : "Choose a recipe",
      target: find(".station-recipe, .work-tray") ?? undefined,
    };
  }
  function refresh() {
    const btn = button();
    if (!btn) return;
    const action = choice();
    const text = "Y / N · " + action.label;
    if (btn.textContent === text) return;
    btn.textContent = text;
    btn.dataset.blocked = String(!action.run);
    btn.title = "Next action · Xbox Y or keyboard N · " + action.label;
  }
  modal.addEventListener("focusin", refresh);
  modal.addEventListener("click", (event) => {
    if (!(event.target as Element).closest("[data-station-next]")) return;
    const action = choice();
    if (action.run) action.run();
    else {
      action.target?.scrollIntoView({ block: "nearest" });
      for (const el of [button(), action.target])
        el?.animate(
          [
            { outline: "3px solid #ffb144" },
            { outline: "3px solid transparent" },
          ],
          { duration: 650 },
        );
    }
  });
  return refresh;
}
