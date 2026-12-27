import { decorateAtlas } from "./atlas-links";
import { recipeBook } from "./catalog-guide";
import {
  BookOpen,
  Search,
  SlidersHorizontal,
  LayoutGrid,
  List,
  ArrowLeft,
  ChevronRight,
  Check,
  LockKeyhole,
  Compass,
} from "lucide";
import { roomArt as roomArtFor } from "./rooms";
import { icon, art } from "./icons";
import { thumb } from "./thumbnail";
import { materialSprite } from "./material-ui";
import { isMaterial } from "./inventory";
import { isTool } from "./equipment";
import { assemblyCord } from "./axe-panel";
import type { Player } from "./world";
import {
  acquisition,
  labels,
  makeBook,
  inspectRecipe,
  held,
  stock,
  statusNames,
  type Entry,
  type Readiness,
} from "./recipe-book";
import "./recipe-browser.css";

const badges: Record<string, string> = {
  Tools: "avatar-hammer",
  Weapons: "kit-bow",
  Equipment: "pioneer-hat",
  Components: "binding",
  Fieldcraft: "flint-knife",
  Cooking: "campfire",
  Supplies: "kit-arrows",
  Processing: "copper",
  Construction: "bench",
};
const picture = (r: Entry) =>
  r.sprite ? art(r.sprite) : r.item ? thumb(r.item) : materialIcon(r.output);
const materialIcon = (key: string) =>
  art(isMaterial(key) ? materialSprite[key] : key);
const unique = (values: string[]) => Array.from(new Set(values)).sort();
const pageSize = 18;
const filters = () => ({
  category: "",
  group: "",
  availability: "",
  station: "",
  material: "",
  tier: "",
  skill: "",
  method: "",
  sort: "Recommended",
});
const control = (key: string, text: string, extra = "") =>
  `<button type="button" class="book-control" data-book="${key}" ${extra}>${text}</button>`;
const selected = (on: boolean) => `aria-pressed="${on}"`;
const select = (
  key: string,
  title: string,
  items: [string, string][],
  value: string,
) =>
  `<select data-filter="${key}" aria-label="${title}">${items.map(([k, label]) => `<option value="${k}" ${k === value ? "selected" : ""}>${label}</option>`).join("")}</select>`;

export const catalogLink = `<button class="catalog-launch" data-op="catalog">${icon(BookOpen)}<b>Recipe catalog</b><span>Search all recipes</span>${icon(Search)}</button>`;
export const catalogShell = `<div class="recipe-book">
<div class="book-bar">
${control("return", icon(ArrowLeft) + " Craft")}
<label>${icon(Search)}<input type="search" maxlength="90" placeholder="Find a recipe, ingredient or station" aria-label="Search recipes"></label>
${control("filters", icon(SlidersHorizontal) + " Filters")}
${control("reset", "Clear")}</div>
<div class="book-options" hidden></div>
<div class="book-layout"><div class="book-categories" aria-label="Recipe categories"></div>
<div class="book-results"><div class="book-sort"></div><div class="book-cards"></div><div class="book-pages"></div></div>
<div class="book-detail"></div></div></div>`;

type Path = { recipe: Entry } | { material: string };
export function recipeBrowser(
  modal: HTMLDialogElement,
  player: () => Player,
  act: (entry: Entry, track: boolean) => void,
  back: () => void,
  load = recipeBook,
) {
  let book: ReturnType<typeof makeBook>;
  let root: HTMLElement | undefined;
  let path: Path[] = [],
    query = "",
    page = 0,
    list = false,
    advanced = false,
    mobileDetail = false,
    scroll = 0;
  let f = filters(),
    last = 0;
  let states = new Map<Entry, Readiness>();
  let filtered: Entry[] = [];
  const node = (cls: string) =>
    root!.querySelector<HTMLElement>(".book-" + cls)!;
  const current = () => path[path.length - 1];
  const state = (r: Entry) => states.get(r)!;
  let snapshot = "";
  function refresh(force = false) {
    // Idle simulation ticks should not cause another sort or rebuild.
    const p = player();
    const key = JSON.stringify([
      p.zone,
      p.roomId,
      p.x,
      p.y,
      p.activeWorkshop,
      p.bag,
      p.storage,
      p.buildings.map((b) => [
        b.kind,
        b.level,
        b.finished,
        b.placed,
        b.bronzeSaw,
        !!b.batch,
        !!b.industry?.heat,
        b.industry?.autoFuel,
        b.industry?.queue.length,
      ]),
      p.tutorial,
      p.questHistory,
      p.crafted,
      p.recipes,
      p.specialists,
      p.field.pouch,
      p.field.store,
      p.field.crafted,
      p.workers,
      p.cart.wheels,
      p.cart.built,
      p.craft?.id,
      p.lighting.fixtures.map((f) => [f.kind, !!f.fuel]),
      p.lighting.oil,
      p.lighting.torch,
      p.townXP,
      p.projects.length,
    ]);
    if (!force && snapshot === key) return false;
    snapshot = key;

    states = new Map(
      book.rows.map((r) => [
        r,
        inspectRecipe(
          p,
          r,
          r.family === "hand" && isTool(r.key)
            ? assemblyCord(p, r.key)
            : undefined,
        ),
      ]),
    );
    return true;
  }
  const rendered = new WeakMap<HTMLElement, string>();
  function fill(cls: string, html: string) {
    const el = node(cls);
    if (rendered.get(el) === html) return;
    const active = el.contains(document.activeElement)
      ? (document.activeElement as HTMLElement)
      : undefined;
    const key = active?.dataset.book,
      filter = active?.dataset.filter;
    const top = el.scrollTop;
    el.innerHTML = html;
    decorateAtlas(el);
    rendered.set(el, html);
    el.scrollTop = top;
    if (filter)
      el.querySelector<HTMLElement>('[data-filter="' + filter + '"]')?.focus({
        preventScroll: true,
      });
    if (key)
      el.querySelector<HTMLElement>('[data-book="' + key + '"]')?.focus({
        preventScroll: true,
      });
  }
  function options() {
    const choices = (
      key: "station" | "method" | "tier" | "skill",
      label: string,
      values: string[],
    ) =>
      select(
        key,
        label,
        [
          ["", label],
          ...unique(values).map(
            (v) => [v, key === "tier" ? "Tier " + v : v] as [string, string],
          ),
        ],
        f[key],
      );
    node("options").hidden = !advanced;
    node("bar")
      .querySelector("[data-book=filters]")!
      .setAttribute("aria-expanded", String(advanced));
    if (!advanced) return;
    const all = book.rows;
    fill(
      "options",
      choices(
        "station",
        "All stations",
        all.map((r) => r.station),
      ) +
        select(
          "material",
          "Any ingredient",
          [
            ["", "Any ingredient"],
            ...Array.from(book.uses.keys())
              .sort((a, b) => labels[a].localeCompare(labels[b]))
              .map((k) => [k, labels[k]] as [string, string]),
          ],
          f.material,
        ) +
        choices(
          "tier",
          "All tiers",
          all.map((r) => String(r.tier)),
        ) +
        choices(
          "skill",
          "Related skill",
          all.map((r) => r.skill),
        ) +
        choices(
          "method",
          "All methods",
          all.flatMap((r) => r.methods),
        ),
    );
  }
  function results() {
    const found = book.search(query).filter((r) => {
      const s = state(r);
      return (
        (!f.availability ||
          s.status === f.availability ||
          (f.availability === "unlocked" && s.status !== "locked")) &&
        (!f.station || r.station === f.station) &&
        (!f.tier || String(r.tier) === f.tier) &&
        (!f.method || r.methods.includes(f.method)) &&
        (!f.skill || r.skill === f.skill) &&
        (!f.material || Object.hasOwn(s.inputs, f.material))
      );
    });
    const counts = new Map<string, number>();
    for (const r of found)
      counts.set(r.category, 1 + (counts.get(r.category) ?? 0));
    const categories = Array.from(new Set(book.rows.map((r) => r.category)));
    const side = (
      key: string,
      label: string,
      n: number,
      active: boolean,
      img = "",
    ) =>
      control(
        key,
        img + "<span>" + label + "</span><small>" + n + "</small>",
        selected(active),
      );
    fill(
      "categories",
      side(
        "category:",
        "All recipes",
        found.length,
        !f.category,
        art("fieldbook"),
      ) +
        categories
          .map((c) => {
            let html = side(
              "category:" + c,
              c,
              counts.get(c) ?? 0,
              c === f.category && !f.group,
              art(badges[c] ?? "fieldbook"),
            );
            if (f.category === c) {
              const groups = unique(
                book.rows.filter((r) => r.category === c).map((r) => r.group),
              );
              html +=
                '<div class="book-groups">' +
                groups
                  .map((g) =>
                    side(
                      "group:" + g,
                      g,
                      found.filter((r) => r.category === c && r.group === g)
                        .length,
                      g === f.group,
                    ),
                  )
                  .join("") +
                "</div>";
            }
            return html;
          })
          .join(""),
    );
    filtered = found.filter(
      (r) =>
        (!f.category || r.category === f.category) &&
        (!f.group || r.group === f.group),
    );
    const weight = (r: Entry) =>
      state(r).status === "pickup"
        ? 0
        : state(r).status === "ready"
          ? 1
          : state(r).status === "materials"
            ? 2
            : state(r).status === "blocked"
              ? 3
              : state(r).status === "station"
                ? 4
                : 5;
    if (f.sort === "Name")
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    if (f.sort === "Tier") filtered.sort((a, b) => a.tier - b.tier);
    if (f.sort === "Craftable first")
      filtered.sort(
        (a, b) =>
          Number(state(b).status === "ready") -
          Number(state(a).status === "ready"),
      );
    if (f.sort === "Closest")
      filtered.sort(
        (a, b) =>
          state(a).missing.length - state(b).missing.length ||
          weight(a) - weight(b),
      );
    if (f.sort === "Recommended" && !query)
      filtered.sort((a, b) => weight(a) - weight(b));
    const n = filtered.length,
      pages = Math.max(1, Math.ceil(n / pageSize));
    page = Math.min(page, pages - 1);
    const chunk = filtered.slice(page * pageSize, (page + 1) * pageSize);
    if (
      !mobileDetail &&
      (!path.length ||
        !("recipe" in path[0]) ||
        !chunk.includes(path[0].recipe))
    )
      path = chunk.length ? [{ recipe: chunk[0] }] : [];
    const sorts = ["Recommended", "Name", "Craftable first", "Closest", "Tier"];
    fill(
      "sort",
      select(
        "availability",
        "Availability",
        [
          ["", "All states"],
          ...Object.entries(statusNames),
          ["unlocked", "Unlocked"],
        ],
        f.availability,
      ) +
        select(
          "sort",
          "Sort recipes",
          sorts.map((k) => [k, k]),
          f.sort,
        ) +
        control(
          "layout",
          icon(list ? LayoutGrid : List),
          'aria-label="Switch to ' + (list ? "grid" : "list") + '"',
        ),
    );
    const at = current();
    node("cards").classList.toggle("as-list", list);
    fill(
      "cards",
      chunk
        .map((r) => {
          const s = state(r);
          return control(
            "pick:" + r.id,
            `${picture(r)}<b>${r.name}${s.amount > 1 ? " ×" + s.amount : ""}</b><small>${r.station}</small>
      <span class="book-state" data-state="${s.status}">${s.status === "locked" ? icon(LockKeyhole) : s.status === "ready" ? icon(Check) : ""}${s.status === "materials" ? s.ready + " / " + s.total + " ingredients" : statusNames[s.status]}</span>`,
            selected(!!at && "recipe" in at && at.recipe === r),
          );
        })
        .join("") ||
        '<div class="book-empty">No recipes match. ' +
          control("reset", "Clear search and filters") +
          "</div>",
    );
    fill(
      "pages",
      control(
        "prev",
        "‹",
        'aria-label="Previous page" ' + (!page ? "disabled" : ""),
      ) +
        `<span>${n ? 1 + page * pageSize : 0}–${Math.min(n, (page + 1) * pageSize)} of ${n}</span>` +
        control(
          "next",
          "›",
          'aria-label="Next page" ' + (page + 1 >= pages ? "disabled" : ""),
        ),
    );
    node("cards").scrollTop = scroll;
    detail();
  }
  function detail() {
    const p = player(),
      at = current();
    root!.classList.toggle("show-detail", mobileDetail && !!at);
    if (!at)
      return fill("detail", "<p>Choose a recipe to see its ingredients.</p>");
    const crumb = (v: Path) =>
      "recipe" in v ? v.recipe.name : labels[v.material];
    const trail =
      '<div class="book-trail">' +
      control("back", icon(ArrowLeft) + " Results") +
      path
        .slice(0, -1)
        .map((v, i) => control("crumb:" + i, crumb(v)))
        .join("") +
      "</div>";
    const links = (rows: Entry[]) =>
      rows
        .map((r) =>
          control(
            "follow:" + r.id,
            picture(r) +
              "<span>" +
              r.name +
              "<small>" +
              r.station +
              "</small></span>" +
              icon(ChevronRight),
          ),
        )
        .join("");
    if ("material" in at) {
      const m = at.material,
        makers = book.makes.get(m) ?? [],
        users = book.uses.get(m) ?? [];
      fill(
        "detail",
        trail +
          `<div class="book-hero">${materialIcon(m)}<h3>${labels[m]}</h3><small>${held(p, m)} available</small></div>
        <p>${acquisition[m] ?? ""}</p>` +
          (makers.length ? "<h4>Make it</h4>" + links(makers) : "") +
          (users.length
            ? "<h4>Used in · " +
              users.length +
              "</h4>" +
              links(users.slice(0, 6)) +
              control("uses:" + m, "Show all recipes")
            : "<p>No further recipes use this item.</p>"),
      );
      return;
    }
    const r = at.recipe,
      s = state(r);
    let html =
      trail +
      `<div class="book-hero">${picture(r)}<h3>${r.name}${s.amount > 1 ? " ×" + s.amount : ""}</h3><small>${r.station} · Tier ${r.tier}</small></div>
      <p>${r.note}</p><p class="book-reason" data-state="${s.status}">${s.reason}</p>`;
    if (r.key === "food")
      html += control(
        "follow:lighting-campfire",
        art("campfire") + "<span>Build campfire</span>" + icon(ChevronRight),
      );
    if (r.site)
      html += control(
        "follow:plan-" + r.site,
        art(roomArtFor(r.site)) +
          "<span>" +
          (s.site ? "View " : "Build ") +
          book.byId.get("plan-" + r.site)!.name +
          "</span>" +
          icon(ChevronRight),
      );
    html +=
      "<h4>Ingredients</h4>" +
      Object.entries(s.inputs)
        .map(([k, n]) => {
          const count = stock(p, r, k, s.site);
          return control(
            "material:" + k,
            materialIcon(k) +
              "<span>" +
              labels[k] +
              "</span><b>" +
              count +
              " / " +
              n +
              "</b>" +
              icon(ChevronRight),
            'data-met="' + (count >= n) + '"',
          );
        })
        .join("");
    if (!s.total) html += "<p>No materials required.</p>";
    const action =
      r.family === "plan"
        ? "Open Build"
        : r.family === "lighting"
          ? "Open lighting"
          : r.family === "road"
            ? "Open paths"
            : r.family === "public"
              ? "Regional Build"
              : r.site && !s.site
                ? "Build station"
                : s.site && s.site.level < r.tier
                  ? "Upgrade station"
                  : r.family === "room"
                    ? "Go to room"
                    : r.site
                      ? "Visit station"
                      : "Open recipe";
    html +=
      '<div class="book-actions">' +
      control("open", action) +
      control("track", icon(Compass) + " Track recipe") +
      "</div>";
    if (book.uses.has(r.output))
      html += control(
        "uses:" + r.output,
        "Used in " + book.uses.get(r.output)!.length + " recipes",
      );
    fill("detail", html);
  }
  function resetResults() {
    path = [];
    page = scroll = 0;
    mobileDetail = false;
    results();
  }
  function useMaterial(k: string) {
    f = filters();
    f.material = k;
    query = "";
    advanced = !!k;
    root!.querySelector("input")!.value = "";
    options();
    resetResults();
  }
  function click(key: string) {
    const [op, k] = key.split(":");
    if (op === "return") return back();
    if (op === "reset") return useMaterial("");
    if (op === "uses") return useMaterial(k);
    if (op === "filters") {
      advanced = !advanced;
      options();
      return;
    }
    if (op === "category" || op === "group") {
      f[op] = k;
      if (op === "category") f.group = "";
      return resetResults();
    }
    if (op === "prev" || op === "next") {
      page += op === "prev" ? -1 : 1;
      scroll = 0;
      path = [];
    }
    if (op === "layout") {
      list = !list;
      scroll = 0;
    }
    if (op === "pick" || op === "follow" || op === "material") {
      const next =
        op === "material" ? { material: k } : { recipe: book.byId.get(k)! };
      if (op === "pick") path = [];
      const existing = path.findIndex((v) =>
        "recipe" in next
          ? "recipe" in v && v.recipe === next.recipe
          : "material" in v && v.material === next.material,
      );
      if (existing >= 0) path.length = existing;
      path.push(next);
      mobileDetail = true;
    }
    if (op === "back") {
      path = [];
      mobileDetail = false;
    }
    if (op === "crumb") path.length = Number(k) + 1;
    if (op === "open" || op === "track") {
      const at = current();
      if (at && "recipe" in at) act(at.recipe, op === "track");
      return;
    }
    results();
    node("detail").scrollTop = 0;
  }
  function mount() {
    const next = modal.querySelector<HTMLElement>(".recipe-book");
    if (!next) return;
    if (root !== next) {
      book ??= load();
      root = next;
      root.onclick = (e) => {
        const button = (e.target as Element).closest<HTMLElement>(
          "[data-book]",
        );
        if (button) {
          e.stopPropagation();
          click(button.dataset.book!);
        }
      };
      const input = root.querySelector("input")!;
      input.value = query;
      input.oninput = () => {
        query = input.value.trim();
        resetResults();
      };
      root.onchange = (e) => {
        const field = e.target as HTMLSelectElement;
        if (field.dataset.filter) {
          f[field.dataset.filter as keyof typeof f] = field.value;
          resetResults();
        }
      };
      node("cards").onscroll = () => {
        scroll = node("cards").scrollTop;
      };
      refresh(true);
      options();
      results();
      last = performance.now();
    } else if (performance.now() - last > 650) {
      last = performance.now();
      if (refresh()) results();
    }
  }
  return {
    mount,
    material(k: string) {
      path = [{ material: k }];
      mobileDetail = true;
      results();
      node("detail").scrollTop = 0;
    },
  };
}
