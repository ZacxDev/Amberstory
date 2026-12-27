import {
  Check,
  Fence,
  Sprout,
  Package,
  Layers,
  X,
  Pencil,
  Trash2,
  MapPin,
} from "lucide";
import { art, icon } from "./icons";
import { pathId } from "./paths";
import { hourTicks } from "./clock";
import { fieldRectangle } from "./field-selection";
import { season } from "./seasons";
import {
  soilAt,
  fieldReason,
  workDue,
  growth,
  forecastYield,
  fieldCapacity,
} from "./fields";
import { fenceLine, nearestEdge, enclosed, fenceReason } from "./fences";
import type { Planting, Work } from "./field-types";
import type { Action } from "./control-map";
import type { World, Player, Point } from "./world";
import "./fields.css";

export const fieldsLink = () =>
  `<button class="lighting-link field-link" data-op="fields" aria-label="Fields and fences">${art("kit-hoe")}Fields</button>`;
type FenceAction = "place" | "gate" | "repair" | "toggle" | "remove";
type Tab = "fields" | "fence" | "supplies";
type Session = {
  player: () => Player;
  world: () => World;
  send: (
    op: string,
    key: string,
    i?: number,
    x?: number,
    y?: number,
    cells?: number[],
  ) => void;
  close: () => void;
};
export type FieldPreview = {
  ids: number[];
  cursor: number;
  fencing: boolean;
  heat: boolean;
  blocked: Set<number>;
};
const labels: Record<Planting, string> = {
  barley: "Barley",
  peas: "Peas",
  flax: "Flax",
  fallow: "Fallow",
};
const jobs: Record<Work, string> = {
  clear: "Clear debris",
  till: "Till",
  sow: "Sow",
  weed: "Weed",
  harvest: "Harvest",
  compost: "Compost",
};
const crops = ["barley", "peas", "flax"] as const;
const fenceTools: Record<FenceAction, string> = {
  place: "Build fence",
  gate: "Fit gate",
  toggle: "Open / close",
  repair: "Repair",
  remove: "Remove",
};
const pictures = ["straw-sheaves", "herb", "flax"];
const months = ["Spring", "Summer", "Autumn"];
const actions = (key: string, label: string, inner: string = label) =>
  `<button type="button" data-field="${key}" aria-label="${label}">${inner}</button>`;
const pane = document.createElement("div");
pane.id = "field-tools";
pane.setAttribute("role", "group");
pane.setAttribute("aria-label", "Fields and fences");
pane.innerHTML = `<div class="ft-head">
  ${actions("fields", "Fields", icon(Sprout) + "Fields")}
  ${actions("fence", "Fences", icon(Fence) + "Fences")}
  ${actions("supplies", "Supplies", icon(Package) + "Supplies")}
  ${actions("heat", "Show fertility", icon(Layers) + "<span>Soil</span>")}
  ${actions("done", "Done", icon(Check) + "<span>Done</span>")}
 </div>
 <div class="ft-info"><b></b><small></small></div>
 <div class="ft-scale" hidden><span>Poor · 0–39</span><span>Fair · 40–69</span><span>Rich · 70–100</span></div>
 <div data-field-tab="fields">
  <div class="ft-season-row">${months
    .map(
      (m, i) =>
        `<label>${m}<select aria-label="${m} planting" data-season="${i}">${Object.entries(
          labels,
        )
          .map(([key, v]) => `<option value="${key}">${v}</option>`)
          .join("")}</select></label>`,
    )
    .join("")}</div>
  <div class="ft-action-row">
    ${actions("plan", "Save plan")}
    ${actions("start", "Plan and work", "Plan + work")}
    ${actions("work", "Work selected field", "Work")}
    ${actions("compost", "Apply compost", "Compost")}
    ${actions("more", "Manage selection", icon(Pencil))}
  </div>
  <div class="ft-naming" hidden>
    <input type="text" autocomplete="off" maxlength="24" aria-label="Field name" placeholder="Field name">
    ${actions("name", "Name selection", "Name")}${actions("group", "Select all tiles with this name", icon(MapPin) + "Group")}${actions("remove", "Remove empty tiles", icon(Trash2))}
  </div>
 </div>
 <div data-field-tab="fence" hidden>
  <div class="ft-fence-tools">
   ${Object.entries(fenceTools)
     .map(([key, label]) => actions("fence-" + key, label))
     .join("")}
  </div>
  <div class="ft-action-row"><span class="ft-cost"></span>${actions("confirm", "Confirm fence order", "Confirm")}</div>
 </div>
 <div data-field-tab="supplies" hidden>
  <div class="ft-stock">${crops.map((crop, i) => actions("seed:" + crop, "Buy four " + labels[crop] + " seeds", art(pictures[i]) + `<span>${labels[crop]} <b></b><small>+4 · 2 gold</small></span>`)).join("")}</div>
  <div class="ft-stock">${actions("hoe", "Craft hand hoe", art("kit-hoe") + "<span>Craft hoe<small>2 wood · 2 flakes · 1 plant cord</small></span>")}${actions("mix", "Mix compost", art("fiber") + "<span>Mix compost<small>2 fiber</small></span>")}</div>
 </div>
 <div class="ft-footer"><small role="status"></small>${actions("cancel", "Cancel field work", icon(X) + "Stop work")}</div>`;
const find = <T extends HTMLElement = HTMLElement>(s: string) =>
  pane.querySelector<T>(s)!;
const button = (key: string) =>
  find<HTMLButtonElement>('[data-field="' + key + '"]');
const pickers = months.map((_, i) =>
  find<HTMLSelectElement>('[data-season="' + i + '"]'),
);
const nameInput = find<HTMLInputElement>("input");
const plan = () => pickers.map((picker) => picker.value as Planting);
const summary = find(".ft-info b"),
  subtitle = find(".ft-info small"),
  foot = find(".ft-footer small");
function text(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value;
}
function pressed(key: string, on: boolean) {
  const b = button(key);
  if (b.getAttribute("aria-pressed") !== String(on))
    b.setAttribute("aria-pressed", String(on));
}

let session: Session | undefined,
  tab: Tab = "fields",
  tool: FenceAction = "place",
  heat = false;
let cursor = -1,
  location: Point = { x: 0, y: 0 },
  selection: number[] = [],
  drag: { source: number | "use"; start: number } | undefined;
let screenPoint: (e: Pick<MouseEvent, "clientX" | "clientY">) => Point;
let flash = "",
  expires = 0,
  startTick = 0;
let saved: FieldPreview | undefined,
  cacheTick = -1;
function invalidate() {
  saved = undefined;
  expires = 0;
}
function inform(message: string) {
  flash = message;
  expires = performance.now() + 2000;
}
function abort() {
  drag = undefined;
  invalidate();
}
function close() {
  abort();
  session = undefined;
  selection = [];
  pane.remove();
  document.body.classList.remove("field-mode");
}
function chooseTab(next: Tab) {
  abort();
  if (tab === "fence" || next === "fence") {
    find(".ft-naming").hidden = true;
    selection = [];
    cursor = -1;
  }
  tab = next;
  for (const el of pane.querySelectorAll<HTMLElement>("[data-field-tab]"))
    el.hidden = el.dataset.fieldTab !== next;
  for (const k of ["fields", "fence", "supplies"]) pressed(k, k === tab);
}
function setPlan(values: Planting[]) {
  for (let i = 0; i < pickers.length; i++)
    pickers[i].value = values[i % values.length];
}
function open(next: Session) {
  close();
  session = next;
  const p = next.player();
  startTick = next.world().t;
  nameInput.value = "";
  find(".ft-naming").hidden = true;
  chooseTab("fields");
  tool = "place";
  heat = false;
  location = { x: p.x, y: p.y };
  cursor = pathId(p.x, p.y);
  setPlan(["barley", "peas", "fallow"]);
  document.body.classList.add("field-mode");
  document.body.append(pane);
  preview(next.world(), p);
}
function target(at: Point) {
  location = at;
  const id = tab === "fence" ? nearestEdge(at) : pathId(at.x, at.y);
  if (cursor !== id) {
    cursor = id;
    saved = undefined;
  }
}
function begin(source: number | "use") {
  if (!session || drag || cursor < 0 || tab === "supplies") return;
  drag = { source, start: cursor };
  invalidate();
}
function range() {
  if (!drag) return selection;
  if (cursor < 0) return [];
  if (tab === "fence")
    return tool === "gate" || tool === "toggle"
      ? [cursor]
      : fenceLine(drag.start, cursor);
  return fieldRectangle(drag.start, cursor);
}
function finish(source: number | "use") {
  if (!session || drag?.source !== source) return;
  const ids = range();
  abort();
  const max = tab === "fence" ? 64 : 100;
  if (!ids.length || ids.length > max) {
    selection = [];
    inform("Select up to " + max + (tab === "fence" ? " segments" : " tiles"));
    return;
  }
  selection = ids;
  const p = session.player();
  if (tab === "fields") {
    const t = p.fields.tiles[ids[0]];
    if (t && t.plan.length) setPlan(t.plan);
    nameInput.value = t?.name ?? "";
  }
}
function attach(canvas: HTMLCanvasElement, point: typeof screenPoint) {
  screenPoint = point;
  const handle = (e: PointerEvent) => {
    if (!session) return;
    e.stopImmediatePropagation();
    if (!e.isPrimary || e.button > 0 || (drag && e.pointerId !== drag.source))
      return;
    e.preventDefault();
    if (e.type === "pointercancel" || e.type === "lostpointercapture") {
      if (drag) abort();
      return;
    }
    target(point(e));
    if (e.type === "pointerdown") {
      canvas.setPointerCapture(e.pointerId);
      begin(e.pointerId);
    }
    if (e.type === "pointerup") finish(e.pointerId);
  };
  for (const event of [
    "pointerdown",
    "pointermove",
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    canvas.addEventListener(event, handle, true);
  window.addEventListener("blur", abort);
}
function press(action: Action) {
  if (!session) return false;
  if (action === "build") session.close();
  else if (action === "use") begin("use");
  else if (action === "pickup") select("heat");
  else if (action === "next" || action === "previous") {
    const pages: Tab[] = ["fields", "fence", "supplies"];
    chooseTab(pages[(pages.indexOf(tab) + (action === "next" ? 1 : 2)) % 3]);
  }
  return true;
}
function steer(dx: number, dy: number) {
  if (!session || (!dx && !dy) || (drag && drag.source !== "use")) return;
  const low = screenPoint({ clientX: 18, clientY: 25 });
  const high = screenPoint({
    clientX: innerWidth - 18,
    clientY: pane.getBoundingClientRect().top - 14,
  });
  target({
    x: Math.max(low.x, Math.min(high.x, location.x + dx * 10)),
    y: Math.max(low.y, Math.min(high.y, location.y + dy * 8)),
  });
}
function select(choice: string) {
  if (!session) return;
  if (choice === "done") {
    session.close();
    return;
  }
  const { send } = session,
    p = session.player(),
    w = session.world();
  const order = (key: string, ids?: number[]) =>
    send("field", key, -1, 0, 0, ids);
  if (choice === "fields" || choice === "fence" || choice === "supplies")
    chooseTab(choice);
  else if (choice === "heat") heat = !heat;
  else if (choice === "more")
    find(".ft-naming").hidden = !find(".ft-naming").hidden;
  else if (choice === "group") {
    const name = p.fields.tiles[selection[0]]?.name;
    if (!name) {
      inform("Select a named tile first");
      return;
    }
    const group = Object.values(p.fields.tiles).filter((t) => t.name === name);
    if (group.length > 100) {
      inform("Select up to 100 tiles at a time");
      return;
    }
    selection = group.map((t) => t.id);
  } else if (choice.startsWith("fence-")) {
    tool = choice.slice(6) as FenceAction;
    if (tool === "gate" || tool === "toggle") selection = selection.slice(0, 1);
  } else if (choice === "confirm") {
    if (selection.length) send("fence", tool, -1, 0, 0, selection);
  } else if (
    choice === "cancel" ||
    choice === "hoe" ||
    choice === "mix" ||
    choice.startsWith("seed:")
  )
    order(choice);
  else if (selection.length) {
    if (choice === "start" || choice === "plan") {
      order("plan:" + plan().join(","), selection);
      if (choice === "start") order("work", selection);
    } else if (choice === "name") {
      const name = nameInput.value.trim();
      if (!name) {
        inform("Choose a field name");
        return;
      }
      order("name:" + name, selection);
    } else order(choice, selection);
  }
  invalidate();
  preview(w, p);
}
pane.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("[data-field]");
  if (b) {
    e.stopPropagation();
    select(b.dataset.field!);
  }
});
pane.addEventListener("change", invalidate);

function preview(w: World, p: Player): FieldPreview | undefined {
  if (!session) return;
  if (saved && cacheTick === w.t && (!expires || performance.now() < expires))
    return saved;
  cacheTick = w.t;
  if (expires <= performance.now()) expires = 0;
  const f = p.fields,
    fencing = tab === "fence",
    ids = range();
  const shown = ids.length ? ids : cursor >= 0 ? [cursor] : [];
  const blocked = new Set<number>();
  const seasonName = season(w);
  const first = shown[0];
  let tip = "";
  pressed("heat", heat);
  pressed("more", !find(".ft-naming").hidden);
  find(".ft-scale").hidden = !heat;
  button("cancel").hidden = !f.queue.length;
  if (tab === "supplies") {
    text(
      summary,
      "Hand hoe · " +
        (f.hoe ? f.hoe + " uses left" : "craft at a Trestle Bench") +
        " · " +
        f.compost +
        " compost",
    );
    text(
      subtitle,
      p.gold +
        " gold · Seeds per crop " +
        fieldCapacity(p) +
        " · A shed adds storage",
    );
    for (const crop of crops)
      text(button("seed:" + crop).querySelector("b")!, String(f.seeds[crop]));
    button("hoe").disabled = !!f.hoe;
    tip =
      "Hand hoe equips automatically · Two spoiled portions make one compost";
  } else if (fencing) {
    for (const k of Object.keys(fenceTools)) pressed("fence-" + k, tool === k);
    const item = p.fences[first];
    const cost =
      shown.length *
      (tool === "place" || tool === "repair" ? 1 : tool === "gate" ? 2 : 0);
    const damages = Object.values(p.fences).filter((b) => b.hp < 20).length;
    let problem = "";
    for (const id of shown) {
      const reason = fenceReason(w, p, tool, id);
      if (reason) {
        blocked.add(id);
        problem ||= reason;
      }
    }
    if (ids.length > 64) problem = "Choose up to 64 segments";
    if (cost > p.wood + p.storage.wood) problem = "Need " + cost + " wood";
    text(
      summary,
      (item
        ? (item.gate ? "Gate · " + (item.open ? "Open" : "Closed") : "Fence") +
          " · " +
          item.hp +
          "/20 HP"
        : "Fence line") +
        " · " +
        damages +
        " damaged",
    );
    text(
      subtitle,
      problem ||
        (tool === "place"
          ? "Drag along a tile edge, then confirm"
          : "Choose a segment · Residents use gates automatically"),
    );
    text(
      find(".ft-cost"),
      ids.length +
        " selected" +
        (cost && ids.length ? " · " + cost + " wood" : ""),
    );
    button("confirm").disabled = !ids.length || !!problem || !!drag;
    text(
      button("confirm"),
      tool === "toggle"
        ? item?.open
          ? "Close gate"
          : "Open gate"
        : tool === "remove"
          ? "Remove selected"
          : "Confirm",
    );
    tip = "Keep a gate for access · Open gates let wildlife through";
  } else {
    let poor = 100,
      rich = 0,
      existing = 0,
      due = 0,
      harvest = 0,
      ripe = 0,
      covered = 0,
      empty = 0,
      problem = "";
    for (const id of shown) {
      const why = fieldReason(w, p, id);
      if (why) {
        blocked.add(id);
        problem ||= why;
        continue;
      }
      const tile = f.tiles[id] ?? soilAt(w, p, id);
      poor = Math.min(poor, tile.fertility);
      rich = Math.max(rich, tile.fertility);
      if (enclosed(p, id)) covered++;
      if (!f.tiles[id]) continue;
      existing++;
      if (workDue(w, p, tile)) due++;
      if (tile.crop) {
        harvest += forecastYield(tile);
        if (growth(w, tile) >= 1) ripe++;
      } else empty++;
    }
    if (ids.length > 100) problem = "Select up to 100 tiles";
    const single = shown.length === 1 ? f.tiles[first] : undefined;
    const fertility = rich === poor ? poor : poor + "–" + rich;
    const present = shown.length - blocked.size;
    const soil = present
      ? " · Soil " +
        fertility +
        "/100 · " +
        (covered === present
          ? "Enclosed"
          : covered
            ? covered + " enclosed"
            : "Exposed")
      : "";
    const picked =
      single?.name ||
      (ids.length
        ? ids.length + " tile" + (ids.length === 1 ? "" : "s") + " selected"
        : "Fields");
    text(summary, picked + soil);
    const nowWork = single && workDue(w, p, single);
    const growing = single?.crop
      ? labels[single.crop] +
        " " +
        Math.floor(growth(w, single) * 100) +
        "% · Yield " +
        harvest +
        (single.ripe && single.ripe > w.t
          ? " · " + Math.ceil((single.ripe - w.t) / hourTicks) + "h left"
          : "")
      : single
        ? single.tilled
          ? "Tilled"
          : "Untilled"
        : "";
    const history = single?.history
      .slice(-3)
      .map((k) => labels[k])
      .join(" → ");
    const info = single
      ? [
          growing,
          nowWork && jobs[nowWork],
          history && "Past " + history,
          single.treated && "Treated",
        ]
          .filter(Boolean)
          .join(" · ")
      : existing
        ? due + " jobs due · " + ripe + " ripe · Yield " + harvest
        : !f.established
          ? f.hoe
            ? "Plant four tiles to invite Pip · Choose Plan + work"
            : "Plant four tiles to invite Pip · Get a hoe in Supplies"
          : "Select one tile or drag a rectangle to expand";
    const withPip =
      p.recruits.includes("farm") || p.specialists.includes("farm");
    const briefing =
      withPip && f.established && !Object.hasOwn(p.questHistory, "produce")
        ? "Select a plot and save a planting plan with Pip"
        : "";
    text(subtitle, problem || (briefing && !single ? briefing : info));
    const choose = plan();
    const active = months.indexOf(seasonName);
    for (let i = 0; i < pickers.length; i++)
      pickers[i].parentElement!.classList.toggle("current", active === i);
    const crop = choose[active];
    const stock =
      crop && crop !== "fallow"
        ? labels[crop] + " · " + f.seeds[crop] + " seeds"
        : crop === "fallow"
          ? "Fallow"
          : "Rest";
    const workOnly = !ids.length || !!drag || !!problem;
    const expanding = Object.keys(f.tiles).length + present - existing > 400;
    if (expanding) text(subtitle, "At most 400 cultivated tiles");
    if (
      !problem &&
      !expanding &&
      crop &&
      crop !== "fallow" &&
      f.seeds[crop] < present - existing
    )
      text(
        subtitle,
        "Short on " +
          labels[crop].toLowerCase() +
          " seeds · Buy more in Supplies",
      );
    if (
      !problem &&
      crop &&
      single &&
      single.history.at(-1) === crop &&
      !single.crop
    )
      text(subtitle, info + " · Rotate to avoid a repeat penalty");
    for (const key of ["plan", "start"])
      button(key).disabled = workOnly || expanding;
    button("work").disabled = workOnly || !due;
    button("compost").disabled = workOnly || !existing || !f.compost;
    for (const key of ["name", "group"])
      button(key).disabled = workOnly || !existing;
    button("remove").disabled = workOnly || empty !== ids.length;
    tip =
      seasonName +
      " · " +
      stock +
      " · " +
      (f.hoe ? "Hoe " + f.hoe : "No hand hoe") +
      " · " +
      f.compost +
      " compost";
    if (!ids.length) tip = "Tap a tile or drag a plot · Plan repeats each year";
  }
  const labor = f.queue.length
    ? (f.work ? jobs[f.work] : "Walking") +
      " · " +
      f.queue.length +
      " tiles left"
    : "";
  const notice = p.until > w.t && p.until >= startTick + 65 ? p.notice : "";
  text(foot, expires ? flash : notice || labor || tip);
  return (saved = {
    ids: tab === "supplies" ? [] : ids,
    cursor: tab === "supplies" ? -1 : cursor,
    heat,
    blocked,
    fencing,
  });
}
export const fieldTool = {
  attach,
  preview,
  abort,
  open,
  close,
  press,
  steer,
  release: () => finish("use"),
};
