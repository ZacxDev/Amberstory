// All charts share one replay clock. Only values change on a
// sample boundary. Keep chart geometry and keyboard focus intact during play.
globalThis.amberRivalDashboard = (
  root,
  snapshot,
  frames,
  { e, badge, color, clock, seek, pictures },
) => {
  const $ = (s) => root.querySelector(s);
  const start = frames[0].tick,
    end = frames.at(-1).tick;
  const core = ["food", "wood", "stone", "fiber"];
  const held = new Set(
    frames.flatMap((f) => f.towns.flatMap((p) => Object.keys(p.stock))),
  );
  const items = [
    ...core,
    ...Object.keys(snapshot.rivalSupplies ?? {}).filter(
      (k) => held.has(k) && !core.includes(k) && k !== "gold",
    ),
    ...(held.has("gold") ? ["gold"] : []),
  ];
  const selected = new Set(items);
  const item = (k) => snapshot.rivalSupplies?.[k] ?? [k, ""];
  const icon = (k) =>
    !item(k)[1]
      ? ""
      : `<img width="24" height="24" alt="" src="${e(pictures[item(k)[1]])}">`;
  const towns = frames[0].towns.map((_, i) => badge(i));
  root.style.setProperty("--towns", towns.length);
  const num = (n) =>
    Number.isFinite(n) ? Math.round(n).toLocaleString("en-US") : "—";
  const val = (p, k) =>
    p.stock[k] ?? (p.activity || core.includes(k) ? 0 : null);
  const x = (t) => 72 + (514 * (t - start)) / Math.max(1, end - start);
  const groups = [
    [
      "progress",
      "Population and levels",
      [
        ["Population", (p) => p.people],
        ["On their feet", (p) => p.people - p.fallen],
        ["Hungry residents", (p) => p.hungry],
        ["Leader level", (p) => p.level],
        ["Town level", (p) => p.townLevel],
        ["Departures", (p) => p.left],
      ],
    ],
    [
      "effort",
      "Stamina and defense",
      [
        ["Stamina",p=>p.stamina],["Daily rest",p=>p.rest],
        ["Stamina spent",p=>p.effort?.spent],["Exhausted seconds",p=>p.effort?.exhausted/20],
        ["Denied exertions",p=>p.effort?.denied],["Successful counters",p=>p.effort?.counters],
        ["Blocks",p=>p.effort?.blocked],["Dodged hits",p=>p.effort?.dodged],
        ["Damage taken",p=>p.effort?.taken],["Work strikes and portions",p=>p.effort?.work],
      ],
    ],
    [
      "combat",
      "Combat",
      [
        ["Town kills", (p) => p.activity?.kills + p.activity?.guardKills],
        ["Town damage", (p) => p.activity?.damage + p.activity?.guardDamage],
        ["Leader kills", (p) => p.activity?.kills],
        ["Leader damage", (p) => p.activity?.damage],
        ["Defender kills", (p) => p.activity?.guardKills],
        ["Defender damage", (p) => p.activity?.guardDamage],
      ],
    ],
    [
      "work",
      "Travel, crafting and buildings",
      [
        ["Distance walked", (p) => p.activity?.walked],
        ["Crafts completed", (p) => p.activity?.crafts],
        ["Material requests", (p) => p.handoffs?.asked],
        ["Units handed over", (p) => p.handoffs?.given],
        ["Worker seconds waiting", (p) => p.handoffs?.waitTicks / 20],
        ["Meals prepared", (p) => p.activity?.meals],
        ["Buildings", (p) => p.buildings],
        ["Building levels combined", (p) => p.structures],
        ["Open projects", (p) => p.projects],
      ],
    ],
    [
      "gear",
      "Equipment",
      [
        [
          "Highest gear level",
          (p) => (p.gear?.length ? Math.max(...p.gear) : null),
        ],
        ["Leveled items equipped", (p) => p.gear?.length],
      ],
    ],
    [
      "skills",
      "Leader skill levels",
      (snapshot.rivalSkills ?? []).map((k, i) => [
        k[0].toUpperCase() + k.slice(1),
        (p) => p.skills?.[i],
      ]),
    ],
  ];
  let current = 0;
  function plot(label, get, target) {
    const points = frames.map((f) => f.towns.map((p) => [get(p), target?.(p)]));
    const peak = Math.max(1, ...points.flat(2).filter(Number.isFinite));
    const y = (n) => 132 - (116 * n) / peak;
    const lines = towns
      .map((_, i) =>
        [0, 1]
          .map((kind) => {
            let previous,
              d = "";
            points.forEach((ps, j) => {
              const n = ps[i][kind];
              if (!Number.isFinite(n)) {
                previous = undefined;
                return;
              }
              // Keep the last observed value until the next sample. Skip
              // repeated values but extend each series to its final tick.
              const at = x(frames[j].tick).toFixed(1);
              if (previous === undefined)
                d += "M" + at + " " + y(n).toFixed(1) + "h0";
              else if (previous !== n) d += "H" + at + "V" + y(n).toFixed(1);
              else if (!Number.isFinite(points[j + 1]?.[i][kind]))
                d += "H" + at;
              previous = n;
            });
            return d
              ? `<path d="${d}" stroke="${color(i)}" stroke-linecap="round" fill="none" stroke-width="${kind ? 2 : 3}" ${kind ? 'stroke-dasharray="7 6" opacity=".8"' : ""}/>`
              : "";
          })
          .join(""),
      )
      .join("");
    return `<svg class="rv-plot" viewBox="0 0 600 166" role="img" aria-label="${e(label)} history">
 ${[...new Set([0, Math.round(peak / 2), peak])].map((n) => `<path d="M72 ${y(n)}H586" stroke="var(--control)" opacity=".6"/><text x="0" y="${y(n) + 6}">${num(n)}</text>`).join("")}
 ${lines}<path class="rv-cursor" d="M0 6V135" stroke="currentColor" stroke-width="2"/>
 <text x="72" y="160">${clock(start)}</text><text x="586" y="160" text-anchor="end">${clock(end)}</text></svg>`;
  }
  const controls = $(".rv-supplies");
  controls.innerHTML = `<div class="rv-bar"><h3>Supplies</h3><button data-show="all">All</button><button data-show="none">Clear</button></div>
 <div class="rv-chips">${items.map((k) => `<button data-supply="${k}" aria-pressed="true">${icon(k)}${e(item(k)[0])}</button>`).join("")}</div>
 <p class="rv-help">Solid lines show carried and stored amounts. Dashed lines show targets. Wood includes branches and stone includes pebbles. Select any chart to move the shared clock.</p>
 <div class="rv-cards"></div>`;
  let markers = [];
  function cards() {
    for (const b of controls.querySelectorAll("[data-supply]"))
      b.setAttribute("aria-pressed", String(selected.has(b.dataset.supply)));
    const grid = $(".rv-cards");
    grid.innerHTML =
      items
        .filter((k) => selected.has(k))
        .map((k) => {
          const label = e(item(k)[0]);
          return `<article class="rv-card"><div class="rv-card-title">${icon(k)}<strong>${label}</strong>
 <button data-only="${k}" aria-label="Only ${label}">Only</button></div>
 <div class="rv-numbers" data-values="${k}"></div>
 ${plot(
   item(k)[0],
   (p) => val(p, k),
   (p) => p.goals?.[k],
 )}</article>`;
        })
        .join("") ||
      "<p>Select an item or choose All to restore the supply charts.</p>";
    markers = root.querySelectorAll(".rv-cursor");
  }
  const progress = $(".rv-progress");
  const hints = {
    combat:
      "Town totals combine leader, resident and tower hits against monsters. Counts start at the beginning of each run or F8 recording.",
    work: "Distance counts walking in world units, excluding crossings, knockback and respawns. Crafts count completed batches. Meals are counted separately.",
    gear: "Standard tools have no item level. A dash means no leveled equipment or no recorded value.",
  };
  const rows = groups.flatMap(([, , metrics]) => metrics);
  progress.innerHTML = groups
    .map(
      ([id, title, metrics]) =>
        `<section data-view="${id}" tabindex="-1"><h3>${title}</h3>
     ${hints[id] ? `<p class="rv-help">${hints[id]}</p>` : ""}
     <div class="rv-cards">${metrics
       .map(
         ([label, get]) =>
           `<article class="rv-card"><strong>${e(label)}</strong>
       <div class="rv-stat-values">${towns.map((name) => `<span>${name} <strong></strong></span>`).join("")}</div>
       ${plot(label, get)}</article>`,
       )
       .join("")}</div>
     ${id === "gear" ? '<div class="rv-gear"></div>' : ""}</section>`,
    )
    .join("");
  const readings = Array.from(
    progress.querySelectorAll(".rv-stat-values"),
    (el) => el.querySelectorAll("strong"),
  );
  const jumps = $(".rv-jumps");
  jumps.innerHTML = [
    ["supplies", "Supplies"],
    ...groups,
    ["replay", "Movement & decisions"],
  ]
    .map(([id, title]) => `<button data-pane="${id}">${e(title)}</button>`)
    .join("");
  function draw(i, t) {
    current = i;
    const sample = frames[i].towns;
    $(".rv-gear").innerHTML =
      "<h4>Equipped item levels</h4>" +
      sample
        .map(
          (p, j) =>
            towns[j] +
            " · " +
            (p.gear?.length
              ? p.gear.map(num).join(", ")
              : p.gear
                ? "No leveled items"
                : "—"),
        )
        .join("<br>");
    for (const div of controls.querySelectorAll("[data-values]")) {
      const k = div.dataset.values;
      div.innerHTML = sample
        .map((p, j) => {
          const n = val(p, k),
            goal = p.goals?.[k],
            gap = goal - n;
          return `<div>${towns[j]}<strong>${num(n)}${goal != null ? `<small> / ${num(goal)}</small>` : ""}</strong>${goal == null ? "<span></span>" : `<span class="${gap > 0 ? "rv-low" : "rv-met"}">${gap > 0 ? num(gap) + " short" : "Met"}</span>`}</div>`;
        })
        .join("");
    }
    readings.forEach((cells, j) =>
      sample.forEach((p, k) => {
        const value = num(rows[j][1](p));
        if (cells[k].textContent !== value) cells[k].textContent = value;
      }),
    );
    cursor(t);
  }
  let time = start;
  function cursor(t) {
    time = t;
    for (const line of markers)
      line.setAttribute("transform", "translate(" + x(t) + ",0)");
  }
  root.onclick = (evt) => {
    const plot = evt.target.closest(".rv-plot");
    if (plot) {
      const bounds = plot.getBoundingClientRect();
      seek(
        Math.round(
          start +
            ((((evt.clientX - bounds.left) * 600) / bounds.width - 72) / 514) *
              (end - start),
        ),
      );
      return;
    }
    const button = evt.target.closest("button");
    if (!button) return;
    const { supply, show, only, pane } = button.dataset;
    if (pane) {
      const destination = root.querySelector('[data-view="' + pane + '"]');
      destination.focus({ preventScroll: true });
      destination.scrollIntoView({ block: "start" });
      return;
    }
    if (!supply && !show && !only) return;
    if (supply) {
      if (selected.has(supply)) selected.delete(supply);
      else selected.add(supply);
    } else {
      selected.clear();
      if (only) selected.add(only);
      if (show === "all") items.forEach((k) => selected.add(k));
    }
    cards();
    draw(current, time);
    if (only)
      controls
        .querySelector("[data-supply=" + only + "]")
        .focus({ preventScroll: true });
  };
  cards();
  return { draw, cursor };
};
