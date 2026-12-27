// Public studies are embedded. The last F8 session is read only on the game
// origin and never becomes part of a snapshot, export or network request.
globalThis.amberTimeline = (snapshot, { e, link, table }) => {
  const key = "amberstory.playtest.history.1";
  const day = 36000;
  const metrics = {
    Stores: {
      food: "Stored food",
      spoiled: "Spoiled portions (total)",
      preserved: "Dried or smoked portions",
      held: "Awaiting space",
      carried: "Carried food",
      production: "Food made / day",
      demand: "Meals needed / day",
      net: "Net food / day",
      wood: "Stored wood",
      season: "Season (1 spring – 4 winter)",
      heated: "Heated homes",
      firewood: "Wood burned for heat",
      stone: "Stored stone",
      gold: "Gold",
    },
    Fields: {
      land: "Cultivated cells",
      fallow: "Fallow cells",
      barley: "Barley growing",
      peas: "Peas growing",
      flax: "Flax growing",
      soil: "Average fertility",
      poor: "Poor soil cells",
      fair: "Fair soil cells",
      rich: "Rich soil cells",
      stockBarley: "Barley seed",
      stockPeas: "Pea seed",
      stockFlax: "Flax seed",
      forecast: "Standing crop yield",
      picked: "Harvested portions and fiber",
      cropEaten: "Crops eaten by wildlife",
      cropStolen: "Crops stolen",
      cropDamaged: "Crops trampled",
      farmHours: "Fieldwork hours",
      otherHours: "Fallback hours",
      compost: "Compost in stock",
      breaches: "Broken fence segments",
    },
    Town: {
      residents: "Residents",
      leaving: "Leaving town",
      emigrated: "Joined another town",
      lostOnTrail: "Died on the trail",
      able: "Able residents",
      hungry: "Hungry residents",
      shortage: "Ticks with hunger",
      fallen: "Fallen residents",
      wounded: "Wounded",
      needs: "Unmet needs",
      buildings: "Buildings",
      rubble: "Ruins",
      townLevel: "Town level",
    },
    Defense: {
      danger: "Night risk",
      militia: "Militia",
      threats: "Hostiles in town",
      wall: "Wall HP",
      health: "Town HP",
      raids: "Raids started",
      victories: "Raids won",
    },
    Character: {
      hp: "Health",
      hunger: "Hunger",
      gluttony: "Gluttony rank",
      fasting: "Fasting rank",
      fastMinutes: "Continuous fast (minutes)",
      rest: "Rest",
      level: "Player level",
      quests: "Quests earned",
    },
  };
  const all = Object.assign({}, ...Object.values(metrics));
  const modes = {
    automatic: "Automatic player",
    compare: "Prepared vs unprepared",
    winter: "First winter",
    local: "My F8 playtest",
  };
  const format = (value) => Number(value.toFixed(1)).toLocaleString("en-US");
  const clock = (t) =>
    "Day " +
    (Math.floor(t / day) + 1) +
    " · " +
    String((6 + Math.floor(t / 1500)) % 24).padStart(2, "0") +
    ":" +
    String(Math.floor(t / 25) % 60).padStart(2, "0");
  function local() {
    if (!globalThis.amberNavigation && !/^https?:$/.test(location.protocol)) return;
    try {
      const v = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(v?.frames))
        for (const f of v.frames) {
          for(const k of Object.keys(metrics.Fields))f[k]??=0;
          f.leaving ??= 0;
          f.emigrated ??= 0;
          f.lostOnTrail ??= 0;
          f.gluttony ??= 0;
          f.fasting ??= 0;
          f.fastMinutes ??= 0;
          f.season ??= 1;
          f.heated ??= 0;
          f.firewood ??= 0;
          f.spoiled ??= 0;
          f.preserved ??= 0;
        }
      if (
        v?.frames?.length &&
        v.frames.length <= 1201 &&
        typeof v.scenario === "string" &&
        Number.isSafeInteger(v.seed) &&
        v.frames.every(
          (r, i) =>
            Number.isSafeInteger(r.tick) &&
            r.tick >= 0 &&
            (!i || r.tick > v.frames[i - 1].tick) &&
            Object.keys(all).every((k) => Number.isFinite(r[k])),
        )
      )
        return v;
    } catch {}
  }
  let mode = "automatic",
    metric = "food",
    position = null;
  const route = (run) => "simulations/sim:timeline?run=" + run;
  function select(run) {
    mode = Object.hasOwn(modes, run) ? run : "automatic";
    position = null;
  }
  function mount(root) {
    const winter = mode === "winter",
      a = winter
        ? snapshot.health.winter.stocked
        : snapshot.health.preparedTown,
      b = winter ? snapshot.health.winter.lean : snapshot.health.town;
    const data =
      mode === "local"
        ? local()
        : mode === "automatic"
          ? snapshot.automatic
          : a.history;
    const other = winter || mode === "compare" ? b.history : null;
    const nav =
      '<nav aria-label="Simulation runs">' +
      Object.entries(modes)
        .map(([id, label]) =>
          link(
            route(id),
            label,
            mode === id ? "active" : "",
            null,
            mode === id,
          ),
        )
        .join("") +
      "</nav>";
    if (!data?.frames?.length) {
      root.innerHTML =
        nav +
        "<p>No recorded playtest here. Open the game on this origin and start or resume an F8 playtest. Its timeline stays in this browser. Downloaded copies show the built-in simulations only.</p>";
      return;
    }
    const frames = data.frames,
      first = frames[0].tick,
      last = frames.at(-1).tick;
    const runs = other ? [data, other] : [data];
    const labels = other
      ? winter
        ? ["Stocked", "Short reserve"]
        : ["Prepared", "Unprepared"]
      : [mode === "local" ? "My playtest" : "Automatic player"];
    const selected = Object.entries(metrics)
      .map(
        ([group, keys]) =>
          '<optgroup label="' +
          group +
          '">' +
          Object.entries(keys)
            .map(
              ([k, title]) =>
                '<option value="' +
                k +
                '"' +
                (k === metric ? " selected" : "") +
                ">" +
                title +
                "</option>",
            )
            .join("") +
          "</optgroup>",
      )
      .join("");
    const subtitle = winter
      ? "Seven days of winter and one day of spring. Both towns start with a cellar, the same defenses and wood, and five fiber for spear repairs at the spring dawn. Only the reserve of dried food differs."
      : other
        ? "Same town and seed. Only the prepared town starts with armed militia, a wall and tended fires."
        : mode === "local"
          ? "Last local playtest · " +
            e(data.scenario) +
            " · Updated on game saves. Restoring a checkpoint starts a new timeline."
          : "Fresh save · " +
            data.plans +
            " plans · " +
            data.regions +
            " regions · " +
            data.outposts +
            " outpost · " +
            data.deaths +
            " falls";
    const values = runs.flatMap((r) => r.frames.map((p) => p[metric]));
    const hi = Math.max(1, ...values),
      lo = Math.min(0, ...values);
    const x = (t) => 54 + (608 * (t - first)) / Math.max(1, last - first),
      y = (n) => 196 - ((n - lo) * 170) / (hi - lo);
    const grid = Array.from({ length: 5 }, (_, i) => {
      const n = lo + ((hi - lo) * i) / 4,
        t = first + ((last - first) * i) / 4;
      return `<line x1="54" x2="662" y1="${y(n)}" y2="${y(n)}" stroke="var(--grid)"/><text x="48" y="${y(n) + 4}" text-anchor="end">${format(n)}</text><text x="${x(t)}" y="219" text-anchor="middle">${last - first >= day ? format((t - first) / day) + "d" : format((t - first) / 20) + "s"}</text>`;
    }).join("");
    const lines = runs
      .map(
        (r, i) =>
          `<polyline fill="none" stroke="var(--series-${i})" stroke-width="2.6" ${i ? 'stroke-dasharray="6 4"' : ""} points="${r.frames.map((p) => x(p.tick).toFixed(2) + "," + y(p[metric]).toFixed(2)).join(" ")}"/>`,
      )
      .join("");
    const events = frames
      .flatMap((f, i) => {
        const prior = frames[i - 1];
        return prior && f.raids > prior.raids
          ? [
              `<path d="M${x(f.tick)} 17v179" stroke="var(--series-1)" stroke-dasharray="2 5"><title>Raid · ${clock(f.tick)}</title></path>`,
            ]
          : [];
      })
      .join("");
    const quests = data.quests?.map((q) => [
      clock(first + q.ticks),
      link(
        "map/quest:" + q.id,
        e(snapshot.nodes.find((n) => n.id === "quest:" + q.id)?.label ?? q.id),
      ),
    ]);
    root.innerHTML =
      nav +
      "<p>" +
      subtitle +
      " · Seed " +
      data.seed +
      '</p><div class="series-tools"><label>Indicator <select id="metric">' +
      selected +
      '</select></label><button type="button" id="latest">Latest</button><button type="button" id="save-series">Save CSV</button></div><div class="series-key"></div>' +
      `<svg class="plot" viewBox="0 0 710 236" role="img" aria-label="${all[metric]} over elapsed game time">${grid}${events}${lines}<g id="cursor"></g></svg>` +
      '<input aria-label="Inspect a point in game time" type="range" min="0" max="' +
      (frames.length - 1) +
      '" id="instant"><output></output><div class="series-values"></div>' +
      '<p class="series-note">Elapsed game time · Dotted lines mark raid starts. Food rates use the game’s rolling forecast. Hunger ticks count time with at least one hungry resident. Values are sampled, so brief changes can fall between readings.</p>' +
      (quests
        ? "<details><summary>Quest milestones (" +
          quests.length +
          ")</summary>" +
          table(["Time", "Quest"], quests) +
          "</details>"
        : "");
    if (other) {
      const rows = a.daily.flatMap((_, i) =>
        [a, b].map((run, n) => {
          const d = run.daily[i];
          return [
            winter && i === 7 ? "Spring 1" : d.day,
            labels[n],
            d.food,
            d.increases,
            d.decreases,
            d.meals,
            d.spoiled,
            d.firewood,
            d.hungry,
            d.able,
            d.fallen,
            d.buildings,
            d.breaks,
            d.replacements,
            d.buildingRepairs,
            d.toolRepairs,
          ];
        }),
      );
      root.insertAdjacentHTML(
        "beforeend",
        "<details><summary>Daily food, staffing and repairs</summary><p>Food in and out count changes to the shelves. A building loss can put supplies into pending storage. Meals count resident hunger refills.</p>" +
          table(
            [
              "Day",
              "Town",
              "Food",
              "In",
              "Out",
              "Meals",
              "Spoiled to date",
              "Wood burned",
              "Hungry",
              "Able",
              "Fallen",
              "Buildings",
              "Breaks",
              "Replacements",
              "Building repairs",
              "Tool repairs",
            ],
            rows,
          ) +
          "</details>",
      );
    }
    const find = (s) => root.querySelector(s),
      slider = find("#instant"),
      svg = find(".plot");
    function point(index) {
      const f = frames[index],
        at = f.tick;
      position = index === frames.length - 1 ? null : at;
      slider.value = String(index);
      find("output").textContent =
        clock(at) + " · Tick " + at + " · " + frames.length + " samples";
      const samples = runs.map(
        (r) => r.frames.findLast((p) => p.tick <= at) ?? r.frames[0],
      );
      find("#cursor").innerHTML =
        `<line x1="${x(at)}" x2="${x(at)}" y1="18" y2="196" stroke="var(--axis)"/>` +
        samples
          .map(
            (p, i) =>
              `<circle cx="${x(at)}" cy="${y(p[metric])}" r="5" fill="var(--series-${i})" stroke="var(--node)" stroke-width="2"/>`,
          )
          .join("");
      find(".series-key").innerHTML = labels
        .map(
          (label, i) =>
            `<strong style="color:var(--series-${i})">${i ? "┄" : "━"} ${label} · ${format(samples[i][metric])}</strong>`,
        )
        .join("");
      find(".series-values").innerHTML = Object.entries(metrics)
        .map(
          ([group, items]) =>
            "<section><h3>" +
            group +
            "</h3>" +
            Object.entries(items)
              .map(
                ([k, name]) =>
                  `<button type="button" data-metric="${k}" aria-pressed="${k === metric}">${name}<b>${samples.map((p) => format(p[k])).join(" / ")}</b></button>`,
              )
              .join("") +
            "</section>",
        )
        .join("");
    }
    point(
      position === null
        ? frames.length - 1
        : Math.max(
            0,
            frames.findLastIndex((f) => f.tick <= position),
          ),
    );
    slider.oninput = () => point(+slider.value);
    find("#latest").onclick = () => point(frames.length - 1);
    find("#save-series").onclick = () => {
      const keys = Object.keys(all);
      const csv = [
        ["Run", "Tick", ...Object.values(all)],
        ...runs.flatMap((run, i) =>
          run.frames.map((f) => [labels[i], f.tick, ...keys.map((k) => f[k])]),
        ),
      ]
        .map((row) => row.join(","))
        .join("\r\n");
      const a = document.createElement("a");
      a.download = "amberstory-" + mode + ".csv";
      a.href = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    svg.onpointerdown = (ev) => {
      const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(
        svg.getScreenCTM().inverse(),
      );
      const at = first + ((pt.x - 54) / 608) * (last - first);
      point(
        Math.max(
          0,
          frames.findLastIndex((f) => f.tick <= at),
        ),
      );
    };
    function change(k) {
      metric = k;
      mount(root);
      find("#metric").focus({ preventScroll: true });
    }
    find("#metric").onchange = (e) => change(e.target.value);
    find(".series-values").onclick = (e) => {
      const b = e.target.closest("[data-metric]");
      if (b) change(b.dataset.metric);
    };
  }
  addEventListener("storage", (event) => {
    const root = document.querySelector("#timeline");
    if (root && mode === "local" && event.key === key) {
      const active = root.contains(document.activeElement)
        ? document.activeElement.id
        : "";
      const open = root.querySelector("details")?.open;
      mount(root);
      if (active)
        document.getElementById(active)?.focus({ preventScroll: true });
      if (open && root.querySelector("details"))
        root.querySelector("details").open = true;
    }
  });
  return { select, mount, query: () => "?run=" + mode };
};
