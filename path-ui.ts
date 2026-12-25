import { terrainAt } from "./terrain";
import { Eraser, Undo2, Check, MoveHorizontal } from "lucide";
import { art, icon } from "./icons";
import { pathsFor, pathCenter, pathId, pathBonus, type Surface } from "./paths";
import { previewPath, cobbleUnlocked, type Brush } from "./path-build";
import { strokeSegment } from "./path-stroke";
import { keyHint } from "./controls";
import type { Action } from "./control-map";
import type { World, Player, Point } from "./world";
import "./path-ui.css";

export const pathLink = () =>
  `<button class="lighting-link path-link" data-op="paths" aria-label="Paths">${art("trail-sign-town")}Paths</button>`;

type Session = {
  world: () => World;
  player: () => Player;
  send: (brush: Brush | "undo", cells: number[]) => void;
  close: () => void;
};
const names: Record<Surface, string> = {
  dirt: "Dirt",
  cobble: "Cobblestone",
  boardwalk: "Boardwalk",
};
const brushes: Brush[] = ["dirt", "cobble", "erase"];
let session: Session | undefined;
let screenPoint: (p: Pick<PointerEvent, "clientX" | "clientY">) => Point;
let stroke:
  { source: number | "use"; start: number; ids: Set<number> } | undefined;
let cursor = -1,
  brush: Brush = "dirt",
  line = false;
let position: Point = { x: 0, y: 0 };
let message = "",
  until = 0;
const menu = document.createElement("div");
menu.id = "path-tools";
menu.setAttribute("role", "group");
menu.setAttribute("aria-label", "Build paths");
menu.innerHTML = `
 <div class="surface-info"></div>
 <div class="path-actions">
 <button data-path="dirt">${art("kit-hoe")}Dirt<small>Free</small></button>
 <button data-path="cobble">${art("small-rock")}Cobble<small>2 stone</small></button>
 <button data-path="erase">${icon(Eraser)}Erase</button>
 <button data-path="line">${icon(MoveHorizontal)}Line</button>
 <button data-path="undo">${icon(Undo2)}Undo</button>
 <button data-path="done">${icon(Check)}Done</button>
 </div>
 <div class="path-cost" role="status"></div>`;
const button = (key: string) =>
  menu.querySelector<HTMLButtonElement>('[data-path="' + key + '"]')!;
const cost = menu.querySelector<HTMLElement>(".path-cost")!;
const stats = menu.querySelector<HTMLElement>(".surface-info")!;
function tell(text: string) {
  message = text;
  until = performance.now() + 1800;
}
function abort() {
  stroke = undefined;
}
function close() {
  abort();
  session = undefined;
  menu.remove();
  document.body.classList.remove("path-mode");
}
function open(next: Session) {
  close();
  session = next;
  const p = next.player();
  menu.classList.remove("pad");
  brush = "dirt";
  line = false;
  until = 0;
  position = { x: p.x, y: p.y };
  cursor = pathId(p.x, p.y);
  document.body.classList.add("path-mode");
  document.body.append(menu);
  preview(next.world(), p);
}
function select(choice: string) {
  if (!session) return;
  abort();
  until = 0;
  if (choice === "done") {
    session.close();
    return;
  }
  if (
    session.player().zone !== session.player().name &&
    (choice === "undo" || choice === "erase")
  )
    return;
  if (choice === "undo") {
    const { pathUndo: undo } = session.player();
    if (!undo) return;
    const p = session.player();
    const needed = undo.cells.reduce(
      (sum, id, i) =>
        sum +
        2 *
          (Number(undo.before[i] === "cobble") -
            Number(p.paths[id] === "cobble")),
      0,
    );
    if (needed > p.stone + p.storage.stone) {
      tell("Need " + needed + " stone to restore that paving.");
      return;
    }
    session.send("undo", []);
    return;
  }
  if (choice === "line") {
    line = !line;
    return;
  }
  if (choice === "cobble" && !cobbleUnlocked(session.player())) {
    tell("Build a Carpenter’s Bench to unlock cobblestone.");
    return;
  }
  if (choice === "dirt" || choice === "cobble" || choice === "erase")
    brush = choice;
}
menu.addEventListener("click", (e) => {
  const choice = (e.target as HTMLElement).closest<HTMLElement>("[data-path]")
    ?.dataset.path;
  if (choice) {
    e.stopPropagation();
    select(choice);
  }
});

function preview(w: World, p: Player) {
  if (!session) return;
  const ids = stroke ? [...stroke.ids] : cursor < 0 ? [] : [cursor];
  const result = previewPath(w, p, brush, ids);
  const { cost: stone, refund, blocked, changes } = result;
  const reason =
    ids.length > 128
      ? "Maximum 128 tiles. Try a shorter stroke."
      : result.reason;
  for (const b of brushes)
    button(b).setAttribute("aria-pressed", String(brush === b));
  button("line").setAttribute("aria-pressed", String(line));
  const regional = p.zone !== p.name;
  button("undo").disabled = regional || !p.pathUndo;
  button("erase").disabled = regional;
  const unlocked = cobbleUnlocked(p);
  button("cobble").setAttribute("aria-disabled", String(!unlocked));
  const map = pathsFor(w, p.zone);
  const surface = map[cursor];
  const speed = (wheels: boolean) =>
    Math.round(100 * (pathBonus(map, pathCenter(cursor), wheels) - 1));
  const tile = pathCenter(cursor);
  const ground = terrainAt(p.zone, tile.x, tile.y, w.terrain);
  const label = surface
    ? `${names[surface]} · Walk +${speed(false)}% · Wheels +${speed(true)}%`
    : cursor < 0
      ? "Choose a surface"
      : !ground.walkable
        ? "Outside walkable land"
        : ground.surface[0].toUpperCase() +
          ground.surface.slice(1) +
          ` · Walk ${Math.round(100 * ground.walk)}% · Wheels ${Math.round(100 * ground.wheels)}%`;
  const padKey = (action: Action) => keyHint(action, "gamepad") || "–";
  const hint = menu.classList.contains("pad")
    ? `${padKey("use")} paint · ${padKey("previous")}/${padKey("next")} brush · ${padKey("pickup")} line · ${padKey("inventory")} undo · B done`
    : line
      ? "Drag from the start to the end of a straight path."
      : brush === "erase"
        ? "Drag to remove paths and recover stone."
        : !unlocked
          ? "Drag to lay dirt. A Carpenter’s Bench unlocks cobble."
          : brush === "cobble"
            ? "Cobblestone · Walk +15% · Wheels +60%"
            : "Drag to lay dirt. Paint beside a path to widen it.";
  const detail = stroke ? (line ? "Straight line" : "Freehand") : label;
  const header =
    detail +
    " · " +
    (p.stone + (regional ? 0 : p.storage.stone)) +
    (regional ? " carried stone · Shared roads" : " stone");
  if (stats.textContent !== header) stats.textContent = header;
  const count = changes.length + " tile" + (changes.length === 1 ? "" : "s");
  const quote =
    count +
    " · " +
    (stone ? stone + " stone" : refund ? "+" + refund + " stone" : "Free");
  const text =
    performance.now() < until
      ? message
      : cursor < 0
        ? "Point at dry ground."
        : reason ||
          (blocked.length
            ? quote + " · " + blocked.length + " blocked"
            : stroke
              ? quote
              : refund
                ? quote
                : hint);
  if (cost.textContent !== text) cost.textContent = text;
  cost.classList.toggle("warning", !!reason || !!blocked.length);
  return { ...result, reason, ids, cursor, brush };
}
function target(at: Point) {
  position = { x: at.x, y: at.y };
  const id = pathId(at.x, at.y);
  if (id === cursor) return;
  const from = cursor;
  cursor = id;
  if (!stroke || id < 0) return;
  const start = line ? stroke.start : from;
  if (line) stroke.ids.clear();
  for (const cell of strokeSegment(start < 0 ? id : start, id)) {
    stroke.ids.add(cell);
    if (stroke.ids.size > 128) break;
  }
}
function begin(source: number | "use") {
  if (!session || stroke || cursor < 0) return;
  until = 0;
  stroke = { source, start: cursor, ids: new Set([cursor]) };
}
function finish(source: number | "use") {
  if (!session || stroke?.source !== source) return;
  const result = preview(session.world(), session.player());
  abort();
  if (!result) return;
  if (result.reason) {
    tell(result.reason);
    return;
  }
  if (!result.changes.length) {
    tell(result.blocked.length ? "Blocked ground" : "No change");
    return;
  }
  session.send(brush, result.ids);
  const { cost, refund, blocked, changes } = result;
  tell(
    `${changes.length} tile${changes.length === 1 ? "" : "s"} · ${cost ? cost + " stone" : refund ? "+" + refund + " stone" : "Free"}${blocked.length ? " · " + blocked.length + " skipped" : ""}`,
  );
}

function attach(canvas: HTMLCanvasElement, point: typeof screenPoint) {
  screenPoint = point;
  const pointer = (e: PointerEvent) => {
    if (!session) return;
    e.stopImmediatePropagation();
    if (
      !e.isPrimary ||
      e.button > 0 ||
      (stroke && stroke.source !== e.pointerId)
    )
      return;
    e.preventDefault();
    menu.classList.remove("pad");
    if (e.type === "pointercancel" || e.type === "lostpointercapture") {
      abort();
      return;
    }
    target(point(e));
    if (e.type === "pointerdown") {
      canvas.setPointerCapture(e.pointerId);
      begin(e.pointerId);
    }
    if (e.type === "pointerup") finish(e.pointerId);
  };
  for (const name of [
    "pointerdown",
    "pointermove",
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    canvas.addEventListener(name, pointer, true);
  window.addEventListener("blur", abort);
  window.addEventListener("keydown", (e) => {
    if (!session || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z")
      return;
    e.preventDefault();
    if (!e.repeat && !button("undo").disabled) select("undo");
  });
}

function press(action: Action, controller: boolean) {
  if (!session) return false;
  menu.classList.toggle("pad", controller);
  if (action === "use") begin("use");
  else if (action === "pickup") select("line");
  else if (action === "inventory") select("undo");
  else if (action === "previous" || action === "next") {
    const list = brushes.filter(
      (b) =>
        !button(b).disabled &&
        (b !== "cobble" || cobbleUnlocked(session!.player())),
    );
    select(
      list[
        (list.indexOf(brush) + (action === "previous" ? -1 : 1) + list.length) %
          list.length
      ],
    );
  } else if (action === "build") select("done");
  else return false;
  return true;
}
function steer(dx: number, dy: number) {
  if (!session || (!dx && !dy) || (stroke && stroke.source !== "use")) return;
  menu.classList.add("pad");
  // Keep the pad cursor on the visible playfield, clear of the toolbar.
  const min = screenPoint({ clientX: 20, clientY: 35 });
  const max = screenPoint({
    clientX: innerWidth - 20,
    clientY: menu.getBoundingClientRect().top - 20,
  });
  target({
    x: Math.max(min.x, Math.min(max.x, position.x + dx * 12)),
    y: Math.max(min.y, Math.min(max.y, position.y + dy * 9)),
  });
}
export const pathTool = {
  open,
  close,
  attach,
  preview,
  abort,
  steer,
  press,
  release: () => finish("use"),
};
