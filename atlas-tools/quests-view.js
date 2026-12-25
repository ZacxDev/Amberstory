"use strict";
// The Quests tab. The main route as a trail of stops. Each stop shows its goals,
// what it introduces and, for the thing chosen, how it is made and what it leads to.
globalThis.amberQuests = (snapshot, ui) => {
  const { e, badge, panel, row, nodeLink, link, claimCards } = ui;
  const trip = snapshot.claimJourney;
  // Older snapshots have no stops with goals and pictures.
  if (!trip?.pictures) return null;
  const byId = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const stops = trip.stops.map((s, i) => ({ ...s, n: i + 1 }));
  const byStop = new Map(stops.map((s) => [s.id, s]));
  const met = new Map(stops.flatMap((s) => s.records.map((id) => [id, s])));
  const from = Map.groupBy(snapshot.edges, (a) => a.from);
  const to = Map.groupBy(snapshot.edges, (a) => a.to);
  const kindOf = (id) => id.split(":")[0];
  const label = (id) => byId.get(id)?.label.replace(/ · .*/, "") ?? id;
  const img = (name, size = 44) =>
    name && pictures[name]
      ? '<img alt="" width="' + size + '" height="' + size + '" src="' + pictures[name] + '">'
      : '<i class="blank" aria-hidden="true"></i>';
  // Boring descriptions that only repeat the kind of record.
  const plain = /^(Inventory material|Equipment|Field satchel good|Town armory|Light coverage and fuel|Hand crafting|Renewable resource|Socket modifier|Path rates|At .*)$/;
  const kinds = {
    material: "Material", item: "Tool or gear", kit: "Tool or gear", recipe: "Tool or gear", plan: "Building",
    enemy: "Creature", good: "Regional good", project: "Project", furnishing: "Furnishing", lighting: "Light",
    surface: "Path", gem: "Gem",
  };
  // A recipe stands for what it makes. Only gear without a record of its own is
  // shown as a recipe.
  const makes = (id) => {
    const out = (from.get(id) ?? []).find((a) => a.kind === "produces");
    return out?.to;
  };
  const thing = (id) => {
    if (kindOf(id) !== "recipe") return id;
    const out = makes(id);
    return out && (kindOf(out) === "material" || /^recipe:(assemble|field)/.test(id)) ? out : id;
  };
  const gathered = (id) => (to.get(id) ?? []).filter((a) => a.kind === "yields");

  const sorted = (list) => [...new Set(list)].sort((a, b) => label(a).localeCompare(label(b)));
  const groupsOf = new Map();
  function groups(s) {
    if (groupsOf.has(s.id)) return groupsOf.get(s.id);
    const of = (...ks) => s.records.filter((id) => ks.includes(kindOf(id)));
    const materials = of("material");
    const parts = {
      main: [
        ["Build", s.builds.filter((id) => s.records.includes(id))],
        ["Tools and gear", sorted([...of("item", "kit"), ...of("recipe").filter((id) => thing(id) === id)])],
        ["Gather", sorted(materials.filter((id) => gathered(id).length))],
        ["Make", sorted(materials.filter((id) => !gathered(id).length))],
      ],
      also: [
        ["Optional buildings", sorted(of("plan").filter((id) => !s.builds.includes(id)))],
        ["Rooms, lights and paths", sorted(of("furnishing", "lighting", "surface", "gem"))],
        ["Regional goods and projects", sorted(of("good", "project"))],
        ["Creatures", sorted(of("enemy"))],
      ],
    };
    for (const k of ["main", "also"]) parts[k] = parts[k].filter(([, ids]) => ids.length);
    groupsOf.set(s.id, parts);
    return parts;
  }
  const first = (s) => groups(s).main[0]?.[1][0] ?? groups(s).also[0]?.[1][0] ?? "";
  const at = (s, id) => "quests/" + s.id + (id ? "/" + id : "");
  // Always goes to the stop where the thing is introduced.
  const jump = (id, text = label(id)) => {
    const s = met.get(id);
    return s && kinds[kindOf(id)]
      ? link(at(s, id), '<span class="stop-number">' + s.n + "</span>" + e(text), "chip", "Stop " + s.n + ", " + s.title)
      : nodeLink(id);
  };

  function trail(now) {
    const parts = [];
    for (const s of stops) {
      if (parts.at(-1)?.[0].part !== s.part) parts.push([]);
      parts.at(-1).push(s);
    }
    return '<nav class="trail panel" aria-label="Quest stops">' + parts.map((part) =>
      '<section><h3>' + e(part[0].part) + "</h3><ol>" + part.map((s) =>
        "<li>" + link(at(s), img(s.picture, 40) + "<span><b>" + s.n + "</b> " + e(s.title) + "</span>",
          s === now ? "stop-dot here" : s.n < now.n ? "stop-dot past" : "stop-dot", undefined, s === now ? "step" : "") + "</li>").join("") +
      "</ol></section>").join("") + "</nav>";
  }
  const tile = (s, id, chosen) =>
    link(at(s, id), img(trip.pictures[id]) + "<span>" + e(label(id)) + "</span>", "tile" + (id === chosen ? " here" : ""), undefined, id === chosen ? "true" : "");

  function amounts(cost) {
    return Object.entries(cost).map(([k, n]) => jump("material:" + k, label("material:" + k) + " × " + n)).join(" ");
  }
  const seconds = (ticks) => (ticks ? " · " + Math.round(ticks / 2) / 10 + " s" : "");
  function recipe(id) {
    const n = byId.get(id), d = n.details, host = (to.get(id) ?? []).find((a) => a.kind === "hosts")?.from;
    const cost = d.cost ?? {};
    const cord = /assemble/.test(id) ? n.label.split(" · ")[1] : "";
    return "<li>" + (cord ? e("With " + cord.toLowerCase()) + " · " : "") + amounts(cost) +
      '<small class="where">' + (host ? "at " + (kindOf(host) === "plan" ? jump(host) : e(label(host))) : "by hand") +
      (d.level > 1 ? " · Tier " + e(d.level) : "") + e(seconds(d.ticks)) + "</small></li>";
  }
  function origin(id) {
    const n = byId.get(id), kind = kindOf(id), d = n.details ?? {};
    const wild = gathered(id).map((a) => label(a.from));
    const recipes = kind === "recipe" ? [id] : (to.get(id) ?? []).filter((a) => a.kind === "produces").map((a) => a.from);
    const out = [];
    if (wild.length) out.push("<li>Gather from " + e([...new Set(wild)].join(", ").toLowerCase()) + "</li>");
    if (kind === "plan") for (const step of d.steps ?? []) out.push("<li>" + amounts(step.cost ?? {}) + "</li>");
    else if (kind === "kit") out.push(recipe(id));
    else if (kind === "project") out.push("<li>" + d.inputs.map((g) => jump("good:" + g)).join(" ") + "</li>");
    else if (d.cost && kind !== "recipe") out.push("<li>" + amounts(d.cost) + "</li>");
    for (const r of recipes) out.push(recipe(r));
    const zones = kind === "enemy" ? [...new Set((d.dens ?? []).map((s) => s.zone))] : [];
    if (zones.length) out.push("<li>Lives in " + e(zones.map((z) => label("region:" + z)).join(", ")) + "</li>");
    const offers = (to.get(id) ?? []).filter((a) => a.kind === "offers").map((a) => label(a.from));
    if (offers.length) out.push("<li>Found in " + e(offers.join(", ")) + "</li>");
    if (!out.length) return "";
    const many = out.length > 4;
    return "<h4>" + (kind === "plan" ? "What it takes" : "How you get it") + '</h4><ul class="ways">' + out.slice(0, many ? 3 : 4).join("") + "</ul>" +
      (many ? "<details><summary>" + (out.length - 3) + ' more ways</summary><ul class="ways">' + out.slice(3).join("") + "</ul></details>" : "");
  }
  function leads(id) {
    const list = (from.get(id) ?? [])
      .filter((a) => ["consumed by", "builds", "requires", "hosts", "harvests"].includes(a.kind))
      .map((a) => {
        if (a.kind !== "harvests") return thing(a.to);
        return (from.get(a.to) ?? []).find((b) => b.kind === "yields")?.to;
      })
      .filter((k) => k && k !== id && met.has(k) && kinds[kindOf(k)]);
    const next = [...new Set(list)].sort((a, b) => met.get(a).n - met.get(b).n || label(a).localeCompare(label(b)));
    if (!next.length) return "<h4>What it leads to</h4><p>Nothing uses this yet.</p>";
    return "<h4>" + (kindOf(id) === "plan" ? "What it opens" : "What it leads to") + '</h4><p class="chips">' + next.slice(0, 10).map((k) => jump(k)).join(" ") + "</p>" +
      (next.length > 10 ? "<details><summary>" + (next.length - 10) + ' more</summary><p class="chips">' + next.slice(10).map((k) => jump(k)).join(" ") + "</p></details>" : "");
  }
  function detail(s, id) {
    const n = byId.get(id), ends = ["enemy", "project", "gem", "surface", "lighting", "furnishing", "recipe", "kit"];
    const here = met.get(id);
    return '<section class="panel thing" id="thing"><div class="thing-head">' + img(trip.pictures[id], 64) +
      '<div><small>' + e(kinds[kindOf(id)] ?? "") + (here && here !== s ? " · first met at " + link(at(here, id), here.n + " " + e(here.title)) : "") +
      "</small><h3>" + e(label(id)) + "</h3></div></div>" +
      (plain.test(n.description) ? "" : "<p>" + e(n.description) + "</p>") +
      origin(id) + (ends.includes(kindOf(id)) ? "" : leads(id)) +
      ui.basis(id) +
      '<p class="onward">' + nodeLink(id, "link", "Open in the mechanics map") + "</p></section>";
  }

  function view(stopId, id) {
    const s = byStop.get(stopId), { main, also } = groups(s), before = stops[s.n - 2], after = stops[s.n];
    const chosen = id || first(s);
    const step = (to, text, cls) => (to ? link(at(to), text, "btn " + cls) : "");
    const goals = s.quests.map((q) => byId.get(q)).filter(Boolean);
    const tiles = (ids) => '<div class="tiles">' + ids.map((k) => tile(s, k, chosen)).join("") + "</div>";
    const claims = s.claims;
    const goalList = goals.map((q) => "<li><strong>" + e(q.label) + "</strong> " + e(q.description) + "</li>");
    return trail(s) +
      '<div class="split quest-stop" id="stop">' +
      panel(
        '<div class="stop-head">' + img(s.picture, 64) + "<div><small>" + e(s.chapter) + " · stop " + s.n + " of " + stops.length + "</small><h3>" + e(s.title) + "</h3></div>" +
          '<div class="steps">' + step(before, "‹ " + e(before?.title), "") + step(after, e(after?.title) + " ›", "primary") + "</div></div>" +
          (s.hint ? "<p>" + e(s.hint) + "</p>" : "") +
          (goals.length > 8
            ? "<details><summary>" + goals.length + ' side quests</summary><ul class="goals">' + goalList.join("") + "</ul></details>"
            : goals.length ? '<h4>Goals</h4><ul class="goals">' + goalList.join("") + "</ul>" : "") +
          (Object.keys(s.needs).length
            ? '<h4>Raw materials for this step</h4><p class="chips">' + amounts(s.needs) + "</p>"
            : "") +
          (main.length ? "" : "<h4>New here</h4><p>Nothing new. This step uses what you have already met.</p>") +
          main.map(([name, ids]) => "<h4>" + e(name) + "</h4>" + tiles(ids)).join("") +
          also.map(([name, ids]) => "<details" + (ids.includes(chosen) ? " open" : "") + "><summary>" + e(name) + " · " + ids.length + "</summary>" + tiles(ids) + "</details>").join(""),
      ) +
      (chosen ? detail(s, chosen) : "") + "</div>" +
      (claims.length
        ? panel("<h3>History behind this stop · " + claims.length + "</h3><p>How these things compare with the real world, and what to do about each one. " +
            link("sources?stop=" + s.id, "Review them in Sources") + "</p>") + claimCards(claims)
        : "");
  }
  return { view, stops, byStop, first, label, valid: (id) => !!kinds[kindOf(id)] && met.has(id), at };
};
