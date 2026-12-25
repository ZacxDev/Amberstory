"use strict";
// The Sources tab, the source panel on each record, and the optional review.
// Marks stay in this browser until they are exported.
globalThis.amberSources = (snapshot, ui) => {
  const { e, badge, panel, row, select, nodeLink, slice } = ui;
  const claims = snapshot.claims ?? [];
  const byRecord = snapshot.claimsByRecord ?? {};
  const byId = new Map(claims.map((c) => [c.id, c]));
  const kinds = { historical: "Historical", abstraction: "Simplified", fiction: "Invented" };
  const states = { open: "Unreviewed", approved: "Reviewed", revise: "Needs changes" };
  const levels = ["low", "medium", "high"];
  const checks = { unsupported: "Not supported", disputed: "Disputed", "single-source": "One source", supported: "Supported" };
  const doubt = (c) => (c.check ? Object.keys(checks).indexOf(c.check.verdict) : 4);
  // Older snapshots have no journey and keep the plain list.
  const trip = snapshot.claimJourney;
  const titles = new Map(snapshot.nodes.map((n) => [n.id, n.label]));
  const stopOf = new Map((trip?.stops ?? []).map((s, i) => [s.id, { ...s, n: i + 1 }]));
  const opened = new Set();
  let order = trip ? "journey" : "doubt", touched = false;
  const storeKey = "amberstory.atlas.review.1";
  let state = "", kind = "", level = "", checked = "", query = "", reviewing = false, dropped = 0, message = "";
  const marks = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey) ?? "{}");
    reviewing = !!saved.reviewing;
    for (const m of saved.marks ?? []) {
      // A mark belongs to the exact text it was made on.
      if (byId.get(m.id)?.digest === m.digest) marks.set(m.id, m);
      else dropped++;
    }
  } catch {}
  const save = () => {
    try {
      localStorage.setItem(storeKey, JSON.stringify({ reviewing, marks: [...marks.values()] }));
    } catch {
      message = "This browser is not saving your marks. Download them before closing the page.";
    }
  };
  const settled = (c) => (c.reviewed ? "approved" : c.note ? "revise" : "open");
  const status = (c) => (reviewing && marks.get(c.id)?.verdict) || settled(c);
  const act = (command, text, cls = "", pressed) =>
    '<button type="button" data-claim-action="' + e(command) + '" class="' + cls + '"' +
    (pressed === undefined ? "" : ' aria-pressed="' + pressed + '"') + ">" + e(text) + "</button>";
  // A mark is only a review once it has been applied to the game.
  const wording = (c) => {
    const mark = reviewing && marks.get(c.id);
    return mark ? { approved: "Marked approved", revise: "Marked for changes" }[mark.verdict] : states[settled(c)];
  };
  const badges = (c) => {
    const s = status(c);
    return (
      badge(kinds[c.kind], c.kind === "historical" ? "" : "observed") +
      (c.check
        ? badge(checks[c.check.verdict], { unsupported: "error", disputed: "warning", "single-source": "observed" }[c.check.verdict] ?? "")
        : "") +
      badge(c.confidence + " confidence", c.confidence === "low" ? "warning" : "") +
      badge(wording(c), s === "approved" ? "" : s === "revise" ? "error" : "warning")
    );
  };
  const citations = (c) =>
    c.cites.length
      ? "<ul>" +
        c.cites
          .map(
            (s) =>
              '<li><a href="' + e(s.url) + '" target="_blank" rel="noopener noreferrer">' + e(s.title) +
              "</a>" +
              (s.archive
                ? ' · <a href="' + e(s.archive) + '" target="_blank" rel="noopener noreferrer">archived copy</a>'
                : "") +
              "<br>“" + e(s.quote) + "”</li>",
          )
          .join("") +
        "</ul>"
      : "";
  const body = (c) =>
    "<p><strong>" + e(c.statement) + "</strong></p>" +
    (c.period || c.region
      ? "<small>" + e([c.period, c.region].filter(Boolean).join(" · ")) + "</small>"
      : "") +
    citations(c) +
    (c.check ? "<p>Evidence check · " + e(c.check.summary) + "</p>" : "") +
    "<p>In the game · " + e(c.departs) + "</p>" +
    // The game server sets this address for its owner. Downloads never have it.
    (globalThis.atlasDiscuss
      ? '<p><a class="claim-discuss" href="' + e(globalThis.atlasDiscuss.replace("{id}", encodeURIComponent(c.id))) +
        '" target="_blank" rel="noopener noreferrer">Discuss this claim ↗</a></p>'
      : "");
  const progress = () => {
    const n = marks.size;
    return n + (n === 1 ? " claim marked" : " claims marked");
  };

  const stopLink = (id) => act("stop:" + id, stopOf.get(id).title, "text");
  function met(c) {
    const [first, ...others] = trip?.meets[c.id] ?? [];
    if (!trip) return "";
    if (!first) return "<small>About the game as a whole</small>";
    const at = stopOf.get(first);
    return "<small>First met · " + (order === "journey" ? e(at.title) : stopLink(first)) + " · " + e(at.chapter) +
      (others.length ? "<br>Also comes up · " + others.slice(0, 4).map(stopLink).join(" ") + (others.length > 4 ? " and " + (others.length - 4) + " more" : "") : "") +
      "</small>";
  }
  function card(c) {
    const mark = marks.get(c.id);
    const uses = c.records.map((id) => nodeLink(id)).concat(c.planned.map((k) => e(k) + " (planned)"));
    return panel(
      row(badges(c)) +
        body(c) +
        met(c) +
        (c.options
          ? "<details><summary>Options · " + c.options.length + "</summary><ol>" +
            c.options.map((o) => "<li>" + e(o) + "</li>").join("") + "</ol></details>"
          : "") +
        "<details><summary>Used by · " + uses.length + "</summary><p>" + uses.join(" · ") + "</p></details>" +
        (c.note ? '<p class="claim-note">Asked for · ' + e(c.note) + "</p>" : "") +
        (reviewing
          ? '<div class="claim-review">' +
            row(
              act("approve:" + c.id, "Approve", mark?.verdict === "approved" ? "primary" : "", mark?.verdict === "approved") +
                act("revise:" + c.id, "Needs changes", mark?.verdict === "revise" ? "primary" : "", mark?.verdict === "revise") +
                (mark ? act("clear:" + c.id, "Clear") : ""),
            ) +
            (mark?.verdict === "revise"
              ? '<textarea data-claim-note="' + e(c.id) + '" maxlength="1000" rows="2" aria-label="What should change" placeholder="What should change?">' +
                e(mark.note) + "</textarea>"
              : "") +
            "</div>"
          : ""),
      "claim-card",
    );
  }
  const place = (c) => {
    const at = stopOf.get(trip?.meets[c.id]?.[0]);
    return at ? [at.title, at.chapter, ...at.quests.map((q) => titles.get(q))] : [];
  };
  // The main route in play order. Each stop holds the claims first met there.
  function timeline(list) {
    const ids = new Set(list.map((c) => c.id));
    const narrowed = list.length < claims.length;
    const all = trip.stops.map((s, i) => ({ ...s, n: i + 1 }))
      .concat({ id: "throughout", title: "Throughout the game", chapter: "", quests: [], records: [], claims: trip.throughout, n: 0 })
      .map((s) => ({ ...s, shown: s.claims.filter((id) => ids.has(id)).map((id) => byId.get(id)).sort((a, b) => doubt(a) - doubt(b)) }));
    const left = (s) => s.claims.filter((id) => status(byId.get(id)) === "open").length;
    if (!touched && !opened.size) {
      const next = all.find((s) => s.shown.length && left(s));
      if (next) opened.add(next.id);
    }
    const line = [];
    for (const s of all) {
      if (line.at(-1)?.chapter !== s.chapter) line.push({ chapter: s.chapter, stops: [] });
      line.at(-1).stops.push(s);
    }
    const map = '<nav class="journey-map" aria-label="Stops on the way">' +
      line.map((part) => "<div><b>" + e(part.chapter || "Everywhere") + "</b><p>" +
        part.stops.map((s) => {
          const open = left(s), total = s.claims.length;
          const note = s.title + " · " + (total ? total - open + " of " + total + " reviewed" : "no new claims");
          return '<button type="button" data-claim-action="stop:' + e(s.id) + '" class="dot ' +
            (!total ? "none" : open ? "" : "done") + (s.shown.length ? "" : " dim") + '" title="' + e(note) + '" aria-label="' + e(note) + '">' +
            (total || "") + "</button>";
        }).join("") + "</p></div>").join("") + "</nav>";
    const stop = (s) => {
      if (!s.shown.length && (narrowed || !s.quests.length)) return "";
      const names = s.quests.map((q) => titles.get(q)).filter(Boolean);
      const head = (s.n ? '<span class="stop-number">' + s.n + "</span> " : "") + "<strong>" + e(s.title) + "</strong>" +
        (s.shown.length ? "<small>" + s.shown.length + (s.shown.length === 1 ? " claim" : " claims") +
          (left(s) ? " · " + left(s) + " to review" : " · all reviewed") + "</small>" : "<small>no new claims</small>");
      const quests = names.length ? "<p><small>Quests · " + s.quests.map((q) => nodeLink(q)).join(" · ") + "</small></p>" : "";
      if (!s.shown.length) return '<li class="stop quiet" id="' + e(s.id) + '"><p>' + head + "</p></li>";
      const things = s.records.filter((id) => /^(material|plan|kit|item|good|enemy|project)/.test(id));
      return '<li class="stop" id="' + e(s.id) + '"><details data-stop="' + e(s.id) + '"' + (narrowed || opened.has(s.id) ? " open" : "") + "><summary>" + head + "</summary>" +
        quests +
        (things.length ? "<details><summary>New here · " + things.length + "</summary><p>" + things.map((id) => nodeLink(id)).join(" · ") + "</p></details>" : "") +
        '<div class="insights">' + s.shown.map(card).join("") + "</div></details></li>";
    };
    return map + line.map((part) => {
      const body = part.stops.map(stop).join("");
      return body && "<h3>" + e(part.chapter || "Everywhere") + '</h3><ol class="journey">' + body + "</ol>";
    }).join("") + (list.length ? "" : "<p>No matching records.</p>");
  }
  function matching() {
    const words = query.toLowerCase().trim();
    return claims
      .filter(
        (c) =>
          (!state || status(c) === state) &&
          (!kind || c.kind === kind) &&
          (!level || c.confidence === level) &&
          (!checked || c.check?.verdict === checked) &&
          (!words ||
            [c.id, c.statement, c.departs, c.period, c.region, ...place(c), ...c.records, ...c.planned, ...c.cites.map((s) => s.title)]
              .join(" ")
              .toLowerCase()
              .includes(words)),
      )
      .sort((a, b) => doubt(a) - doubt(b) || levels.indexOf(a.confidence) - levels.indexOf(b.confidence));
  }
  function view() {
    if (!claims.length) return panel("This snapshot predates the historical sources.");
    const list = matching();
    // Only a list narrowed to supported claims can be approved in one go.
    const batch = reviewing && checked === "supported" ? list.filter((c) => !c.reviewed && !marks.has(c.id)) : [];
    const open = claims.filter((c) => settled(c) === "open").length;
    return (
      panel(
        "<h3>" + (claims.length - open) + " of " + claims.length + " claims reviewed</h3>" +
          "<p>Each material, recipe, building, furnishing, animal and creature links to a claim about the real world, or is labelled simplified or invented. So does each step inside a recipe. Unreviewed claims were researched with sources but have not been checked by the game’s author. “Supported” means agents found independent sources that agree. It is not a review.</p>" +
          (trip && order === "journey" ? "<p>Stops follow one scripted playthrough of the main quests. Each claim sits where a player first meets what it is about, worked out from the game’s own locks and recipes. Some stops can be done in another order.</p>" : "") +
          "" +
          (dropped
            ? '<p class="claim-note">' + dropped + (dropped === 1 ? " earlier mark was" : " earlier marks were") + " dropped because the claim text has changed.</p>"
            : "") +
          (reviewing
            ? '<div class="claim-bar">' +
              row(
                "<strong>" + progress() + "</strong>" +
                  act("export", "Download review", "primary") +
                  act("mode", "Stop reviewing"),
              ) +
              "<p>Marks stay in this browser until you download them. Apply the file with <code>npm run claims:review -- FILE</code>.</p></div>"
            : act("mode", "Review claims")) +
          '<p id="claim-status-text" role="status">' + e(message) + "</p>",
      ) +
      row(
        '<h3 class="flex">' + list.length + (list.length === 1 ? " claim" : " claims") + "</h3>" +
          (trip
            ? act("order:journey", "In play order", order === "journey" ? "primary" : "", order === "journey") +
              act("order:doubt", "Most doubtful first", order === "doubt" ? "primary" : "", order === "doubt")
            : "") +
          (batch.length ? act("batch", "Approve these " + batch.length) : ""),
      ) +
      (order === "journey" ? timeline(list) : slice("claims", list, (part) => '<div class="insights">' + part.map(card).join("") + "</div>", 12))
    );
  }
  const options = (values) => Object.entries(values);
  const tools = () =>
    claims.length
      ? '<input type="search" id="claim-query" aria-label="Search sources" placeholder="Search claims, items or sources…" value="' + e(query) + '">' +
        select("claim-state", "Review status", [["", "Any status"], ...options(states)], state) +
        select("claim-check", "Evidence", [["", "Any evidence"], ...options(checks)], checked) +
        select("claim-kind", "Kind", [["", "All kinds"], ...options(kinds)], kind) +
        select("claim-level", "Confidence", [["", "Any confidence"], ...levels.map((k) => [k, k + " confidence"])], level)
      : "";
  function record(id) {
    const list = (byRecord[id] ?? []).map((k) => byId.get(k)).filter(Boolean);
    if (!list.length) return "";
    const [main, ...others] = list;
    return (
      '<div class="claim-record"><h3>Historical source</h3>' +
      row(badges(main)) +
      body(main) +
      others
        .map((c) => "<details><summary>" + e(kinds[c.kind]) + " context · " + e(wording(c)) + "</summary>" + body(c) + "</details>")
        .join("") +
      act("open:" + main.id, "See in Sources") +
      "</div>"
    );
  }
  function download() {
    const missing = [...marks.values()].filter((m) => m.verdict === "revise" && !m.note.trim());
    if (!marks.size || missing.length) {
      message = missing.length
        ? "Say what should change for " + missing.map((m) => m.id).join(", ") + "."
        : "Mark at least one claim first.";
      return ui.render();
    }
    message = "";
    const file = {
      format: "amberstory-claim-review",
      version: 1,
      marks: [...marks.values()].sort((a, b) => (a.id < b.id ? -1 : 1)),
    };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2) + "\n"], { type: "application/json" }));
    link.download = "amberstory-claim-review.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  document.addEventListener("click", (evt) => {
    const hit = evt.target.closest("[data-claim-action]");
    if (!hit) return;
    const [command, id] = hit.dataset.claimAction.split(":");
    if (command === "export") return download();
    message = "";
    if (command === "open") {
      state = kind = level = checked = "";
      query = id;
      order = "doubt";
      ui.go("Sources");
      return;
    }
    if (command === "stop") {
      opened.add(id);
      touched = true;
      if (order !== "journey" || !document.getElementById(id)) {
        order = "journey";
        state = kind = level = checked = query = "";
      }
      ui.go("Sources");
      const at = document.getElementById(id);
      at?.scrollIntoView({ block: "start" });
      at?.querySelector("summary")?.focus({ preventScroll: true });
      return;
    }
    if (command === "order") {
      order = id;
      ui.reset();
    } else if (command === "mode") reviewing = !reviewing;
    else if (command === "clear") marks.delete(id);
    else if (command === "batch")
      for (const c of matching()) {
        if (!c.reviewed && !marks.has(c.id) && c.check?.verdict === "supported")
          marks.set(c.id, { id: c.id, digest: c.digest, verdict: "approved", note: "" });
      }
    else
      marks.set(id, {
        id,
        digest: byId.get(id).digest,
        verdict: command === "approve" ? "approved" : "revise",
        note: command === "approve" ? "" : (marks.get(id)?.note ?? ""),
      });
    save();
    ui.render();
    // The buttons were rebuilt, so put keyboard focus back where it was.
    const next = command === "revise"
      ? document.querySelector('[data-claim-note="' + id + '"]')
      : document.querySelector('[data-claim-action="' + command + (id ? ":" + id : "") + '"]');
    next?.focus({ preventScroll: true });
  });
  // Redrawing after a mark keeps the reader's stops open. A filter opens every
  // match without changing them.
  document.addEventListener("click", (evt) => {
    const box = evt.target.closest("summary")?.parentElement;
    if (!box?.dataset.stop) return;
    touched = true;
    if (box.open) opened.delete(box.dataset.stop);
    else opened.add(box.dataset.stop);
  });
  document.addEventListener("change", (evt) => {
    const { id, value } = evt.target;
    if (id === "claim-state") state = value;
    else if (id === "claim-kind") kind = value;
    else if (id === "claim-level") level = value;
    else if (id === "claim-check") checked = value;
    else return;
    ui.reset();
    ui.render();
    document.getElementById(id).focus({ preventScroll: true });
  });
  document.addEventListener("input", (evt) => {
    const note = evt.target.dataset?.claimNote;
    if (note && marks.has(note)) {
      marks.get(note).note = evt.target.value;
      save();
    } else if (evt.target.id === "claim-query") {
      query = evt.target.value;
      ui.reset();
      document.querySelector("#output").innerHTML = view();
    }
  });
  return { view, tools, record };
};
