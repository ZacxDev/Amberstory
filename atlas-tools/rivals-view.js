// The embedded Atlas and the standalone report share this player. Only the
// local tab reads browser storage and it never appends a run to the snapshot.
globalThis.amberRivals = (snapshot, { e, link, table }) => {
  const key = "amberstory.playtest.rivals.1",
    runs = () => snapshot.rivalStudy ?? [];
  const titles = {
    shortage: "Timber shortage",
    spring: "Spring",
    summer: "Summer",
    autumn: "Autumn",
    winter: "Winter",
    local: "My F8 playtest",
  };
  const names = ["Amberfall", "Willowmere", "Briar Glen", "Suncrest"];
  const places = {
    Deepwood: "Whisperwood",
    Outskirts: "Maplewilds",
    Crossroads: "King’s Crossing",
    Ridge: "Moonstone Ridge",
  };
  const describe = (s) =>
    e(s).replace(/Deepwood|Outskirts|Crossroads|Ridge/g, (k) => places[k]);
  const day = 36000;
  const clock = (t) =>
    "Day " +
    (1 + Math.floor(t / day)) +
    " · " +
    String((6 + Math.floor(t / 1500)) % 24).padStart(2, "0") +
    ":" +
    String(Math.floor(t / 25) % 60).padStart(2, "0");
  const color = (i) => "var(--series-" + i + ")";
  const badge = (i) =>
    `<b style="color:${color(i)}">${i + 1} · ${names[i]}</b>`;
  function local() {
    if (!globalThis.amberNavigation && !/^https?:$/.test(location.protocol))
      return;
    try {
      const data = JSON.parse(localStorage.getItem(key));
      const { frames, paths, events } = data;
      const numeric = (n) => Number.isFinite(n) && n >= 0;
      const list = (a, n, fn) =>
        Array.isArray(a) && a.length <= n && a.every(fn);
      const stock = (s) =>
        ["wood", "food", "stone", "fiber"].every((k) => numeric(s[k]));
      if (
        paths.length &&
        frames.length &&
        list(paths, 4, (path) =>
          list(
            path,
            1001,
            ([t, z, x, y]) =>
              numeric(t) &&
              typeof z === "string" &&
              Number.isFinite(x) &&
              Number.isFinite(y),
          ),
        ) &&
        list(
          events,
          801,
          ([t, id, k, d]) =>
            numeric(t) &&
            Number.isInteger(id) &&
            id >= 0 &&
            id < paths.length &&
            typeof k === "string" &&
            typeof d === "string",
        ) &&
        list(
          frames,
          242,
          (f) =>
            numeric(f.tick) &&
            [f.forest.total, f.forest.standing, f.forest.floor].every(
              numeric,
            ) &&
            f.towns.length === paths.length &&
            list(
              f.towns,
              4,
              (p) =>
                stock(p.stock) &&
                Object.values(p.stock).every(numeric) &&
                (!p.gear || list(p.gear, 32, numeric)) &&
                (!p.skills || list(p.skills, 64, numeric)) &&
                (!p.goals || stock(p.goals)) &&
                list(p.tools, 4, numeric) &&
                [
                  p.hp,
                  p.hunger,
                  p.rest,
                  p.hungry,
                  p.people,
                  p.buildings,
                  p.projects,
                  p.left,
                  p.lost,
                ].every(Number.isFinite),
            ),
        )
      )
        return data;
    } catch {}
  }
  function index(rows, t, get) {
    let lo = 0,
      hi = rows.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (get(rows[mid]) <= t) lo = mid + 1;
      else hi = mid;
    }
    return lo - 1;
  }
  let mode = "shortage",
    cancel = () => {};
  function mount(root) {
    cancel();
    if (!root) return;
    const data =
      mode === "local" ? local() : runs().find((r) => r.scenario === mode);
    root.innerHTML =
      "<nav>" +
      Object.entries(titles)
        .map(([id, label]) =>
          link(
            "simulations/sim:rivals?run=" + id,
            label,
            id === mode ? "active" : "",
            null,
            id === mode,
          ),
        )
        .join("") +
      "</nav>";
    if (!data) {
      root.innerHTML +=
        "<p>Open F8 in the game and let the playtest autosave, then reopen this view in the same browser on the same site. Earlier saves have no recorded movement. Downloaded reports only include the public simulations.</p>";
      return;
    }
    const { frames, paths, events } = data,
      start = frames[0].tick,
      end = frames.at(-1).tick;
    let t = mode === "local" ? end : start,
      playing = false,
      raf,
      last = 0;
    const $ = (s) => root.querySelector(s);
    const tip =
      mode === "local"
        ? "Private to this browser and site. Older positions and events expire separately. Gaps mean no recorded position."
        : mode === "shortage"
          ? "Seed 5174 · Both rivals start without wood. Nearby timber is depleted, initial enemies are cleared and Whisperwood has three trees above its reserve."
          : "Seed 5174 · Seven days of one continuous year. Amberfall starts prepared with its founder idle. Supplies, tool wear and population carry over.";
    const cuts = (log, id) =>
      log.filter(
        (a) => a[1] === id && a[2] === "harvest" && a[3].endsWith(" → tree"),
      );
    const totals = paths
      .slice(1)
      .map((_, j) => {
        const id = j + 1,
          trees = cuts(events, id);
        return (
          badge(id) +
          " · " +
          trees.length +
          " trees (" +
          trees.filter((a) => a[3] === "Deepwood → tree").length +
          " in Whisperwood) · " +
          events.filter((a) => a[1] === id && a[2] === "respawn").length +
          " respawns"
        );
      })
      .join("<br>");
    const speed = mode === "shortage" ? 4 : 240;
    root.insertAdjacentHTML(
      "beforeend",
      `<p>${tip}</p>
 <div class="rv-bar rv-clock"><button class="rv-start">Start</button><button class="rv-play">Play</button><button class="rv-end">End</button><select aria-label="Replay speed">${[1, 4, 20, 60, 240, 1200].map((n) => `<option value="${n}" ${n === speed ? "selected" : ""}>${n}×</option>`).join("")}</select>
 <output></output><input type="range" aria-label="Replay tick" min="${start}" max="${end}" value="${t}"></div>
 <div class="rv-jumps" role="group" aria-label="Jump to charts"></div>
 <section data-view="supplies" tabindex="-1"><div class="rv-supplies"></div></section>
 <div class="rv-progress"></div>
 <div data-view="replay" tabindex="-1"><h3>Movement and decisions</h3>
 <div class="rv-map"></div><div class="rv-actors"></div>
 <div class="rv-bar"><h3>Event log</h3><select class="rv-filter" aria-label="Filter events"><option value="">All events</option><option value="decision">Decisions</option><option value="harvest">Harvests</option><option value="crossing">Crossings</option><option value="combat">Combat and respawns</option></select>
 <button class="rv-prev">Earlier</button><button class="rv-next">Later</button></div>
 <div class="rv-log"></div>
 <h3>Leader activity · ${mode === "local" ? "retained events" : "whole run"}</h3>${totals || "No rival leaders in this playtest."}
 <h3>Whisperwood</h3><p class="rv-forest"></p>
 </div>
 <h3>Winter provisions</h3><div class="rv-winter"></div>
 <small>Stored rations, dried and smoked food count toward a shared target of 1½ meals per person per winter day remaining. Spoilage is cumulative. Actual use varies with activity, cold and injuries.</small>
 <h3>Settlement survival</h3><div class="rv-survival"></div>
 <small>Tools show uses remaining for axe, pickaxe, hammer and spear. Departures and losses on the trail are cumulative. Supply and survival readings update at each sample.</small>
 <details><summary>Compare season endings</summary>${table(
   [
     "Week",
     "Town",
     "Trees cut",
     "Respawns",
     "Wood",
     "Stone",
     "Food",
     "Fiber",
     "Residents",
     "Left",
     "Buildings",
     "Whisperwood standing",
   ],
   runs().slice(1).flatMap((r) => {
     const f = r.frames.at(-1);
     return f.towns.map((p, i) => [
       link("simulations/sim:rivals?run=" + r.scenario, titles[r.scenario]),
       badge(i),
       i ? cuts(r.events, i).length : "—",
       i
         ? r.events.filter((a) => a[1] === i && a[2] === "respawn").length
         : "—",
       p.stock.wood,
       p.stock.stone,
       p.stock.food,
       p.stock.fiber,
       p.people,
       p.left,
       p.buildings,
       f.forest.standing,
     ]);
   }),
 )}</details>`,
    );
    const zones = [
      "Deepwood",
      "Ridge",
      "Willowfen",
      "Outskirts",
      "Crossroads",
      "Indoors",
      ...names.slice(0, paths.length),
    ];
    const box = (i) => [(i % 3) * 200, Math.floor(i / 3) * 88];
    const point = (zone, x, y) => {
      const j = zones.indexOf(zone),
        [a, b] = box(j < 0 ? 5 : j);
      return [
        a + 100 + Math.max(-85, Math.min(85, x / 10)),
        b + 52 + Math.max(-22, Math.min(22, y / 22)),
      ];
    };
    const svg = (h, body, label) =>
      `<svg viewBox="0 0 600 ${h}" role="img" aria-label="${label}">${body}</svg>`;
    $(".rv-map").innerHTML = svg(
      Math.ceil(zones.length / 3) * 88,
      zones
        .map((zone, i) => {
          const [x, y] = box(i);
          return `<rect x="${x + 2}" y="${y + 2}" rx="8" width="196" height="84" fill="var(--network)" stroke="var(--control)"/><text x="${x + 12}" y="${y + 21}">${describe(zone)}</text>`;
        })
        .join("") +
        paths
          .map(
            (_, i) =>
              `<g class="rv-dot"><circle r="10" fill="${color(i)}"/><text y="4" text-anchor="middle" fill="var(--page)">${i + 1}</text></g>`,
          )
          .join(""),
      "Leader positions within each region",
    );
    const dots = root.querySelectorAll(".rv-dot");
    const dashboard = globalThis.amberRivalDashboard(root, snapshot, frames, {
      e,
      badge,
      color,
      clock,
      seek,
      pictures,
    });
    const decisions = paths.map((_, i) =>
      events.filter((a) => a[1] === i && a[2] === "decision"),
    );
    const tickOf = (a) => a[0];
    let visible = events,
      focus = -2,
      sample = -1,
      lastActors = "";
    function draw() {
      $("output").textContent = clock(t) + " · Tick " + t;
      $("input").value = t;
      const actors = paths
        .map((path, i) => {
          const j = index(path, t, tickOf),
            a = path[j],
            b = path[j + 1];
          const d = decisions[i][index(decisions[i], t, tickOf)];
          const dot = dots[i];
          dot.style.display = a ? "" : "none";
          if (!a) return badge(i) + " · No position";
          const f =
            b &&
            b[1] === a[1] &&
            b[0] - a[0] <= 20 &&
            Math.hypot(b[2] - a[2], b[3] - a[3]) < 200
              ? (t - a[0]) / (b[0] - a[0])
              : 0;
          const [cx, cy] = point(
            a[1],
            a[2] + (f ? (b[2] - a[2]) * f : 0),
            a[3] + (f ? (b[3] - a[3]) * f : 0),
          );
          dot.setAttribute("transform", "translate(" + cx + "," + cy + ")");
          return (
            badge(i) +
            " · " +
            describe(a[1]) +
            (d ? " — " + describe(d[3]) : "")
          );
        })
        .join("<br>");
      if (actors !== lastActors)
        $(".rv-actors").innerHTML = lastActors = actors;
      dashboard.cursor(t);
      const n = index(visible, t, tickOf);
      $(".rv-prev").disabled = !visible.length || visible[0][0] >= t;
      if (n !== focus) {
        focus = n;
        $(".rv-next").disabled = n === visible.length - 1;
        const offset = Math.max(0, Math.min(n - 2, visible.length - 6));
        $(".rv-log").innerHTML =
          visible
            .slice(offset, offset + 6)
            .map(
              ([at, id, k, detail], j) =>
                `<button data-tick="${at}" aria-current="${offset + j === n}"><small>${at}</small> ${badge(id)} · ${e(k)} · ${describe(detail)}</button>`,
            )
            .join("") || "No matching events recorded.";
      }
      const k = index(frames, t, (f) => f.tick);
      if (k === sample) return;
      sample = k;
      const { forest, towns, tick } = frames[k];
      const net = frames[0].forest.standing - forest.standing;
      $(".rv-forest").textContent =
        forest.standing +
        " of " +
        forest.total +
        " trees standing · Rival floor " +
        forest.floor +
        " · Net loss " +
        net +
        (tick > start
          ? " (" +
            ((net * day) / (tick - start)).toFixed(1) +
            " per game day including regrowth)"
          : "") +
        ". Sample at tick " +
        tick +
        ".";
      dashboard.draw(k, t);
      $(".rv-winter").innerHTML = table(
        ["Town", "Preserved / target", "Spoiled", "Cellar", "Heated homes"],
        towns.map((p, i) => [
          badge(i),
          e(p.preserved ?? "—") + " / " + e(p.target ?? "—"),
          e(p.spoiled ?? "—"),
          p.cellar === 1 ? "Yes" : p.cellar === 0 ? "No" : "—",
          e(p.heated ?? "—"),
        ]),
      );
      $(".rv-survival").innerHTML = table(
        [
          "Town",
          "HP",
          "Hunger",
          "Rest",
          "Residents",
          "Down",
          "Hungry",
          "Buildings",
          "Projects",
          "Tools",
          "Left",
          "Lost",
        ],
        towns.map((p, i) => [
          badge(i),
          p.hp,
          p.hunger,
          p.rest,
          p.people,
          e(p.fallen ?? "—"),
          p.hungry,
          p.buildings,
          p.projects,
          p.tools.join(" / "),
          p.left,
          p.lost,
        ]),
      );
    }
    function stop() {
      playing = false;
      cancelAnimationFrame(raf);
      $(".rv-play").textContent = "Play";
    }
    function seek(at) {
      stop();
      t = Math.max(start, Math.min(end, at));
      draw();
    }
    function step(now) {
      if (!root.isConnected) return stop();
      const delta = Math.floor(((now - last) * Number($("select").value)) / 50);
      if (delta) {
        last += (delta * 50) / Number($("select").value);
        t = Math.min(end, t + delta);
        draw();
      }
      if (t >= end) stop();
      else raf = requestAnimationFrame(step);
    }
    $(".rv-start").onclick = () => seek(start);
    $(".rv-end").onclick = () => seek(end);
    $(".rv-play").onclick = () => {
      if (playing) return stop();
      if (t === end) t = start;
      playing = true;
      last = performance.now();
      $(".rv-play").textContent = "Pause";
      raf = requestAnimationFrame(step);
    };
    $("input").oninput = (evt) => seek(Number(evt.target.value));
    $(".rv-log").onclick = (evt) => {
      const b = evt.target.closest("[data-tick]");
      if (b) seek(Number(b.dataset.tick));
    };
    $(".rv-prev").onclick = () =>
      seek(visible[index(visible, t - 1, tickOf)]?.[0] ?? start);
    $(".rv-next").onclick = () => seek(visible[focus + 1]?.[0] ?? end);
    $(".rv-filter").onchange = (evt) => {
      const value = evt.target.value;
      visible = events.filter(
        ([, , kind, detail]) =>
          !value ||
          kind === value ||
          (value === "combat" &&
            (["knockback", "fall", "respawn"].includes(kind) ||
              detail.startsWith("Defending"))),
      );
      focus = -2;
      draw();
    };
    cancel = stop;
    draw();
  }
  window.addEventListener("storage", (evt) => {
    const root = document.querySelector("#rival-study");
    if (
      root &&
      mode === "local" &&
      evt.key === key &&
      (!root.querySelector(".rv-play") ||
        (root.querySelector(".rv-play").textContent === "Play" &&
          root.querySelector("input").value ===
            root.querySelector("input").max &&
          !root.contains(document.activeElement)))
    )
      mount(root);
  });
  return {
    mount,
    select(id) {
      mode = Object.hasOwn(titles, id) ? id : "shortage";
    },
    query: () => "?run=" + mode,
  };
};
