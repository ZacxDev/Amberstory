"use strict";
(() => {
  const history = globalThis.amberNavigation ?? window.history;
  const currentHash = () => globalThis.amberNavigation?.hash ?? location.hash;
  const { nodes, edges, metrics, findings, curves, simulations } = snapshot;
  const $ = (s) => document.querySelector(s);
  const e = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const human = (s) =>
    String(s)
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[_-]/g, " ")
      .replace(/^./, (c) => c.toUpperCase());
  const num = (n) =>
    typeof n === "number" ? String(Math.round(n * 10000) / 10000) : n;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const order = [
    "terrain",
    "gathering",
    "crafting",
    "equipment",
    "wildlife",
    "survival",
    "industry",
    "combat",
    "travel",
    "trade",
    "town",
    "social",
    "military",
    "multiplayer",
    "companions",
    "progression",
    "night",
  ];
  const systems = nodes
    .filter((n) => n.kind === "system")
    .sort(
      (a, b) =>
        order.indexOf(a.id.split(":")[1]) - order.indexOf(b.id.split(":")[1]),
    );
  const byGroup = new Map(systems.map((n) => [n.group, n]));
  const source = (s) => {
    const m = /^([a-zA-Z0-9_./-]+?)(?::(\d+))?$/.exec(s);
    if (!m || m[1].startsWith("/") || m[1].includes("..")) return e(s);
    return (
      '<a href="https://github.com/ZacxDev/Amberstory/blob/main/' +
      m[1] +
      (m[2] ? "#L" + m[2] : "") +
      '" target="_blank" rel="noopener noreferrer">' +
      e(s) +
      "</a>"
    );
  };
  // Main tabs for exploring. The rest sit in two menus.
  const menus = {
    Balance: ["Playstyles", "Insights", "Depth", "Scaling", "Simulations", "Experiment"],
    Checks: ["Health", "Audit", "History"],
  };
  const menuOf = (v) => Object.keys(menus).find((k) => menus[k].includes(v));
  let view = "Map",
    stop = "",
    chosen = "",
    origin = "",
    selected = byId.get("system:crafting") ?? systems[0] ?? nodes[0],
    selectedCurve = 0,
    selectedSim = 0;
  let query = "",
    kind = "",
    group = "",
    evidence = "",
    sort = "",
    diff = comparison,
    pages = {};
  const button = (key, text, cls = "") =>
    '<button type="button" data-action="' +
    e(key) +
    '" class="' +
    e(cls) +
    '">' +
    e(text) +
    "</button>";
  // Every place in the Atlas has an address, so Back, reload and bookmarks work.
  const link = (to, html, cls = "", tip, current) =>
    '<a href="#/' + e(to) + '" class="' + cls + '"' + (tip ? ' title="' + e(tip) + '"' : "") +
    (current ? ' aria-current="' + current + '"' : "") + ">" + html + "</a>";
  const nodeLink = (id, cls = "link", text) =>
    byId.has(id)
      ? '<button data-id="' +
        e(id) +
        '" class="' +
        cls +
        '">' +
        e(text ?? byId.get(id).label) +
        "</button>"
      : e(id);
  const badge = (text, cls = "") =>
    '<span class="badge ' + e(cls) + '">' + e(text) + "</span>";
  const panel = (body, cls = "") =>
    '<section class="panel ' + cls + '">' + body + "</section>";
  const row = (body) => '<div class="row">' + body + "</div>";
  const select = (key, label, options, active) =>
    '<select id="' +
    key +
    '" aria-label="' +
    e(label) +
    '">' +
    options
      .map(
        ([k, v]) =>
          '<option value="' +
          e(k) +
          '" ' +
          (k == active ? "selected" : "") +
          ">" +
          e(v) +
          "</option>",
      )
      .join("") +
    "</select>";
  const choices = (key, label, options, active) =>
    select(
      key,
      label,
      [
        ["", label],
        ...Array.from(new Set(options))
          .sort()
          .map((k) => [k, human(k)]),
      ],
      active,
    );
  const table = (cols, rows) =>
    '<div class="scroller"><table><thead><tr>' +
    cols.map((k) => "<th>" + k + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (cells) =>
          "<tr>" +
          cells
            .map(
              (s, i) =>
                "<td" +
                (i === cells.length - 1 ? ' class="last"' : "") +
                ">" +
                s +
                "</td>",
            )
            .join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div>";
  const stats = (items) =>
    '<div class="stats">' +
    items
      .map(
        ([label, n]) =>
          "<div><b>" + e(n) + "</b><small>" + e(label) + "</small></div>",
      )
      .join("") +
    "</div>";
  const dl = (vals) =>
    "<dl>" +
    Object.entries(vals)
      .map(
        ([k, v]) =>
          "<div><dt>" + e(human(k)) + "</dt><dd>" + e(v) + "</dd></div>",
      )
      .join("") +
    "</dl>";
  const pretty = (data) =>
    "<pre>" + e(JSON.stringify(data, null, 2)) + "</pre>";
  function slice(id, items, draw, size = 20) {
    if (!items.length) return "<p>No matching records.</p>";
    const last = Math.ceil(items.length / size) - 1;
    const p = (pages[id] = Math.min(last, pages[id] ?? 0));
    return (
      draw(items.slice(p * size, (p + 1) * size)) +
      (last
        ? '<div class="page">' +
          (p ? button("prev:" + id, "‹ Previous") : "") +
          "<small>" +
          (p + 1) +
          " / " +
          (last + 1) +
          "</small>" +
          (p < last ? button("next:" + id, "Next ›") : "") +
          "</div>"
        : "")
    );
  }
  function cards(ns) {
    return (
      '<div class="grid">' +
      ns
        .map(
          (n) =>
            '<button data-id="' +
            e(n.id) +
            '"><small>' +
            e(n.group) +
            " · " +
            e(human(n.kind)) +
            "</small>" +
            e(n.label) +
            "</button>",
        )
        .join("") +
      "</div>"
    );
  }
  // Resolve SVG paints from the same palette as the page. On export the
  // variables are replaced with literal colors so the SVG stands alone.
  const graphColors = ["var(--incoming)", "var(--outgoing)", "var(--neutral)"];
  const theme = $("#theme");
  theme.value = document.documentElement.dataset.theme;
  function svg(width, height, body, label) {
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      width +
      '" height="' +
      height +
      '" viewBox="0 0 ' +
      width +
      " " +
      height +
      '" role="group" aria-label="' +
      e(label) +
      '" style="font-family:system-ui,sans-serif;min-width:' +
      Math.min(width, 700) +
      'px"><title>' +
      e(label) +
      "</title>" +
      body +
      "</svg>"
    );
  }
  function cell(n, x, y, focus, meta) {
    const dark = focus,
      img = icons[n.id] || pictures[snapshot.claimJourney?.pictures?.[n.id]] || icons[byGroup.get(n.group)?.id];
    const label = n.label.length > 21 ? n.label.slice(0, 19) + "…" : n.label;
    return (
      '<g tabindex="0" role="button" aria-label="' +
      e(n.label) +
      '" data-id="' +
      e(n.id) +
      '" transform="translate(' +
      x +
      " " +
      y +
      ')"><title>' +
      e(n.label + " · " + meta) +
      '</title><rect rx="12" width="182" height="72" fill="' +
      (dark ? "var(--selected)" : "var(--node)") +
      '" stroke="' +
      (dark ? "var(--selected-stroke)" : "var(--node-stroke)") +
      '" stroke-width="2"/>' +
      (img
        ? '<image href="' + img + '" x="8" y="13" width="41" height="45"/>'
        : "") +
      '<text x="55" y="31" fill="' +
      (dark ? "white" : "var(--ink)") +
      '" font-size="15" font-weight="700" ' +
      (label.length > 13
        ? 'textLength="118" lengthAdjust="spacingAndGlyphs"'
        : "") +
      ">" +
      e(label) +
      '</text><text x="55" y="51" font-size="12" fill="' +
      (dark ? "var(--gold)" : "var(--muted)") +
      '">' +
      e(meta.slice(0, 18)) +
      "</text></g>"
    );
  }
  function productionPlan(plan) {
    if (!plan) return "";
    const amounts = (values) =>
      Object.entries(values)
        .map(([key, n]) => e(n) + " × " + nodeLink("material:" + key))
        .join(", ");
    return (
      "<h3>One batch · " +
      e(plan.ticks / 20) +
      " s</h3><p>" +
      amounts(plan.materials) +
      "</p><ol>" +
      plan.steps
        .map(
          (step) =>
            "<li>" + e(step.batches) + " × " + nodeLink(step.id) + "</li>",
        )
        .join("") +
      "</ol>" +
      (Object.keys(plan.surplus).length
        ? "<p>Left over · " + amounts(plan.surplus) + "</p>"
        : "") +
      "<small>Base processing time in sequence. Shared inputs use surplus first. Hand recipes preferred. Excludes travel, heat, station construction and bonuses.</small>"
    );
  }
  const claimIds = new Set((snapshot.claims ?? []).map((c) => c.id));
  // The author's panel, in the served Atlas only.
  const desk = globalThis.amberDesk({
    e, link,
    claim: (id) => (claimIds.has(id) ? sourcesView.claim(id) : undefined),
    here: () => ({ address: address(), title: document.title.replace(/ · Amberstory Atlas$/, "") }),
    changed: () => sourcesView.saved(),
  });
  if (desk) $("#desk-open").hidden = false;
  const sourcesView = globalThis.amberSources(snapshot, {
    desk,
    e,
    badge,
    panel,
    row,
    select,
    nodeLink,
    slice,
    link,
    sync: () => sync(false),
    render: () => render(),
    reset: () => (pages = {}),
    go: (to) => {
      view = to;
      pages = {};
      render();
      window.scrollTo(0, 0);
    },
  });
  const quests = globalThis.amberQuests(snapshot, {
    e, badge, panel, row, nodeLink, link,
    basis: sourcesView.basis,
    claimCards: sourcesView.cards,
  });
  const social = globalThis.amberSocial(snapshot.social, {e, link, badge, panel, table, stats, num, source});
  const rivals=globalThis.amberRivals(snapshot,{e,link,table});
  const timeline=globalThis.amberTimeline(snapshot,{e,link,table});
  const views = [...(quests ? ["Quests"] : []), "Map", ...(social ? ["Social"] : []), "Catalog", "Sources"];
  if (quests) {
    view = "Quests";
    stop = quests.stops[0].id;
  }

  // Addresses look like #/map/plan:furnace?from=quests/stop-14.
  const clean = (s) => encodeURIComponent(s).replaceAll("%3A", ":").replaceAll("%2F", "/");
  const withQuery = (values) => {
    const set = Object.entries(values).filter(([, v]) => v);
    return set.length ? "?" + set.map(([k, v]) => k + "=" + clean(v)).join("&") : "";
  };
  function address() {
    if (view === "Quests") return "quests/" + stop + (chosen ? "/" + clean(chosen) : "");
    if (view === "Map") return "map/" + clean(selected.id) + withQuery({ from: origin });
    if (view === "Sources") return sourcesView.address();
    if (view === "Social") return social.address();
    if (view === "Catalog") return "catalog" + withQuery({ q: query, group, kind });
    if (view === "Scaling") return "scaling/" + clean(curves[selectedCurve].id);
    if (view === "Simulations") return "simulations/" + clean(simulations[selectedSim].id) + (simulations[selectedSim].id==="sim:timeline"?timeline.query():simulations[selectedSim].id==="sim:rivals"?rivals.query():"");
    return view.toLowerCase();
  }
  function parse(text) {
    const [path, search = ""] = text.replace(/^#?\/?/, "").split(/\?(.*)/s);
    let parts = [];
    try {
      parts = path.split("/").map(decodeURIComponent);
    } catch {}
    const name = [...views, ...Object.values(menus).flat()].find((v) => v.toLowerCase() === parts[0]);
    return { name, parts, params: new URLSearchParams(search) };
  }
  // Read an address into the state. An unknown one leaves the opening view.
  function open(text) {
    const { name, parts, params } = parse(text);
    if (!name) {
      view = quests ? "Quests" : "Map";
      if (quests) { stop = quests.stops[0].id; chosen = ""; }
      return;
    }
    view = name;
    query = group = kind = evidence = "";
    if (name === "Quests") {
      stop = quests.byStop.has(parts[1]) ? parts[1] : quests.stops[0].id;
      chosen = byId.has(parts[2]) && quests.valid(parts[2]) ? parts[2] : "";
    } else if (name === "Map") {
      selected = byId.get(parts[1]) ?? byId.get("system:crafting") ?? systems[0];
      const from = params.get("from") ?? "";
      origin = ["Quests", "Sources", "Catalog"].includes(parse(from).name) ? from : "";
    } else if (name === "Sources") sourcesView.apply(parts, params);
    else if (name === "Social") social.apply(parts);
    else if (name === "Catalog") {
      query = params.get("q") ?? "";
      group = byGroup.has(params.get("group")) ? params.get("group") : "";
      kind = nodes.some((n) => n.kind === params.get("kind")) ? params.get("kind") : "";
    } else if (name === "Scaling") selectedCurve = Math.max(0, curves.findIndex((c) => c.id === parts[1]));
    else if (name === "Simulations") {selectedSim = Math.max(0, simulations.findIndex((c) => c.id === parts[1])); timeline.select(params.get("run")); rivals.select(params.get("run"));}
  }
  // Each step of the way is an address and a label.
  function crumbs(text) {
    const { name, parts, params } = parse(text);
    if (name === "Quests") {
      const s = quests.byStop.get(parts[1]);
      if (!s) return [["quests", "Quests"]];
      const start = quests.stops.findLast((a, i) => a.n <= s.n && quests.stops[i - 1]?.part !== a.part);
      return [["quests", "Quests"], ["quests/" + start.id, s.part], ["quests/" + s.id, s.n + " " + s.title],
        ...(byId.has(parts[2]) ? [[text, quests.label(parts[2])]] : [])];
    }
    if (name === "Map") {
      const n = byId.get(parts[1]) ?? selected, home = byGroup.get(n.group);
      const back = params.get("from") ? crumbs(params.get("from")) : [["map/system:crafting", "Map"], ...(home && home !== n ? [["map/" + home.id, home.label]] : [])];
      // The same thing seen in Quests and on the map.
      return [...back, [text, back.at(-1)[1] === n.label ? "On the map" : n.label]];
    }
    if (name === "Sources") {
      const list = [["sources", "Sources"]];
      if (parts[1] === "claim" && claimIds.has(parts[2])) {
        const c = sourcesView.crumb(parts[2]);
        if (c.stop) list.push(["sources?stop=" + c.stop.id, c.stop.n + " " + c.stop.title]);
        list.push([text, c.title]);
      }
      return list;
    }
    if (name === "Social") return [["social", "Social"], [text, social.title()]];
    const menu = menuOf(name), study = { Scaling: curves[selectedCurve], Simulations: simulations[selectedSim] }[name];
    return [...(menu ? [["", menu]] : []), [name.toLowerCase(), name], ...(study ? [[text, study.title]] : [])];
  }
  const trailOf = (text) => {
    const list = crumbs(text);
    return list.length < 2 ? "" : '<nav class="crumbs" aria-label="Breadcrumb"><ol>' + list.map(([to, name], i) =>
      "<li>" + (i === list.length - 1 ? '<span aria-current="page">' + e(name) + "</span>" : to ? link(to, e(name)) : e(name)) + "</li>").join("") + "</ol></nav>";
  };

  // Keep the address in step with the view. Each entry in the browser's history
  // remembers its place on the page and in any long list.
  let drawn = { y: 0, pages: {} };
  function sync(push = true) {
    const next = "#/" + address();
    if (next === currentHash()) return;
    if (push) {
      history.replaceState(drawn, "");
      history.pushState(null, "", next);
    } else history.replaceState(history.state, "", next);
  }
  // Follow a link inside the Atlas.
  function follow(text) {
    const was = view, y = scrollY;
    drawn = { y, pages: { ...drawn.pages } };
    history.replaceState(drawn, "");
    pages = {};
    open(text);
    history.pushState(null, "", "#/" + address());
    render(false);
    const at = view === "Quests" ? $(parse(text).parts[2] ? "#thing" : "#stop") : document.getElementById(parse(text).params.get("stop") ?? "");
    window.scrollTo(0, view === was && view === "Quests" ? y : 0);
    const top = at?.getBoundingClientRect().top;
    if (at && (top < 0 || top > innerHeight * 0.6)) at.scrollIntoView({ block: "start" });
    // The page was redrawn, so put keyboard focus back on the link.
    [...document.querySelectorAll("main a")].find((a) => a.getAttribute("href") === "#/" + text)?.focus({ preventScroll: true });
  }
  function diagram() {
    const overview = selected.kind === "system";
    const points = new Map(),
      links = [],
      focus = selected.id;
    const local = edges.filter(
      (a) =>
        (a.from === focus || a.to === focus) &&
        (!evidence || a.evidence === evidence),
    );
    const members = nodes.filter(
      (n) => n.group === selected.group && n.kind !== "system",
    );
    let h,
      w,
      extra = "";
    if (overview) {
      w = 885;
      h = Math.ceil(systems.length / 4) * 116;
      systems.forEach((n, i) =>
        points.set(n.id, [
          17 + (i % 4) * 223,
          20 + Math.floor(i / 4) * 116,
          nodes.filter((m) => m.group === n.group && m.kind !== "system")
            .length + " records",
        ]),
      );
      for (const a of local)
        if (points.has(a.from) && points.has(a.to)) links.push(a);
    } else {
      const peers = [
        ...new Set(local.map((a) => (a.from === focus ? a.to : a.from))),
      ].filter((k) => k !== focus && byId.has(k));
      const page = pages.peers ?? 0;
      let left = 0,
        right = 0;
      for (const id of peers.slice(page * 8, page * 8 + 8)) {
        const edge = local.find((a) => a.from === id || a.to === id);
        links.push(edge);
        points.set(id, [
          edge.from === focus ? 497 : 10,
          (edge.from === focus ? right++ : left++) * 92 + 10,
          human(edge.kind),
        ]);
      }
      w = 690;
      h = Math.max(1, left, right) * 92;
      points.set(focus, [254, h / 2 - 36, human(selected.kind)]);
      extra = slice("peers", peers, () => "", 8);
    }
    const defs =
      "<defs>" +
      graphColors
        .map(
          (color, i) =>
            '<marker id="end' +
            i +
            '" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="' +
            color +
            '"/></marker>',
        )
        .join("") +
      "</defs>";
    const paths = links
      .map((a, i) => {
        const [x, y] = points.get(a.from),
          [u, v] = points.get(a.to),
          color = a.from === focus ? 1 : 0;
        let d;
        if (!overview)
          d =
            "M" +
            (x + 182) +
            " " +
            (y + 36) +
            "C" +
            (x + 222) +
            " " +
            (y + 36) +
            " " +
            (u - 40) +
            " " +
            (v + 36) +
            " " +
            (u - 3) +
            " " +
            (v + 36);
        else {
          const sy = v > y ? y + 72 : y,
            ey = v > y ? v - 3 : v + 75,
            dx = u > x ? 1 : -1;
          const start = x + 91 + ((i % 5) - 2) * 10,
            end = u + 91;
          const mid = sy + (v > y ? 1 : -1) * (12 + (i % 3) * 5);
          if (y === v)
            d =
              "M" +
              start +
              " " +
              y +
              "V" +
              (y - 12 - (i % 3) * 3) +
              "H" +
              end +
              "V" +
              (v - 3);
          else if (Math.abs(v - y) === 116)
            d = "M" + start + " " + sy + "V" + mid + "H" + end + "V" + ey;
          else {
            const lane = x + 91 + dx * (103 + (i % 4) * 4);
            d =
              "M" +
              start +
              " " +
              sy +
              "V" +
              mid +
              "H" +
              lane +
              "V" +
              (ey + (v > y ? -13 : 13)) +
              "H" +
              end +
              "V" +
              ey;
          }
        }
        return (
          '<path d="' +
          d +
          '" fill="none" stroke="' +
          graphColors[color] +
          '" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#end' +
          color +
          ')"><title>' +
          e(a.kind + " · " + a.evidence) +
          "</title></path>"
        );
      })
      .join("");
    const drawing = svg(
      w,
      h,
      defs +
        paths +
        [...points]
          .map(([k, [x, y, meta]]) =>
            cell(byId.get(k), x, y, k === focus, meta),
          )
          .join(""),
      selected.label + " relationships",
    );
    const studiesHere = [
      ...curves.flatMap((c, i) =>
        c.system === selected.id || c.id === selected.id
          ? [button("curve:" + i, "Chart · " + c.title)]
          : [],
      ),
      ...simulations.flatMap((c, i) =>
        c.system === selected.id || c.id === selected.id
          ? [button("simulation:" + i, "Run · " + c.title)]
          : [],
      ),
    ];
    const detail = panel(
      '<div class="eyebrow">' +
        e(selected.group + " / " + human(selected.kind)) +
        "</div><h2>" +
        e(selected.label) +
        "</h2><p>" +
        e(selected.description) +
        "</p><small>" +
        source(selected.source) +
        "</small>" +
        (social && selected.id === "system:social" ? "<p>"+link("social/relationships/0","Explore resident relationships")+"</p>" : "") +
        productionPlan(selected.details?.production) +
        sourcesView.record(selected.id) +
        (selected.depth ? "<h3>Depth</h3>" + dl(selected.depth) : "") +
        (selected.coverage ? "<h3>Coverage</h3>" + dl(selected.coverage) : "") +
        (Object.keys(selected.details ?? {}).length
          ? "<details><summary>Rule details</summary>" +
            pretty(selected.details) +
            "</details>"
          : "") +
        (studiesHere.length
          ? "<details><summary>Related measurements · " +
            studiesHere.length +
            '</summary><div class="stack">' +
            studiesHere.join("") +
            "</div></details>"
          : "") +
        row(
          (!overview && byGroup.has(selected.group)
            ? nodeLink(byGroup.get(selected.group).id, "primary")
            : "") + button("catalog", "Browse " + selected.group),
        ),
      "detail",
    );
    return (
      '<div class="split">' +
      panel(
        '<div class="scroller">' +
          drawing +
          "</div>" +
          extra +
          '<div class="legend"><span><i style="background:var(--incoming)"></i> Incoming</span><span><i style="background:var(--outgoing)"></i> Outgoing</span><small>' +
          (overview
            ? "Select a system to trace its links."
            : "One link per neighbor here. See all relations below.") +
          "</small></div>",
        "network",
      ) +
      detail +
      "</div>" +
      (overview
        ? panel(
            row(
              '<h3 class="flex">' +
                e(selected.group) +
                " · " +
                members.length +
                " records</h3>" +
                button("catalog", "Search group →"),
            ) + slice("members", members, cards, 8),
          )
        : "") +
      panel(
        row(
          '<h3 class="flex">Relationships · ' +
            local.length +
            "</h3>" +
            choices(
              "evidence",
              "All evidence",
              edges.map((a) => a.evidence),
              evidence,
            ),
        ) +
          slice("edges", local, (rows) =>
            table(
              ["From", "Relation", "To", "Evidence", "Source"],
              rows.map((a) => [
                nodeLink(a.from),
                e(human(a.kind)),
                nodeLink(a.to),
                badge(a.evidence, a.evidence),
                source(a.source),
              ]),
            ),
          ),
      )
    );
  }
  const palette = Array.from(
    { length: 8 },
    (_, i) => "var(--series-" + i + ")",
  );
  function chart(c) {
    const sets = c.series.filter((s) => s.points.length),
      xy = sets.flatMap((s) => s.points),
      xs = xy.map((p) => p[0]),
      ys = xy.map((p) => p[1]);
    if (!xy.length) return "<p>No samples.</p>";
    const loX = Math.min(...xs),
      hiX = Math.max(...xs),
      loY = Math.min(0, ...ys),
      hiY = Math.max(...ys);
    const X = (x) => 88 + (740 * (x - loX)) / (hiX - loX || 1),
      Y = (y) => 344 - (297 * (y - loY)) / (hiY - loY || 1);
    let body = '<g fill="var(--axis)" font-size="13">';
    const label = (x, y, s, a = "middle") =>
      '<text x="' +
      x +
      '" y="' +
      y +
      '" text-anchor="' +
      a +
      '">' +
      e(s) +
      "</text>";
    for (let i = 0; i <= 5; i++) {
      const y = 344 - (i * 297) / 5;
      body +=
        '<path d="M88 ' +
        y +
        ' H828" stroke="var(--grid)"/>' +
        label(78, y + 4, num(loY + (i * (hiY - loY)) / 5), "end") +
        label(88 + (740 * i) / 5, 370, num(loX + (i * (hiX - loX)) / 5));
    }
    body +=
      label(88, 24, c.yLabel, "start") + label(458, 401, c.xLabel) + "</g>";

    sets.forEach((s, i) => {
      const color = palette[i % palette.length];
      body +=
        '<path d="' +
        s.points
          .map(
            ([x, y], j) =>
              (j ? "L" : "M") + X(x).toFixed(2) + " " + Y(y).toFixed(2),
          )
          .join("") +
        '" fill="none" stroke="' +
        color +
        '" stroke-width="2.6"><title>' +
        e(s.label) +
        "</title></path>";
      body += s.points
        .map(
          ([x, y]) =>
            '<circle cx="' +
            X(x) +
            '" cy="' +
            Y(y) +
            '" r="' +
            (s.points.length > 40 ? 1.8 : 3.8) +
            '" fill="' +
            color +
            '"><title>' +
            e(s.label + " · " + x + " → " + y) +
            "</title></circle>",
        )
        .join("");

      body += label(
        86 + (i % 3) * 260,
        433 + Math.floor(i / 3) * 24,
        s.label,
        "start",
      ).replace("<text", '<text font-size="14" fill="' + color + '"');
    });
    const maps = sets.map((s) => new Map(s.points));
    return (
      '<div class="scroller">' +
      svg(890, 437 + 24 * Math.ceil(sets.length / 3), body, c.title) +
      "</div><details><summary>Exact samples</summary>" +
      table(
        [e(c.xLabel), ...sets.map((s) => e(s.label))],
        [...new Set(xs)]
          .sort((a, b) => a - b)
          .map((x) => [x, ...maps.map((m) => e(m.get(x) ?? "–"))]),
      ) +
      "</details>"
    );
  }
  function studies() {
    const scale = view === "Scaling",
      items = scale ? curves : simulations;
    const a = items[scale ? selectedCurve : selectedSim];
    if (!a) return panel("No studies.");
    const links = items
      .map((m, i) => button("study:" + i, m.title, m === a ? "active" : ""))
      .join("");
    const keys = [...new Set((a.rows ?? []).flatMap((r) => Object.keys(r)))];
    const result = a.id==="sim:rivals" ? '<div id="rival-study"></div>' : a.id==="sim:timeline" ? '<div id="timeline"></div>' : scale
      ? chart(a)
      : '<div class="legend">' +
        a.seeds.map((seed) => badge("Seed " + seed)).join("") +
        table(
          keys.map((k) => e(human(k))),
          a.rows.map((r) => keys.map((k) => e(r[k]))),
        ) +
        "<h3>Assumptions</h3><ul>" +
        a.assumptions.map((x) => "<li>" + e(x) + "</li>").join("") +
        "</ul>";
    return (
      '<div class="split">' +
      panel(
        "<h2>" +
          e(a.title) +
          "</h2><p>" +
          e(a.description) +
          "</p>" +
          result +
          row(nodeLink(a.system) + "<small>" + source(a.source) + "</small>"),
      ) +
      panel('<div class="stack">' + links + "</div>") +
      "</div>"
    );
  }
  // Only display comparisons whose inputs exist in this snapshot.
  function insights() {
    const cards = [];
    const study = (id) => simulations.find((s) => s.id === "sim:" + id);
    function card(title, figure, detail, question, record) {
      const sim = simulations.indexOf(study(record));
      const link =
        sim >= 0
          ? button("simulation:" + sim, "View study")
          : record === "Audit"
            ? button("view:Audit", "Review evidence")
            : nodeLink(record);
      cards.push(
        panel(
          '<div class="eyebrow">' +
            e(title) +
            "</div><h3>" +
            e(figure) +
            "</h3><p>" +
            e(detail) +
            '</p><p class="question"><strong>Playtest</strong> ' +
            e(question) +
            "</p>" +
            link,
          "insight",
        ),
      );
    }
    const plan = byId.get("recipe:bronzeAxe")?.details.production;
    if (plan?.ticks) {
      const hot = plan.steps.reduce((sum, s) => {
        const n = byId.get(s.id);
        return (
          sum +
          (["recipe:copper", "recipe:tin", "recipe:bronze"].includes(s.id)
            ? s.batches * n.details.ticks
            : 0)
        );
      }, 0);
      card(
        "Production · Bronze axe",
        Math.round((100 * hot) / plan.ticks) +
          "% of processing time at the furnace",
        "Smelting and alloying take " +
          num(hot / 20) +
          " of " +
          num(plan.ticks / 20) +
          " seconds in a sequential first batch. " +
          (plan.surplus.bronze ?? 0) +
          " bronze ingots remain. Gathering, fuel, travel and parallel work are excluded.",
        "Can a player start a second tool with the surplus without reopening the furnace menu?",
        "recipe:bronzeAxe",
      );
    }
    const hammer = study("assembly")?.rows.find(
      (r) => r.Tool === "Stone hammer",
    );
    if (hammer)
      card(
        "Crafting · Stone hammer",
        hammer["Sinew uses"] +
          " uses with sinew, " +
          hammer["Woven uses"] +
          " with woven binding",
        "A new hammer with plant cord lasts " +
          hammer["Plant uses"] +
          " uses. The first part to wear out limits the whole tool.",
        "Can players tell which part will fail first before choosing a binding?",
        "assembly",
      );
    const gather = study("gathering")?.rows.filter(
      (r) => r.Resource === "tree" && r.Completed === "Yes",
    );
    const low = gather?.find((r) => r["Start level"] === 1),
      high = gather?.find((r) => r["Start level"] === 10);
    if (low && high)
      card(
        "Gathering · Logging",
        num(high["Units dropped"] / low["Units dropped"]) +
          "× the wood per tree",
        "At levels 1 and 10 the same tree dropped " +
          low["Units dropped"] +
          " and " +
          high["Units dropped"] +
          " units in " +
          low.Ticks +
          " and " +
          high.Ticks +
          " ticks. Travel and pickup are excluded.",
        "Measure delivered wood per day with and without a cart. Does hauling become the limiting step?",
        "gathering",
      );
    const combat = study("combat"),
      flail = combat?.rows.find((r) => r.Weapon === "Flail"),
      axe = combat?.rows.find((r) => r.Weapon === "Axe");
    if (flail && axe)
      card(
        "Combat · Learning curve",
        flail["Hits at 1"] + " → " + flail["Hits at 10"] + " flail hits",
        "From rank 1 to 10 the axe needs " +
          axe["Hits at 1"] +
          " then " +
          axe["Hits at 10"] +
          " hits against the same target. This benchmark excludes misses, recovery, armor and retaliation.",
        "Compare time to defeat and damage taken. Does a new player keep the flail long enough to see its training payoff?",
        "combat",
      );
    const nights = study("night")?.rows;
    if (
      nights?.length === 2 &&
      nights[0]["Dusk score"] === nights[1]["Dusk score"]
    )
      card(
        "Night Watch · Readiness",
        "Same threat score, " +
          nights[0].Destroyed +
          " vs " +
          nights[1].Destroyed +
          " structures destroyed",
        "Both fixtures scored " +
          nights[0]["Dusk score"] +
          " at dusk. Starting health, equipment and time differ. These are two cases, not a survival rate.",
        "Hold the town, start time and intruders fixed. Vary only defender equipment, then repeat across seeds.",
        "night",
      );
    const missed = nodes.filter(
      (n) =>
        n.kind === "quest" &&
        !edges.some(
          (r) => r.to === n.id && ["starts at", "verifies"].includes(r.kind),
        ),
    );
    card(
      "Quest evidence",
      missed.length + " of " + metrics.quests + " quests need a closer look",
      "These quests have neither an opening objective in a preset nor a verified journey completion. Existing tests and browser walkthroughs may still reach them.",
      "Add an end-to-end trace for a missing link, then check the next snapshot for newly verified steps.",
      "Audit",
    );
    return (
      '<p>Observations use this snapshot. The playtest questions are design suggestions.</p><div class="insights">' +
      cards.join("") +
      "</div>"
    );
  }
  function paceReview(d) {
    if (!d?.pace?.length) return "";
    const time = (t) => (t == null ? "—" : e(num(t / 20)) + " s");
    return panel(
      "<h3>Timing changes to review</h3><p>Compared with the selected History snapshot. New or missing milestones have one blank time.</p>" +
        table(
          ["Milestone", "Earlier", "Current"],
          d.pace.map((m) => [e(m.id), time(m.before), time(m.after)]),
        ),
    );
  }
  let focusStyle = "trader",
    referenceStyle = "traditional";
  function stylesView() {
    const rows = snapshot.playstyles ?? [];
    if (!rows.length) return panel("This snapshot predates playstyle tests.");
    const reference = rows.find((r) => r.id === referenceStyle) ?? rows[0];
    const focus = rows.find((r) => r.id === focusStyle) ?? rows[0];
    const options = rows.map((r) => [r.id, r.title]);
    const earned = (r, id) => r.milestones.find((m) => m.id === id)?.ticks;
    const seconds = (t) => (t == null ? "—" : num(t / 20) + " s");
    const outcome = (r) =>
      r.stop
        ? badge("Stalled", "warning")
        : r.status === "reached"
          ? badge("Reached")
          : badge("Review", "warning");
    const completed = rows.filter(
      (r) => r.scope !== "probe" && r.status === "reached",
    );
    const shared = completed.length
      ? completed[0].milestones.filter((m) =>
          completed.every((r) => earned(r, m.id) != null),
        )
      : [];
    const all = new Set(
      completed.flatMap((r) => r.milestones.map((m) => m.id)),
    );
    const styleCard = (r) =>
      panel(
        row(
          badge(
            r.scope === "probe" ? "Stress test" : human(r.scope),
            "observed",
          ) + outcome(r),
        ) +
          "<h3>" +
          e(r.title) +
          "</h3><p>" +
          e(r.intent) +
          "</p>" +
          (r.stop ? '<p class="style-stop">' + e(r.stop) + "</p>" : "") +
          "<ul>" +
          r.goals
            .map(
              (g) => "<li>" + (g.met ? "✓ " : "Open · ") + e(g.label) + "</li>",
            )
            .join("") +
          "</ul><p class='question'>" +
          e(r.question) +
          "</p>",
        "insight",
      );
    const checkpoint = (id) => {
      const a = earned(reference, id),
        b = earned(focus, id);
      return [
        nodeLink("quest:" + id),
        seconds(a),
        seconds(b),
        a == null || b == null ? "—" : (b > a ? "+" : "") + seconds(b - a),
      ];
    };
    const keys = [
      ...new Set(
        [...reference.milestones, ...focus.milestones].map((m) => m.id),
      ),
    ];
    const headings = [
      "Quest",
      e(reference.title),
      e(focus.title),
      "Difference",
    ];
    const max = Math.max(...rows.map((r) => earned(r, "bronzeGear") ?? 0), 1);
    const distinct = keys.filter(
      (id) => (earned(focus, id) == null) !== (earned(reference, id) == null),
    );
    const skillKeys = Object.keys(reference.skills).filter(
      (k) => reference.skills[k] || focus.skills[k],
    );
    return (
      panel(
        '<div class="eyebrow">Fresh solo · Seed ' +
          e(reference.seed) +
          "</div><h3>Different choices on the way to bronze</h3>" +
          "<p>Each run starts from scratch. All follow the same opening through Fern’s basket. Only Traditional continues into the seven-day town test in Health. A stalled strategy may have another way forward.</p>" +
          table(
            [
              "Route",
              "Result",
              "Bronze quest",
              "Quests",
              "Raids repelled",
              "Willowmere",
              "Briar Glen",
            ],
            rows.map((r) => [
              button(
                "profile:" + r.id,
                r.title,
                r.id === focus.id ? "primary" : "link",
              ) + (r.scope === "probe" ? "<br><small>Stress test</small>" : ""),
              outcome(r),
              seconds(earned(r, "bronzeGear")) +
                '<span class="bar" style="width:' +
                Math.round((75 * (earned(r, "bronzeGear") ?? 0)) / max) +
                'px"></span>',
              r.milestones.length,
              r.raids,
              ...r.relations,
            ]),
          ) +
          "<p><strong>" +
          shared.length +
          " of " +
          all.size +
          " distinct earned quests</strong> were common to all " +
          completed.length +
          " successful routes. Shared steps can reflect the scripted choices. They do not prove those quests are mandatory.</p>",
      ) +
      '<div id="style-focus" class="row"><strong>Compare</strong>' +
      select("style-reference", "Reference route", options, reference.id) +
      " with " +
      select("style-focus-id", "Comparison route", options, focus.id) +
      "</div>" +
      '<div class="insights">' +
      styleCard(reference) +
      styleCard(focus) +
      "</div>" +
      panel(
        "<h3>Milestone timing</h3><p>Time from a fresh start. Positive differences mean the second route took longer. A dash means the quest was never earned on that route.</p>" +
          table(
            headings,
            keys
              .filter((k) =>
                [
                  "basketGift",
                  "explore",
                  "bench",
                  "reed",
                  "patrol",
                  "furnace",
                  "firstCopper",
                  "firstBronze",
                  "bronzeGear",
                ].includes(k),
              )
              .map(checkpoint),
          ) +
          "<details><summary>All earned milestones · " +
          keys.length +
          "</summary>" +
          table(headings, keys.map(checkpoint)) +
          "</details>" +
          (distinct.length
            ? "<p>Earned on only one route · " +
              distinct.map((k) => nodeLink("quest:" + k)).join(" · ") +
              "</p>"
            : "<p>Both routes earned the same set of quests.</p>"),
      ) +
      panel(
        "<h3>Where each run ended</h3><p>These observations come from the end of each script, before any unattended trial. A stopped script can have much less time to accumulate resources.</p>" +
          table(
            ["Measure", e(reference.title), e(focus.title)],
            [
              ["Script time", (r) => seconds(r.elapsed)],
              ["Gold", (r) => r.gold],
              ["Stored food", (r) => r.food],
              ["Health points", (r) => r.hp],
              ["Residents", (r) => r.residents],
              ["Regions", (r) => r.regions.length],
              ["Building plans", (r) => r.plans.length],
              ...skillKeys.map((k) => [human(k) + " XP", (r) => r.skills[k]]),
            ].map(([k, get]) => [e(k), e(get(reference)), e(get(focus))]),
          ),
      ) +
      "<h3>Playstyles to design</h3><div class='insights'>" +
      (snapshot.proposals ?? [])
        .map((s) =>
          panel(
            badge("Proposed · no simulation", "observed") +
              "<h3>" +
              e(s.title) +
              "</h3><p>" +
              e(s.goal) +
              "</p><p>" +
              e(s.needs) +
              "</p>" +
              row(s.systems.map((k) => nodeLink("system:" + k)).join("")),
            "insight",
          ),
        )
        .join("") +
      "</div>"
    );
  }
  function healthView() {
    const h = snapshot.health;
    if (!h) return panel("This snapshot predates the health checks.");
    const { checks, milestones, supply } = h;
    const campaign = checks.filter((c) => c.id.startsWith("campaign-"));
    const recovery = checks.filter((c) => c.id.startsWith("recovery-"));
    const route = milestones.filter((m) => !m.id.startsWith("recovery-"));
    const state = campaign.some((c) => c.status === "fail")
      ? "fail"
      : campaign.every((c) => c.status === "pass")
        ? "pass"
        : "unknown";
    const pill = (status) =>
      badge(
        human(status),
        { fail: "error", review: "warning", unknown: "observed" }[status] || "",
      );
    const cards = (rows) =>
      '<div class="insights">' +
      rows
        .map((c) =>
          panel(
            row(pill(c.status) + "<strong>" + e(c.title) + "</strong>") +
              "<p>" +
              e(c.detail) +
              "</p>",
            "health-card",
          ),
        )
        .join("") +
      "</div>";
    const gaps = route.map((m, i) => m.ticks - (route[i - 1]?.ticks ?? 0));
    const max = Math.max(...gaps, 1);
    const title = {
      fail: "Campaign goal blocked",
      pass: "Campaign goals verified",
      unknown: "Campaign verification incomplete",
    }[state];
    return (
      panel(
        row(pill(state) + "<h3>" + title + "</h3>") +
          "<p>One continuous solo run on seed " +
          e(h.seed) +
          ". Next objective · " +
          e(h.next) +
          ". A failed rule or route needs attention. Unknown goals have no complete trace yet. Separate presets cannot satisfy campaign goals.</p>" +
          stats([
            ["Quests earned", route.length + " / " + metrics.quests],
            [
              "Goals passed",
              campaign.filter((c) => c.status === "pass").length +
                " / " +
                campaign.length,
            ],
            [
              "Recovery cases passed",
              recovery.filter((c) => c.status === "pass").length +
                " / " +
                recovery.length,
            ],
            ["Timing changes", diff?.pace?.length ?? 0],
          ]) +
          row(
            button("view:Experiment", "Try a recipe change", "primary") +
              button("view:History", "Compare snapshots"),
          ),
      ) +
      paceReview(diff) +
      (diff && (diff.changedCurves.length || diff.changedSimulations.length)
        ? panel(
            "<h3>Balance changes to review</h3><p>" +
              e(
                [...diff.changedCurves, ...diff.changedSimulations].join(" · "),
              ) +
              "</p>" +
              button("view:Scaling", "Inspect scaling") +
              button("view:Simulations", "Inspect studies"),
          )
        : "") +
      cards(campaign.filter((c) => c.status === "fail")) +
      panel(
        "<h3>Progression from a fresh start</h3><p>Elapsed game time and the gap since the previous quest. Commands run without player thinking time. A gap includes movement and any other activities. Changes are flagged for review until pacing targets are set.</p>" +
          table(
            ["Quest", "Elapsed", "Gap", "Relative gap"],
            route.map((m, i) => [
              nodeLink("quest:" + m.id),
              num(m.ticks / 20) + " s",
              num(gaps[i] / 20) + " s",
              '<div class="pace-track"><div style="width:' +
                (100 * gaps[i]) / max +
                '%"></div></div>',
            ]),
          ),
      ) +
      cards(campaign.filter((c) => c.status !== "fail")) +
      (h.shortages
        ? panel(
            "<h3>Where a new player runs short</h3><p>A strict walk along the main route with real costs, unlocks and tool wear. It skips travel, so grass that would have regrown in ordinary play still counts as missing. A game day is 30 minutes.</p>" +
              table(
                ["Gear route", "Step", "Short", "Way out"],
                h.shortages.flatMap((r) =>
                  r.stopped
                    ? [[e(r.title), badge("Dead end", "error"), "", e(r.stopped)]]
                    : r.delays.length
                      ? r.delays.map((d) => [
                          e(r.title),
                          e(human(d.step)),
                          e(d.short) + " " + (d.item === "gold" ? "gold" : nodeLink("material:" + d.item)),
                          e(
                            [
                              d.relief && "Free daily supplies",
                              d.wait && "Wait up to " + d.wait + (d.wait === 1 ? " day" : " days"),
                              d.gold && "Buy for " + d.gold + " gold",
                            ]
                              .filter(Boolean)
                              .join(" or ") || "Sell wood",
                          ),
                        ])
                      : [[e(r.title), "Never short", "", ""]],
                ),
              ),
          )
        : "") +
      panel(
        "<h3>" +
          h.town.daily.length +
          " days without player actions</h3><p>Compare the fresh settlement with an established town, once left undefended and once with militia, a wall and fires. Stores that drop to nothing overnight were buried by an attack, not eaten. Meals count increases in resident hunger meters. Each day covers 36,000 simulation ticks.</p>" +
          table(
            [
              "Start",
              "Day",
              "Opening food",
              "Food after day",
              "Meals",
              "Net stock",
              "Fallen at day end",
            ],
            [
              ["Fresh", h.freshTown],
              ["Undefended town", h.town],
              ["Staffed and defended", h.preparedTown],
            ].flatMap(([name, t]) =>
              t
                ? t.daily.map((day, i) => {
                    const start = i ? t.daily[i - 1].food : t.start;
                    return [
                      name,
                      day.day,
                      start,
                      day.food,
                      day.meals,
                      day.food - start,
                      day.fallen ?? "—",
                    ];
                  })
                : [],
            ),
          ) +
          (h.town.daily[0].breaks === undefined
            ? ""
            : "<h4>Maintenance</h4><p>Track active resident tools and repairs to buildings and walls. Replacements count a working tool of the same type issued after breakage. Zero replacements without a break leave that behavior untested.</p>" +
              table(
                [
                  "Start",
                  "Day",
                  "Tools broken",
                  "Replaced",
                  "Tool repairs",
                  "Structure repairs",
                ],
                [
                  ["Fresh", h.freshTown],
                  ["Undefended town", h.town],
              ["Staffed and defended", h.preparedTown],
                ].flatMap(([name, t]) =>
                  t
                    ? t.daily.map((d) => [
                        name,
                        d.day,
                        d.breaks,
                        d.replacements,
                        d.toolRepairs,
                        d.buildingRepairs,
                      ])
                    : [],
                ),
              )) +
          [
            ["Fresh", h.freshTown],
            ["Undefended town", h.town],
              ["Staffed and defended", h.preparedTown],
          ]
            .map(([label, t]) =>
              t?.events?.length
                ? "<h4>" +
                  label +
                  " · buildings destroyed</h4><p>Pending food is held outside usable storage until space returns.</p>" +
                  table(
                    [
                      "World tick",
                      "Building",
                      "Available before",
                      "Available after",
                      "Pending food",
                    ],
                    t.events.map((r) => [
                      r.tick,
                      e(human(r.kind)),
                      r.before,
                      r.after,
                      r.pending,
                    ]),
                  )
                : "",
            )
            .join(""),
      ) +
      (checks.some((c) => c.id === "delegator")
        ? "<h3>Character control and rescue</h3>" +
          cards(
            checks.filter(
              (c) => c.id === "delegator" || c.id.startsWith("control-"),
            ),
          )
        : "") +
      (social ? "<h3>Relationships and reputation</h3>" +
        link("social/relationships/0", "Explore the social simulation") +
        cards(checks.filter(c => c.id.startsWith("social-"))) : "") +
      "<h3>Supply and coverage</h3>" +
      cards(
        checks.filter(
          (c) =>
            !c.id.startsWith("campaign-") &&
            !c.id.startsWith("recovery-") &&
            !c.id.startsWith("fixture-") &&
            !c.id.startsWith("social-") &&
            c.id !== "delegator" &&
            !c.id.startsWith("control-"),
        ),
      ) +
      panel(
        "<h3>What depends on each raw material?</h3><p>Remove one external supply at a time. Expand a material to see which products lose all mapped production routes. These counts measure dependency, not geographic availability.</p>" +
          supply.exposure
            .map(
              (r) =>
                "<details><summary>" +
                e(human(r.key)) +
                " · " +
                r.affected.length +
                " affected</summary><p>" +
                r.affected.map((id) => nodeLink(id)).join(" · ") +
                "</p></details>",
            )
            .join(""),
      ) +
      "<h3>Separate town studies</h3>" +
      cards(checks.filter((c) => c.id.startsWith("fixture-"))) +
      "<h3>Recovery after ordinary mistakes</h3>" +
      cards(recovery)
    );
  }
  function depth() {
    const keys = [
      "progression",
      "choices",
      "dependencies",
      "scaling",
      "quests",
      "verified",
      "presets",
      "tests",
      "walkthroughs",
    ];
    const val = (n, k) => n.depth?.[k] ?? n.coverage?.[k] ?? 0;
    const data = systems.slice().sort((a, b) => val(b, sort) - val(a, sort));
    const largest = keys.map((k) => Math.max(1, ...data.map((n) => val(n, k))));
    return panel(
      "<h3>System depth and coverage</h3><p>Sort by column. Each bar compares raw counts within that column. Progression counts quest milestones, choices count catalog options, dependencies count annotated upstream systems and scaling counts audited functions. These measures do not assess game quality.</p>" +
        table(
          [
            "System",
            ...keys.map((k) =>
              button("sort:" + k, human(k) + (k === sort ? " ↓" : "")),
            ),
          ],
          data.map((n) => [
            nodeLink(n.id),
            ...keys.map(
              (k, i) =>
                val(n, k) +
                '<span class="bar" style="width:' +
                Math.round((42 * val(n, k)) / largest[i]) +
                'px"></span>',
            ),
          ]),
        ) +
        "<p>Coverage counts distinct quests seen at preset start, quests earned in verified journeys, linked presets, test files and browser walkthrough files. A linked test may cover only one path. No link means evidence is missing.</p>",
    );
  }
  function diffView() {
    const d = diff;
    const intro = panel(
      '<h3>Compare snapshots</h3><p>Choose an earlier atlas JSON file. Comparisons run entirely in this browser.</p><input type="file" id="previous" accept=".json,application/json"><p id="status"></p>',
    );
    if (!d) return intro;
    return (
      intro +
      paceReview(d) +
      panel(
        "<small>" +
          e(String(d.from).slice(0, 12)) +
          " → " +
          e(String(d.to).slice(0, 12)) +
          "</small>" +
          stats([
            ["Added", d.added.length],
            ["Removed", d.removed.length],
            ["Changed", d.changed.length],
            ["New links", d.addedEdges],
            ["Removed links", d.removedEdges],
          ]) +
          dl(
            Object.fromEntries(
              Object.entries(d.metrics).filter(([, n]) => n !== 0),
            ),
          ) +
          [
            "added",
            "removed",
            "changed",
            "changedCurves",
            "changedSimulations",
            "changedChecks",
            "changedPlaystyles",
            "changedClaims",
          ]
            .map(
              (k) =>
                "<details><summary>" +
                human(k) +
                " · " +
                d[k].length +
                "</summary><ul>" +
                d[k].map((id) => "<li>" + nodeLink(id) + "</li>").join("") +
                "</ul></details>",
            )
            .join(""),
      )
    );
  }
  function compare(old) {
    const next = snapshot;
    if (old.schemaVersion !== next.schemaVersion || old.name !== next.name)
      throw Error();
    const canonical = (obj) =>
      JSON.stringify(obj, (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(
              Object.keys(v)
                .sort()
                .map((k) => [k, v[k]]),
            )
          : v,
      );
    const index = (list) => new Map(list.map((n) => [n.id, canonical(n)]));
    function changes(a, b) {
      const x = index(a),
        y = index(b);
      return [...new Set([...x.keys(), ...y.keys()])]
        .filter((k) => x.get(k) !== y.get(k))
        .sort();
    }
    const a = index(old.nodes),
      b = index(next.nodes);
    const subtract = (x, y) => [...x.keys()].filter((k) => !y.has(k));
    const hashes = (arr) =>
      new Set(
        arr.map(({ from, to, kind, evidence }) =>
          canonical([from, to, kind, evidence]),
        ),
      );
    const before = hashes(old.edges),
      after = hashes(next.edges);
    return {
      from: old.sourceHash,
      to: next.sourceHash,
      added: subtract(b, a).sort(),
      removed: subtract(a, b).sort(),
      changed: changes(old.nodes, next.nodes).filter(
        (k) => a.has(k) && b.has(k),
      ),
      pace: paceChanges(old, next),
      changedChecks: changes(
        old.health?.checks ?? [],
        next.health?.checks ?? [],
      ),
      changedPlaystyles: changes(old.playstyles ?? [], next.playstyles ?? []),
      changedClaims:
        old.claims && next.claims ? changes(old.claims, next.claims) : [],
      changedCurves: changes(old.curves, next.curves),
      changedSimulations: changes(old.simulations, next.simulations),
      addedEdges: subtract(after, before).length,
      removedEdges: subtract(before, after).length,
      metrics: Object.fromEntries(
        [...new Set([...Object.keys(metrics), ...Object.keys(old.metrics)])]
          .sort()
          .map((k) => [k, (metrics[k] ?? 0) - (old.metrics[k] ?? 0)]),
      ),
    };
  }
  function audit() {
    const records = findings.filter((f) => !kind || kind === f.level);
    const obs = snapshot.observations ?? [];
    return (
      panel(
        "<h3>Review queue · " +
          records.length +
          "</h3><p>Review missing links before treating them as gameplay gaps. Declared links come from code definitions, observed links from simulations, inferred links from static analysis and annotated links from design mappings. Check the source for the scope of any verified assertion.</p>" +
          slice("findings", records, (r) =>
            table(
              ["Level", "Record", "Finding"],
              r.map((f) => [
                badge(f.level, f.level),
                nodeLink(f.node),
                '<div class="wrap">' + e(f.message) + "</div>",
              ]),
            ),
          ) +
          "<details><summary>All snapshot counts</summary>" +
          dl(metrics) +
          "</details>",
      ) +
      panel(
        "<h3>Verified playthroughs</h3><p>Each journey checks newly earned quest IDs in a fresh preset. Times count simulation ticks at 20 ticks per second.</p>" +
          table(
            ["Start", "Ticks", "Earned quests"],
            (snapshot.journeys ?? []).map((j) => [
              nodeLink("preset:" + j.preset),
              e(j.ticks),
              '<div class="wrap">' +
                j.quests.map((q) => nodeLink("quest:" + q)).join(" · ") +
                "</div>",
            ]),
          ),
      ) +
      (obs.length
        ? panel(
            "<h3>Local observations</h3>" +
              table(
                ["Record", "Attempts", "Completions", "Interruptions"],
                obs.map((o) => [
                  nodeLink(o.id),
                  e(o.attempts),
                  e(o.completions),
                  e(o.interruptions),
                ]),
              ),
          )
        : "")
    );
  }
  function catalog() {
    const filtered = nodes.filter(
      (n) =>
        (!group || n.group === group) &&
        (!kind || n.kind === kind) &&
        (!query ||
          [n.label, n.id, n.description, n.source]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase())),
    );
    return panel(
      "<h3>" +
        filtered.length +
        " matching records</h3>" +
        slice("catalog", filtered, cards, 32),
    );
  }
  const pendingSections = new Map();
  function neededSections() {
    if (view === "Health") return ["health"];
    if (view !== "Simulations") return [];
    const id = simulations[selectedSim].id;
    if (id === "sim:rivals") return ["rivalStudy"];
    return id === "sim:timeline" ? ["health", "automatic"] : [];
  }
  function loadSection(key) {
    if (!pendingSections.has(key)) {
      const request = fetch(snapshot.sections[key], {mode:"same-origin", redirect:"error"})
        .then(response => {
          if (!response.ok) throw Error("Section unavailable");
          return response.json();
        }).then(value => { snapshot[key] = value; })
        .finally(() => pendingSections.delete(key));
      pendingSections.set(key, request);
    }
    return pendingSections.get(key);
  }
  let revision = 0;
  function render(track = true) {
    const current = ++revision;
    if (track) drawn = { y: scrollY, pages: drawn.pages };
    $("#build").textContent =
      "v" + snapshot.version + " / " + snapshot.sourceHash.slice(0, 10);
    const tab = (k) => button("view:" + k, k, k === view ? "active" : "");
    $("#views").innerHTML = views.map(tab).join("") +
      Object.entries(menus).map(([name, list]) =>
        '<details class="menu"><summary class="' + (list.includes(view) ? "active" : "") + '">' +
        e(name) + (list.includes(view) ? " · " + e(view) : "") + "</summary><div>" + list.map(tab).join("") + "</div></details>").join("");
    $("#tools").innerHTML =
      trailOf(address()) +
      "<h2>" +
      ({
        Map: "Mechanics map",
        Audit: "Reconciliation",
        Depth: "Depth profile",
      }[view] ?? view) +
      "</h2>" +
      (view === "Map"
        ? button("all", "Overview") + button("search", "Search records")
        : "") +
      (view === "Map" || view === "Scaling"
        ? button("export", "Export SVG", "primary")
        : "") +
      (view === "Catalog"
        ? '<input type="search" id="query" aria-label="Search records" placeholder="Search records or files…" value="' +
          e(query) +
          '">' +
          choices(
            "group",
            "All systems",
            nodes.map((n) => n.group),
            group,
          ) +
          choices(
            "kind",
            "All types",
            nodes.map((n) => n.kind),
            kind,
          ) +
          button("reset", "Reset")
        : "") +
      (view === "Sources" ? sourcesView.tools() : "") +
      (view === "Audit"
        ? choices(
            "kind",
            "All levels",
            findings.map((n) => n.level),
            kind,
          )
        : "");
    const missing = neededSections().filter(key => snapshot.sections?.[key] && !snapshot[key]);
    if (missing.length) {
      const output = $("#output");
      output.innerHTML = '<p role="status">Loading study…</p>';
      if (track) sync();
      Promise.all(missing.map(loadSection)).then(() => {
        if (revision === current) render(false);
      }, () => {
        if (revision !== current) return;
        output.innerHTML = '<p role="alert">Study unavailable. Reopen the Atlas if it has updated.</p><button>Retry</button>';
        output.querySelector("button").onclick = () => render(false);
      });
      return;
    }
    $("#output").innerHTML =
      view === "Quests"
        ? quests.view(stop, chosen)
        : view === "Map"
        ? stats([
            ["Systems", systems.length],
            ["Records", nodes.length],
            ["Relationships", edges.length],
            ["Curves", curves.length],
            ["Simulations", simulations.length],
            ["Findings", findings.length],
          ]) + diagram()
        : view === "Social" ? social.view()
        : view === "Playstyles"
          ? stylesView()
          : view === "Health"
            ? healthView()
            : view === "Experiment"
              ? ""
              : view === "Insights"
                ? insights()
                : view === "Depth"
                  ? depth()
                  : view === "Sources"
                    ? sourcesView.view()
                  : view === "Catalog"
                    ? catalog()
                    : view === "History"
                      ? diffView()
                      : view === "Audit"
                        ? audit()
                        : studies();
    rivals.mount($("#rival-study"));
    if ($("#timeline")) timeline.mount($("#timeline"));
    if (view === "Experiment")
      globalThis.amberExperiment.mount($("#output"), snapshot);
    globalThis.amberDiagrams($("#output"), address(),selected.id);
    document.title = (view === "Map" ? selected.label : crumbs(address()).at(-1)[1]) + " · Amberstory Atlas";
    if (track) sync();
    desk?.moved();
    drawn = { y: scrollY, pages: { ...pages } };
  }
  function download() {
    const image = $("#output svg")?.cloneNode(true);
    if (!image) return;
    image.removeAttribute("style");
    const desc = document.createElementNS(image.namespaceURI, "desc");
    desc.textContent =
      "Amberstory Mechanics Atlas · Artwork © ZacxDev, CC BY 4.0 · https://github.com/ZacxDev/Amberstory · https://creativecommons.org/licenses/by/4.0/";
    image.prepend(desc);
    const colors = getComputedStyle(document.documentElement);
    for (const el of image.querySelectorAll("[stroke], [fill]")) {
      for (const attr of ["fill", "stroke"]) {
        const key = /^var\((--[a-z0-9-]+)\)$/.exec(
          el.getAttribute(attr) ?? "",
        )?.[1];
        if (key) el.setAttribute(attr, colors.getPropertyValue(key).trim());
      }
    }
    const bg = document.createElementNS(image.namespaceURI, "rect");
    bg.setAttribute("width", "100%");
    bg.setAttribute("height", "100%");
    bg.setAttribute("fill", colors.getPropertyValue("--paper").trim());
    image.prepend(bg);
    image.setAttribute("font-family", "sans-serif");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(image)], {
        type: "image/svg+xml",
      }),
    );
    link.download =
      "amberstory-" +
      (view === "Map" ? selected.id : curves[selectedCurve].id).replace(
        /[^a-z0-9-]/gi,
        "-",
      ) +
      ".svg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const plainClick = (evt) => !(evt.ctrlKey || evt.metaKey || evt.shiftKey || evt.altKey || evt.button);
  document.addEventListener("click", (evt) => {
    for (const box of document.querySelectorAll(".menu[open]"))
      if (!box.contains(evt.target)) box.open = false;
    const inside = evt.target.closest('a[href^="#/"]');
    if (inside && plainClick(evt)) {
      evt.preventDefault();
      return follow(inside.getAttribute("href").slice(2));
    }
    const action = evt.target.closest("[data-id],[data-action]");
    if (!action || action.disabled) return;
    const id = action.dataset.id;
    const [command, arg] = (action.dataset.action || "").split(":");
    if (command === "export") return download();
    if (command === "next" || command === "prev")
      pages[arg] += command === "next" ? 1 : -1;
    else {
      pages = {};
      if (id) {
        if (view !== "Map") origin = ["Quests", "Sources", "Catalog"].includes(view) ? address() : "";
        selected = byId.get(id);
        view = "Map";
        evidence = "";
      }
      if (command === "all") {
        selected = byId.get("system:crafting") ?? systems[0];
        evidence = origin = "";
      }
      if (
        command === "view" ||
        command === "catalog" ||
        command === "search" ||
        command === "reset"
      ) {
        view = arg ?? "Catalog";
        origin = "";
        if (view === "Sources") sourcesView.apply([], new URLSearchParams());
        if (view === "Social") social.apply([]);
        query = "";
        group = command === "catalog" ? selected.group : "";
        kind = "";
      }
      if (command === "profile") {
        focusStyle = arg;
        if (referenceStyle === arg)
          referenceStyle =
            snapshot.playstyles.find((r) => r.id !== arg)?.id ?? arg;
        render();
        $("#style-focus").scrollIntoView({ block: "center" });
        return;
      }
      if (command === "sort") sort = arg;
      if (command === "curve") {
        view = "Scaling";
        selectedCurve = Number(arg);
      }
      if (command === "simulation") {
        view = "Simulations";
        selectedSim = Number(arg);
      }
      if (command === "study") {
        if (view === "Scaling") selectedCurve = Number(arg);
        else selectedSim = Number(arg);
      }
    }
    render();
    if (command === "search") $("#query").focus();
    if (
      id ||
      command === "view" ||
      command === "catalog" ||
      command === "study" ||
      command === "curve" ||
      command === "simulation" ||
      command === "all"
    )
      window.scrollTo(0, 0);
  });
  document.addEventListener("keydown", (evt) => {
    const menu = $(".menu[open]");
    if (evt.key === "Escape" && menu) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
    // Arrow keys walk the quest line.
    const way = { ArrowLeft: -1, ArrowRight: 1 }[evt.key];
    if (way && view === "Quests" && plainClick(evt) && !evt.target.closest("input,select,textarea,details[open].menu")) {
      const next = quests.stops[quests.byStop.get(stop).n - 1 + way];
      if (next) {
        evt.preventDefault();
        follow(quests.at(next));
      }
    }
    if (
      evt.target.matches("svg [data-id]") &&
      ["Enter", " "].includes(evt.key)
    ) {
      evt.preventDefault();
      evt.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }
  });
  document.addEventListener("change", async (evt) => {
    const input = evt.target;
    if (input.id === "style-reference" || input.id === "style-focus-id") {
      if (input.id === "style-reference") referenceStyle = input.value;
      else focusStyle = input.value;
      render();
      $("#" + input.id).focus({ preventScroll: true });
      return;
    }
    if (input.id === "previous") {
      try {
        diff = compare(JSON.parse(await input.files[0].text()));
        render();
      } catch {
        $("#status").textContent =
          "Choose a valid Amberstory atlas snapshot of the same schema version.";
      }
      return;
    }
    if (input.id === "kind") kind = input.value;
    else if (input.id === "group") group = input.value;
    else if (input.id === "evidence") evidence = input.value;
    else return;
    pages = {};
    render();
  });
  document.addEventListener("input", (evt) => {
    if (evt.target.id === "query") {
      query = evt.target.value;
      pages = {};
      $("#output").innerHTML = catalog();
      sync(false);
    }
  });
  // Back, forward and typed addresses.
  addEventListener("popstate", (evt) => {
    pages = { ...evt.state?.pages };
    open(currentHash());
    render(false);
    sync(false);
    window.scrollTo(0, evt.state?.y ?? 0);
  });
  addEventListener("pagehide", () => history.replaceState({ y: scrollY, pages: { ...pages } }, ""));
  history.scrollRestoration = "manual";
  pages = { ...history.state?.pages };
  open(currentHash());
  render(false);
  sync(false);
  window.scrollTo(0, history.state?.y ?? 0);
})();
