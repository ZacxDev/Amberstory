import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  ChevronRight,
  Circle,
  Crosshair,
  ExternalLink,
  Flag,
  FoldHorizontal,
  GitFork,
  LockKeyhole,
  Map as MapIcon,
  Maximize,
  Minus,
  Plus,
  Search,
} from "lucide";
import { chapters, chapterFor } from "./chapters";
import { art, icon } from "./icons";
import { questIds, prize, rewardText, type QuestId } from "./quest-rewards";
import {
  questEdges,
  questTrace,
  requirements,
  questSearchText,
  type Requirement,
} from "./quest-graph";
import { groupId, foldGraph, layout } from "./quest-layout";
import { cameraControls, type Camera } from "./quest-camera";
import { decorateAtlas } from "./atlas-links";
import type { Player } from "./world";
import "./quest-map.css";

type Options = {
  mode: "campaign" | "journal";
  player?: Player;
  tracked?: QuestId;
  focus?: QuestId;
  active?: QuestId[];
  visible?: QuestId[];
  coverage?: Partial<Record<QuestId, "both" | "before" | "after">>;
  nearest?: Partial<Record<QuestId, QuestId>>;
  actions: (id: QuestId) => HTMLElement;
};
type State = {
  selected: QuestId;
  camera: Camera;
  folded: Set<string>;
  filter: string;
  trace: "both" | "up" | "down";
  tracked?: QuestId;
};
const memory: Partial<Record<Options["mode"], State>> = {};
const edges = questEdges();
const sprite: Partial<Record<QuestId, string>> = {
  gather_axe: "flintStone",
  craft_axe: "axeHead",
  equip_axe: "axe-branch",
  tree: "tree",
  gather_pickaxe: "branch",
  craft_pickaxe: "pickHead",
  equip_pickaxe: "status-stone",
  rock: "rock",
  gather_hammer: "plantCord",
  craft_hammer: "hammerHead",
  equip_hammer: "status-build",
  clear: "stump",
  rack: "rack",
  gather_spear: "spearShaft",
  craft_spear: "spearPoint",
  equip_spear: "kit-woodenSpear",
  hunt: "boar",
  hides: "hide",
  leather: "leather",
  bedroll: "bedroll",
  fern: "basket",
  job: "status-forage",
  weaver: "weaver",
  basketCraft: "kit-basket",
  basketGift: "basket",
  forage: "mushroom",
  explore: "autumn-maple",
  secondHome: "tent",
  reed: "status-guard",
  patrol: "status-combat",
  bench: "bench",
  rescue: "kit-bow",
  equip_bow: "kit-reinforcedBow",
  volley: "kit-arrows",
  moss: "status-aim",
  arrowCraft: "status-fletch",
  arrowDelivery: "kit-arrows",
  fletcher: "kit-fletcherKnife",
  storehouse: "crate",
  produce: "straw-sheaves",
  farmer: "kit-hoe",
  harvest: "kit-sickle",
  house: "house",
  bed: "rest-bed",
  hearth: "campfire",
  ember: "furnace-hot",
  smith: "stone-anvil",
  ore: "ironstone",
  blade: "iron-bar",
  jeweler: "jeweler",
  inlay: "gold",
  firstPlanks: "plank",
  firstShop: "haft",
  firstGear: "stone-club",
  copperFind: "copperOre",
  firstCopper: "copper",
  copperGear: "copper-axe",
  firstTin: "tin",
  firstBronze: "bronze",
  bronzeGear: "bronze-axe",
  bronzeSaw: "craft-saw",
  practice: "kit-woodenSpear",
  repair: "status-build",
  salvage: "spearhead",
  flint: "kiln-hot",
  firstCoal: "charcoal",
  wheel: "wheel",
  haul: "status-haul",
};
const picture = (id: QuestId) => art(sprite[id] ?? chapterFor(id).art);
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const atlas = (key: string, label: string) =>
  `<a data-atlas="${escape(key)}" target="_blank" rel="noopener" href="/atlas#/map/${encodeURIComponent(key).replaceAll("%3A", ":")}">${escape(label)} ${icon(ExternalLink)}</a>`;
const tools = (
  attr: string,
  label: string,
  symbol: Parameters<typeof icon>[0],
  caption = "",
) =>
  `<button type="button" ${attr} aria-label="${label}" title="${label}">${icon(symbol)}${caption}</button>`;
const status = {
  done: [Check, "Completed"],
  past: [CheckCheck, "Historical"],
  tracked: [Flag, "Tracked"],
  open: [Circle, "Available"],
  locked: [LockKeyhole, "Locked"],
  unknown: [BookOpen, "Quest"],
} as const;

export function mountQuestMap(root: HTMLElement, options: Options) {
  const { mode, player, tracked, actions, coverage, nearest } = options,
    journal = mode === "journal";
  root.classList.add("quest-map");
  const ids = journal
    ? questIds.filter((id) => options.visible?.includes(id))
    : questIds;
  const seen = new Set(ids);
  const availableEdges = edges.filter(
    (edge) => seen.has(edge.from) && seen.has(edge.to),
  );
  const done = (id: QuestId) =>
    !!player && Object.hasOwn(player.questHistory, id);
  const conditions = new Map(ids.map((id) => [id, requirements(id, player)]));
  function stateOf(id: QuestId): keyof typeof status {
    if (done(id)) return player!.questHistory[id] === -1 ? "past" : "done";
    if (tracked === id) return "tracked";
    if (!player) return "unknown";
    return options.active?.includes(id) ||
      conditions.get(id)!.every((c) => c.met)
      ? "open"
      : "locked";
  }
  if (!ids.length) {
    root.innerHTML =
      '<p class="qm-empty">Your first quest will appear here once it is revealed.</p>';
    return;
  }
  const current =
    tracked && seen.has(tracked)
      ? tracked
      : (ids.find((id) => stateOf(id) === "open") ?? ids[0]);
  const prior = memory[mode];
  const s: State = (memory[mode] ??= {
    selected: current,
    camera: { zoom: 1, x: 0, y: 0 },
    folded: new Set(),
    trace: "both",
    filter: "all",
    tracked,
  });
  const jump =
    options.focus && seen.has(options.focus)
      ? options.focus
      : !prior || !seen.has(s.selected) || tracked !== s.tracked
        ? current
        : undefined;
  s.tracked = tracked;
  if (jump) {
    s.selected = jump;
    s.filter = "all";
    s.folded.delete(groupId(jump));
  }
  const marker = "qm-arrow-" + mode;
  root.innerHTML = `
 <div class="qm-tools">
 <div class="qm-find">${icon(Search)}<input type="search" aria-label="Find a quest" placeholder="Quest, item or person…" autocomplete="off"><div class="qm-results" hidden></div></div>
 <select class="qm-chapters" aria-label="Go to chapter"><option value="">Jump to chapter</option>
 ${chapters.map((c, i) => (c.ids.some((id) => seen.has(id)) ? `<option value="${i}">${c.title}</option>` : "")).join("")}</select>
 ${journal ? "" : `<select class="qm-filter" aria-label="Checkpoint coverage"><option value="all">All quests</option><option value="exact">Exact saves</option><option value="earlier">Earlier only</option><option value="missing">No exact save</option></select>`}
 ${tools("data-overview", "Toggle chapter overview", MapIcon, "<span>Chapters</span>")}
 ${tools("data-current", "Center on current quest", Crosshair, "<span>Current</span>")}
 </div>
 <div class="qm-body">
  <div class="qm-plot">
   <div class="qm-view" tabindex="0" role="group" aria-label="Quest map. Drag or use arrow keys to pan. Scroll or use plus and minus to zoom.">
    <div class="qm-world"></div>
   </div>
   <div class="qm-hint"></div>
   <div class="qm-zoom">
   ${tools("data-minus", "Zoom out", Minus)}<button type="button" data-reset title="Reset zoom" aria-label="Reset zoom"></button>${tools("data-plus", "Zoom in", Plus)}${tools("data-fit", "Fit all visible quests", Maximize)}
   </div>
  </div>
  <div class="qm-detail" aria-label="Selected quest"></div>
 </div>
 <div class="qm-key">
 <span class="qm-count"></span><span><i></i>Required</span><span><i class="qm-dashed"></i>Alternative</span>
 <span>${icon(Flag)} Tracked</span><span>${icon(Check)} Done</span>${journal ? "" : `<span>${icon(BookOpen)} Exact save</span><span>${icon(ArrowLeft)} Earlier save</span>`}
 </div>`;
  const get = <T extends HTMLElement = HTMLElement>(q: string) =>
    root.querySelector<T>(q)!;
  const world = get(".qm-world"),
    view = get(".qm-view"),
    detail = get(".qm-detail"),
    search = get<HTMLInputElement>("input"),
    results = get(".qm-results");
  const filter = get<HTMLSelectElement>(".qm-filter"),
    chapter = get<HTMLSelectElement>(".qm-chapters");
  const chapterKeys = [...new Set(ids.map(groupId))];
  const matches = (id: QuestId) =>
    s.filter === "all" ||
    (s.filter === "exact"
      ? !!coverage?.[id]
      : !coverage?.[id] && (s.filter !== "earlier" || !!nearest?.[id]));
  let graph = layout([], []),
    grouped = foldGraph([], [], s.folded);
  const isGroup = (k: string) => k.startsWith("chapter-");
  const selectedKey = () =>
    s.folded.has(groupId(s.selected)) ? groupId(s.selected) : s.selected;
  const cam = cameraControls(
    view,
    world,
    get("[data-reset]"),
    s.camera,
    () => graph,
    (node) => {
      const k = node.dataset.questNode!;
      const id = grouped.groups.get(k)?.[0];
      if (!id) return;
      if (isGroup(k)) {
        s.folded.delete(k);
        select(
          grouped.groups.get(k)!.includes(s.selected) ? s.selected : id,
          true,
        );
      } else select(id);
    },
  );
  function center(reset = false) {
    const node = graph.nodes.find((n) => n.id === selectedKey());
    if (node)
      cam.center(
        node.x + graph.cardWidth / 2,
        node.y + graph.cardHeight / 2,
        reset,
      );
  }
  function select(id: QuestId, reset = false) {
    if (!seen.has(id)) return;
    if (!matches(id)) s.filter = "all";
    s.selected = id;
    s.folded.delete(groupId(id));
    search.value = "";
    results.hidden = true;
    render();
    center(reset);
  }
  function chip(id: QuestId) {
    const [symbol, label] = status[stateOf(id)];
    return `<span class="qm-state">${icon(symbol)} ${label}</span>`;
  }
  function nodeContent(key: string, members: QuestId[]) {
    const id = members[0],
      c = chapterFor(id);
    if (isGroup(key))
      return `${art(c.art)}<span><strong>${c.title}</strong><small>${c.ids.filter(done).length} / ${c.ids.length} completed</small></span>${icon(Plus)}`;
    const save = coverage?.[id];
    const flag = save
      ? `<span title="${save === "both" ? "Before and after" : save} checkpoint" class="qm-save">${icon(BookOpen)}</span>`
      : nearest?.[id]
        ? `<span title="Earlier checkpoint" class="qm-save">${icon(ArrowLeft)}</span>`
        : "";
    return `${picture(id)}<span><strong>${escape(prize(id).title)}</strong>${chip(id)}</span>${flag}`;
  }
  function render() {
    if (filter) filter.value = s.filter;
    const shown = ids.filter(matches);
    const visibleLinks = availableEdges.filter(
      (e) => matches(e.from) && matches(e.to),
    );
    grouped = foldGraph(shown, visibleLinks, s.folded);
    const allFolded = chapterKeys.every((k) => s.folded.has(k));
    graph = layout([...grouped.groups.keys()], grouped.links, allFolded);
    world.classList.toggle("is-overview", allFolded);
    world.style.setProperty("--card-w", graph.cardWidth + "px");
    world.style.setProperty("--card-h", graph.cardHeight + "px");
    const selected = selectedKey();
    const near = new Set<string>([selected]);
    const directions =
      s.trace === "both" ? (["up", "down"] as const) : [s.trace];
    for (const dir of directions)
      for (const id of questTrace(s.selected, dir, visibleLinks))
        near.add(s.folded.has(groupId(id)) ? groupId(id) : id);
    const highlight = !allFolded && (near.size > 1 || s.trace !== "both");
    const dim = (k: string) => highlight && !near.has(k);
    get("[data-overview]").setAttribute("aria-pressed", String(allFolded));
    get(".qm-count").textContent =
      shown.length + " quests · " + shown.filter(done).length + " done";
    get(".qm-hint").textContent = allFolded
      ? "Select a chapter to expand"
      : journal
        ? "Revealed quests"
        : view.clientWidth < 480
          ? "Drag to pan · Pinch to zoom"
          : "Drag to pan · Scroll to zoom";
    world.style.width = graph.width + "px";
    world.style.height = graph.height + "px";
    const incoming = new Map<string, number>();
    const paths = graph.paths
      .map((p) => {
        incoming.set(p.to, (incoming.get(p.to) ?? 0) + 1);
        const lit = !dim(p.from) && !dim(p.to);
        return `<path d="${p.d}" class="${p.alternative ? "is-alt " : ""}${lit ? "" : "is-dim"}" marker-end="url(#${marker})"/>`;
      })
      .join("");
    const cards = graph.nodes
      .map((n) => {
        const key = n.id,
          members = grouped.groups.get(key)!,
          id = members[0];
        const focused = selected === key,
          group = isGroup(key);
        const count = incoming.get(key) ?? 0;
        const alternative = graph.paths.some(
          (e) => e.to === key && e.alternative,
        );
        const label = count > 1 ? "AND" : alternative ? "OR" : "";
        const join =
          !group && label ? `<small class="qm-join">${label}</small>` : "";
        return `<button type="button" class="qm-card ${dim(key) ? "is-dim" : ""}" data-quest-node="${key}" title="${escape(group ? chapterFor(id).title : prize(id).title)}" data-state="${group ? "chapter" : stateOf(id)}" aria-pressed="${focused}" style="left:${n.x}px;top:${n.y}px">${join}${nodeContent(key, members)}</button>`;
      })
      .join("");
    world.innerHTML = `<svg class="qm-links" width="${graph.width}" height="${graph.height}" aria-hidden="true"><defs><marker id="${marker}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path fill="currentColor" d="M0 0L10 5L0 10Z"/></marker></defs>${paths}</svg>${cards}`;
    if (!shown.length) {
      get(".qm-hint").textContent = "No quests match this filter";
      detail.innerHTML = "<p>Choose a different checkpoint filter.</p>";
      return;
    }
    renderDetail();
    cam.apply();
  }

  function questLink(id: QuestId, label = prize(id).title) {
    return `<button type="button" class="qm-related" data-related="${id}">${escape(label)} ${icon(ChevronRight)}</button>`;
  }
  function dependency(r: Requirement): string {
    if (r.all || r.any) {
      const children = r.any ?? r.all!;
      return `<div class="qm-group"><b>${r.any ? "OR · Any one" : "AND · All"}</b>${children.map(dependency).join("")}</div>`;
    }
    if (journal && r.quest && !seen.has(r.quest))
      return '<div class="qm-requirement">Undiscovered step</div>';
    const badge =
      r.met === undefined
        ? ""
        : r.met
          ? `<span class="qm-met" aria-label="Met">${icon(Check)}</span>`
          : `<span aria-label="Needed">${icon(Circle)}</span>`;
    const target = r.quest && seen.has(r.quest) && r.quest !== s.selected;
    const link =
      target && r.atlas?.startsWith("quest:")
        ? questLink(r.quest!, r.label)
        : r.atlas
          ? atlas(r.atlas, r.label)
          : escape(r.label);
    const step =
      target && !r.atlas?.startsWith("quest:")
        ? tools(`data-related="${r.quest}"`, "Show related quest", ArrowLeft)
        : "";
    return `<div class="qm-requirement">${badge}${link}${step}</div>`;
  }
  function renderDetail() {
    const id = s.selected,
      c = chapterFor(id),
      key = groupId(id),
      group = s.folded.has(key),
      members = c.ids.filter((q) => seen.has(q));
    const links = availableEdges.filter((e) => e.from === id);
    const needs = conditions.get(id)!;
    const count = members.filter(done).length;
    detail.innerHTML = `<div class="qm-line">
    ${tools("data-fold", group ? "Expand chapter" : "Collapse chapter", group ? Plus : FoldHorizontal)}
    <span>${c.title} · ${count}/${c.ids.length}</span>
   </div><progress value="${count}" max="${c.ids.length}" aria-label="Chapter progress"></progress>`;
    if (group) {
      detail.insertAdjacentHTML(
        "beforeend",
        `<h3>${c.title}</h3><p>${grouped.groups.get(key)!.length} visible quests</p>${grouped.groups
          .get(key)!
          .map((q) => questLink(q))
          .join("")}`,
      );
    } else {
      const title = prize(id).title;
      const up = availableEdges.some((e) => e.to === id);
      const trace = (
        [
          ["up", "Needs", ArrowLeft],
          ["both", "Both", GitFork],
          ["down", "Unlocks", ArrowRight],
        ] as const
      )
        .map(([dir, text, symbol]) =>
          tools(
            `data-trace="${dir}" aria-pressed="${s.trace === dir}"`,
            dir === "both"
              ? "Highlight both directions"
              : dir === "up"
                ? "Trace requirements"
                : "Trace unlocks",
            symbol,
            text,
          ),
        )
        .join("");
      detail.insertAdjacentHTML(
        "beforeend",
        `
     <div class="qm-title">${picture(id)}<div><h3>${escape(title)}</h3>${chip(id)}</div></div>
     <div class="qm-actions"></div>
     <p class="qm-story">${escape(c.steps[id] ?? "")}</p>
     ${up || links.length ? `<div class="qm-trace" role="group" aria-label="Highlight connections">${trace}</div>` : ""}
     <h4>Requirements ${needs.length > 1 ? "· AND" : ""}</h4>
     ${needs.map(dependency).join("") || "<p>No prerequisites</p>"}
     ${links.length ? `<h4>Leads to</h4>${links.map((e) => questLink(e.to)).join("")}` : ""}
     ${player?.questHistory[id] === -1 ? "<p>Previously completed · Historical record</p>" : `<h4>Reward</h4><p class="qm-prize">${escape(rewardText(id))}</p>`}
     <div class="qm-atlas">${atlas("quest:" + id, "Open quest in Atlas")}</div>`,
      );
      detail.querySelector(".qm-actions")!.append(actions(id));
      for (const area of detail.querySelectorAll<HTMLElement>(
        ".qm-story,.qm-prize",
      ))
        decorateAtlas(area);
    }
    detail.scrollTop = 0;
  }
  detail.onclick = (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!b) return;
    if (b.dataset.related) select(b.dataset.related as QuestId, true);
    if (b.hasAttribute("data-fold")) {
      const key = groupId(s.selected);
      if (s.folded.has(key)) s.folded.delete(key);
      else s.folded.add(key);
      render();
      center(true);
    }
    if (b.dataset.trace) {
      const y = detail.scrollTop;
      s.trace = b.dataset.trace as State["trace"];
      render();
      detail.scrollTop = y;
      center();
    }
  };
  get("[data-overview]").onclick = () => {
    const all = chapterKeys.every((k) => s.folded.has(k));
    s.folded = all ? new Set() : new Set(chapterKeys);
    render();
    if (all) center(true);
    else {
      cam.fit();
      if (s.camera.zoom < 0.61) center(true);
    }
  };
  get("[data-current]").onclick = () => select(current, true);
  get("[data-plus]").onclick = () => cam.zoom(s.camera.zoom * 1.25);
  get("[data-minus]").onclick = () => cam.zoom(s.camera.zoom / 1.25);
  get("[data-fit]").onclick = () => cam.fit();
  get("[data-reset]").onclick = () => center(true);
  chapter.onchange = () => {
    if (!chapter.value) return;
    const id =
      chapters[Number(chapter.value)].ids.find(
        (q) => seen.has(q) && !done(q),
      ) ?? chapters[Number(chapter.value)].ids.find((q) => seen.has(q));
    chapter.value = "";
    if (id) select(id, true);
  };
  if (filter)
    filter.onchange = () => {
      s.filter = filter.value;
      const first = ids.find(matches);
      if (first && !matches(s.selected)) s.selected = first;
      render();
      center(true);
    };
  function showMatches() {
    const query = search.value.trim().toLowerCase();
    results.hidden = !query;
    if (!query) return;
    const matches = ids.filter((id) => questSearchText(id).includes(query));
    const score = (id: QuestId) =>
      prize(id).title.toLowerCase().includes(query) ? 0 : 1;
    matches.sort((a, b) => score(a) - score(b));
    results.innerHTML =
      matches
        .map(
          (id) =>
            `<button type="button" data-result="${id}">${picture(id)}<span>${escape(prize(id).title)}<small>${chapterFor(id).title}</small></span></button>`,
        )
        .join("") || "<p>No matching quests</p>";
  }
  results.onclick = (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-result]");
    if (b) {
      select(b.dataset.result as QuestId, true);
      view.focus({ preventScroll: true });
    }
  };
  search.oninput = showMatches;
  search.onfocus = showMatches;
  get(".qm-find").addEventListener("focusout", (e) => {
    if (
      !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)
    )
      results.hidden = true;
  });
  get(".qm-find").onkeydown = (e) => {
    const buttons = Array.from(results.querySelectorAll("button"));
    if (e.key === "Escape" && !results.hidden) {
      results.hidden = true;
      e.preventDefault();
    }
    if (e.key === "Enter" && e.target === search && !results.hidden) {
      e.preventDefault();
      buttons[0]?.click();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      results.hidden = false;
      const index =
        buttons.indexOf(e.target as HTMLButtonElement) +
        (e.key === "ArrowUp" ? -1 : 1);
      (buttons[index] ?? search).focus();
    }
    e.stopPropagation();
  };
  render();
  const adjust = () => {
    if (root.contains(view)) {
      if (jump) center(true);
      else cam.apply();
    }
  };
  adjust();
  requestAnimationFrame(adjust);
  // The dialog can cross the phone breakpoint while open. Retain the
  // same point at the center instead of letting it drift off screen.
  let width = view.clientWidth,
    height = view.clientHeight;
  const observer = new ResizeObserver(() => {
    if (!root.contains(view) || !view.isConnected) {
      observer.disconnect();
      return;
    }
    if (!view.clientWidth || !view.clientHeight) return;
    if (width && height) {
      s.camera.x += (view.clientWidth - width) / 2;
      s.camera.y += (view.clientHeight - height) / 2;
      cam.apply();
    } else center(true);
    width = view.clientWidth;
    height = view.clientHeight;
  });
  observer.observe(view);
}
