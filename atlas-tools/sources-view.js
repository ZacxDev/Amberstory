"use strict";
// The Sources tab, the source panel on each record, and the optional review.
// Marks stay in this browser until they are exported.
globalThis.amberSources = (snapshot, ui) => {
  const { e, badge, panel, row, select, nodeLink, slice, link, desk } = ui;
  const claims = snapshot.claims ?? [];
  const byRecord = snapshot.claimsByRecord ?? {};
  const byId = new Map(claims.map((c) => [c.id, c]));
  const kinds = { historical: "Historical", abstraction: "Simplified", fiction: "Invented" };
  const states = { open: "Unreviewed", approved: "Reviewed", revise: "Needs changes" };
  const levels = ["low", "medium", "high"];
  const checks = { unsupported: "Not supported", disputed: "Disputed", "single-source": "One source", supported: "Supported" };
  const acts = {
    keep: "Keep as is", claim: "Correct this record", text: "Change the wording in the game", game: "Change the game",
  };
  const asks = (c) => (c.advice && c.advice.act !== "keep" ? acts[c.advice.act] + ": " + c.advice.advice : "");
  const plans = {
    "": "All", change: "Suggested changes", keep: "No change suggested",
  };
  const planned = (c) => (!c.advice ? "" : c.advice.act === "keep" ? "keep" : "change");
  const doubt = (c) => (c.check ? Object.keys(checks).indexOf(c.check.verdict) : 4);
  // Older snapshots have no journey and keep the plain list.
  const trip = snapshot.claimJourney;
  const titles = new Map(snapshot.nodes.map((n) => [n.id, n.label]));
  const stopOf = new Map((trip?.stops ?? []).map((s, i) => [s.id, { ...s, n: i + 1 }]));
  const opened = new Set();
  let order = trip ? "journey" : "doubt", touched = false, focus = "", plan = "", last = "", more = false;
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
  // The served Atlas saves every change with the game, so reviewing is always on.
  if (desk) reviewing = true;
  const save = (id) => {
    if (desk) return desk.mark(id, marks.get(id));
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
  const evidence = (c) =>
    badge(kinds[c.kind], c.kind === "historical" ? "" : "observed") +
    (c.check
      ? badge(checks[c.check.verdict], { unsupported: "error", disputed: "warning", "single-source": "observed" }[c.check.verdict] ?? "")
      : "") +
    badge(c.confidence + " confidence", c.confidence === "low" ? "warning" : "");
  const reviewed = (c) => {
    const s = status(c);
    return badge(wording(c), s === "approved" ? "" : s === "revise" ? "error" : "warning");
  };
  const badges = (c) => (c.advice ? "" : evidence(c)) + reviewed(c);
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
  const discuss = (c) =>
    desk?.chat ? '<p><button type="button" data-desk="discuss" data-claim="' + e(c.id) + '">💬 Discuss this claim</button></p>' :
    // The game server sets this address for its owner. Downloads never have it.
    globalThis.atlasDiscuss
      ? '<p><a class="claim-discuss" href="' + e(globalThis.atlasDiscuss.replace("{id}", encodeURIComponent(c.id))) +
        '" target="_blank" rel="noopener noreferrer">Discuss this claim ↗</a></p>'
      : "";
  // The served copy names each claim's page on Tangent, where its review mark is set.
  const tangent = (c) =>
    globalThis.atlasTangent?.[c.id]
      ? '<p><a class="claim-tangent" href="' + e(globalThis.atlasTangent[c.id]) +
        '" target="_blank" rel="noopener noreferrer">Review in Tangent ↗</a></p>'
      : "";
  const proof = (c) =>
    "<p><strong>" + e(c.statement) + "</strong></p>" +
    (c.period || c.region
      ? "<small>" + e([c.period, c.region].filter(Boolean).join(" · ")) + "</small>"
      : "") +
    citations(c) +
    (c.check ? "<p>Evidence check · " + e(c.check.summary) + "</p>" : "") +
    "<p>In the game · " + e(c.departs) + "</p>";
  const suggestion = (c) =>
    '<div class="suggestion ' + c.advice.act + '"><b>Suggestion · ' + e(acts[c.advice.act]) + "</b><p>" + e(c.advice.advice) + "</p></div>";
  // The plain summary and the suggestion first, then the exact claim and its
  // sources. Snapshots from before the advice show the claim itself.
  const body = (c, open = false) =>
    (c.advice
      ? "<p>" + e(c.advice.short) + "</p>" + suggestion(c) +
        '<details class="proof"' + (open ? " open" : "") + "><summary>The exact claim" +
        (c.cites.length ? " and " + (c.cites.length === 1 ? "its source" : c.cites.length + " quotes from its sources") : "") + "</summary>" +
        row(evidence(c)) + proof(c) + "</details>"
      : proof(c)) + discuss(c) + tangent(c);
  const progress = () => {
    const n = marks.size;
    return n + (n === 1 ? " claim marked" : " claims marked");
  };

  const savedText = () =>
    desk.failed ? "Not saved yet. " + desk.failed + " Keep this page open."
      : desk.pending ? "Saving…"
      : marks.size ? "Saved on this computer. Ask Claude to look at your feedback when you are ready."
      : "Your answers are saved on this computer as you go.";
  const stopLink = (id) => link("quests/" + id, stopOf.get(id).n + " " + e(stopOf.get(id).title), "");
  function met(c) {
    const [first, ...others] = trip?.meets[c.id] ?? [];
    if (!trip) return "";
    if (!first) return "<small>About the game as a whole</small>";
    const at = stopOf.get(first);
    return "<small>First met · " + stopLink(first) + " · " + e(at.chapter) +
      (others.length ? "<br>Also comes up · " + others.slice(0, 4).map(stopLink).join(", ") + (others.length > 4 ? " and " + (others.length - 4) + " more" : "") : "") +
      "</small>";
  }
  const title = (c) => c.advice?.title ?? c.id.replaceAll("-", " ").replace(/^./, (k) => k.toUpperCase());
  function review(c) {
    const mark = marks.get(c.id), ask = asks(c), revising = mark?.verdict === "revise";
    const asked = revising && ask && mark.note.includes(ask);
    return '<div class="claim-review">' +
      row(
        (ask ? act("ask:" + c.id, "Ask for this change", asked ? "primary" : "", !!asked) : "") +
          act("approve:" + c.id, "Approve as it is", mark?.verdict === "approved" ? "primary" : "", mark?.verdict === "approved") +
          act("revise:" + c.id, "Something else…", revising && !asked ? "primary" : "", revising && !asked) +
          (mark ? act("clear:" + c.id, "Clear") : ""),
      ) +
      (revising
        ? '<textarea data-claim-note="' + e(c.id) + '" maxlength="1000" rows="3" aria-label="What should change" placeholder="What should change?">' +
          e(mark.note) + "</textarea>" + (desk ? row(desk.mic('[data-claim-note="' + c.id + '"]') + '<small class="mic" role="status"></small>') : "")
        : "") + "</div>";
  }
  function card(c, open = false) {
    const uses = c.records.map((id) => nodeLink(id)).concat(c.planned.map((k) => e(k) + " (planned)"));
    return panel(
      row(badges(c)) +
        "<h4>" + (open ? e(title(c)) : link("sources/claim/" + c.id, e(title(c)))) + "</h4>" +
        body(c, open) +
        (reviewing || open ? review(c) : "") +
        (c.note ? '<p class="claim-note">Asked for · ' + e(c.note) + "</p>" : "") +
        met(c) +
        (c.options
          ? "<details" + (open ? " open" : "") + "><summary>Other options · " + c.options.length + "</summary><ol>" +
            c.options.map((o, i) => "<li>" + e(o) + (reviewing || open ? " " + act("option:" + c.id + ":" + i, "Ask for this", "small") : "") + "</li>").join("") + "</ol></details>"
          : "") +
        "<details" + (open ? " open" : "") + "><summary>Used by · " + uses.length + "</summary><p>" + uses.join(" · ") + "</p></details>",
      "claim-card",
    );
  }
  const place = (c) => {
    const at = stopOf.get(trip?.meets[c.id]?.[0]);
    return at ? [title(c), at.title, at.chapter, ...at.quests.map((q) => titles.get(q))] : [];
  };
  // The main route in play order. Each stop holds the claims first met there.
  function timeline(list) {
    const ids = new Set(list.map((c) => c.id));
    const narrowed = list.length < claims.length;
    const all = trip.stops.map((s, i) => ({ ...s, n: i + 1 }))
      .concat({ id: "throughout", title: "Throughout the game", chapter: "", quests: [], records: [], claims: trip.throughout, n: 0 })
      .map((s) => ({ ...s, shown: s.claims.filter((id) => ids.has(id)).map((id) => byId.get(id)).sort((a, b) => planned(a).localeCompare(planned(b)) || doubt(a) - doubt(b)) }));
    const left = (s) => s.claims.filter((id) => status(byId.get(id)) === "open").length;
    const todo = (s) => s.shown.filter((c) => status(c) === "open").length;
    if (!touched && !opened.size) {
      const next = all.find((s) => s.shown.length && left(s));
      if (next) opened.add(next.id);
    }
    const line = [];
    for (const s of all) {
      if (line.at(-1)?.chapter !== (s.part ?? s.chapter)) line.push({ chapter: s.part ?? s.chapter, stops: [] });
      line.at(-1).stops.push(s);
    }
    const map = '<nav class="journey-map" aria-label="Stops on the way">' +
      line.map((part) => "<div><b>" + e(part.chapter || "Everywhere") + "</b><p>" +
        part.stops.map((s) => {
          const open = left(s), total = s.claims.length;
          const note = s.title + " · " + (total ? total - open + " of " + total + " reviewed" : "no new claims");
          return '<button type="button" data-claim-action="stop:' + e(s.id) + '" class="dot ' +
            (!total ? "none" : open ? "" : "done") + (s.shown.length ? "" : " dim") + '" title="' + e(note) + '" aria-label="' + e(note) + '">' +
            ((narrowed ? s.shown.length : total) || "") + "</button>";
        }).join("") + "</p></div>").join("") + "</nav>";
    const stop = (s) => {
      if (!s.shown.length && (narrowed || !s.quests.length)) return "";
      const names = s.quests.map((q) => titles.get(q)).filter(Boolean);
      const head = (s.n ? '<span class="stop-number">' + s.n + "</span> " : "") + "<strong>" + e(s.title) + "</strong>" +
        (s.shown.length ? "<small>" + s.shown.length + (s.shown.length === 1 ? " claim" : " claims") +
          (todo(s) ? " · " + todo(s) + " to review" : " · all reviewed") + "</small>" : "<small>no new claims</small>");
      const quests = names.length ? "<p><small>Quests · " + e(names.join(" · ")) + "</small><br>" + link("quests/" + s.id, "See this stop in Quests") + "</p>" : "";
      if (!s.shown.length) return '<li class="stop quiet" id="' + e(s.id) + '"><p>' + head + "</p></li>";
      return '<li class="stop" id="' + e(s.id) + '"><details data-stop="' + e(s.id) + '"' + (narrowed || opened.has(s.id) ? " open" : "") + "><summary>" + head + "</summary>" +
        quests +
        '<div class="insights">' + s.shown.map((c) => card(c)).join("") + "</div></details></li>";
    };
    return map + line.map((part) => {
      const body = part.stops.map(stop).join("");
      return body && "<h3>" + e(part.chapter || "Everywhere") + '</h3><ol class="journey">' + body + "</ol>";
    }).join("") + (list.length ? "" : "<p>No matching records.</p>");
  }
  // Everything but the row of suggestion tabs, which counts from it.
  function matching(tab = plan) {
    const words = query.toLowerCase().trim();
    return claims
      .filter(
        (c) =>
          (!state || status(c) === state) &&
          (!kind || c.kind === kind) &&
          (!level || c.confidence === level) &&
          (!checked || c.check?.verdict === checked) &&
          (!tab || planned(c) === tab) &&
          (!words ||
            [c.id, c.advice?.short, c.advice?.advice, c.statement, c.departs, c.period, c.region, ...place(c), ...c.records, ...c.planned, ...c.cites.map((s) => s.title)]
              .join(" ")
              .toLowerCase()
              .includes(words)),
      )
      .sort((a, b) => doubt(a) - doubt(b) || levels.indexOf(a.confidence) - levels.indexOf(b.confidence));
  }
  const reviewBar = () =>
    (dropped
      ? '<p class="claim-note">' + dropped + (dropped === 1 ? " earlier mark was" : " earlier marks were") + " dropped because the claim text has changed.</p>"
      : "") +
    (desk
      ? "<p><strong>" + progress() + '</strong> · <span class="desk-saved">' + e(savedText()) + "</span></p>"
      : reviewing
      ? '<div class="claim-bar">' +
        row(
          "<strong>" + progress() + "</strong>" +
            act("export", "Download review", "primary") +
            act("mode", "Stop reviewing"),
        ) +
        "<p>Marks stay in this browser until you download them. Apply the file with <code>npm run claims:review -- FILE</code>.</p></div>"
      : act("mode", "Review claims", "primary")) +
    '<p id="claim-status-text" role="status">' + e(message) + "</p>";
  // One claim by itself, with a way through the rest of the same list.
  function single() {
    const c = byId.get(focus), list = sequence(), i = list.indexOf(c);
    const step = (to, text, cls) => (to ? link("sources/claim/" + to.id, text, "btn " + cls) : "");
    return row(
      '<span class="flex">' + (i < 0 ? "" : "Claim " + (i + 1) + " of " + list.length) + "</span>" +
        (i < 0 ? "" : step(list[i - 1], "‹ Previous", "") + step(list[i + 1], "Next ›", "primary")),
    ) + card(c, true) + panel(reviewBar());
  }
  const sequence = () => {
    const list = matching();
    if (order !== "journey") return list;
    const at = (c) => stopOf.get(trip.meets[c.id]?.[0])?.n ?? 99;
    return list.sort((a, b) => at(a) - at(b));
  };
  function view() {
    if (!claims.length) return panel("This snapshot predates the historical sources.");
    if (focus) return single();
    const list = matching(), all = matching("");
    // Only a list narrowed to supported claims can be approved in one go, and
    // never one where a change is suggested.
    const batch = reviewing && checked === "supported" ? list.filter(batchable) : [];
    const open = claims.filter((c) => settled(c) === "open").length;
    return (
      panel(
        "<h3>" + (claims.length - open) + " of " + claims.length + " claims reviewed</h3>" +
          "<p>Each card compares something in the game with the real world and suggests what to do. The suggestions come from the agents who gathered the sources. Nothing changes until the game’s author reviews it.</p>" +
          "<details><summary>How this works</summary><p>Each material, recipe, building, furnishing, animal and creature links to a claim about the real world, or is labelled simplified or invented. So does each step inside a recipe. “Supported” means agents found independent sources that agree. It is not a review.</p>" +
          (trip ? "<p>In play order, stops follow one scripted playthrough of the main quests. Each claim sits where a player first meets what it is about, worked out from the game’s own locks and recipes. Some stops can be done in another order.</p>" : "") + "</details>" +
          reviewBar(),
      ) +
      row(
        Object.entries(plans).map(([k, name]) => act("plan:" + k, name + " · " + (k ? all.filter((c) => planned(c) === k).length : all.length), plan === k ? "active" : "", plan === k)).join("") +
          '<span class="flex"></span>' +
          (trip
            ? act("order:journey", "In play order", order === "journey" ? "active" : "", order === "journey") +
              act("order:doubt", "Most doubtful first", order === "doubt" ? "active" : "", order === "doubt")
            : "") +
          (batch.length ? act("batch", "Approve these " + batch.length) : ""),
      ) +
      (order === "journey" ? timeline(list) : slice("claims", list, (part) => '<div class="insights">' + part.map((c) => card(c)).join("") + "</div>", 12))
    );
  }
  const batchable = (c) => !c.reviewed && !marks.has(c.id) && c.check?.verdict === "supported" && planned(c) !== "change";
  const options = (values) => Object.entries(values);
  const tools = () =>
    claims.length && !focus
      ? '<input type="search" id="claim-query" aria-label="Search sources" placeholder="Search claims, items or sources…" value="' + e(query) + '">' +
        select("claim-state", "Review status", [["", "Any status"], ...options(states)], state) +
        '<details class="more"' + (more || checked || kind || level ? " open" : "") + "><summary>Evidence filters</summary>" +
        select("claim-check", "Evidence", [["", "Any evidence"], ...options(checks)], checked) +
        select("claim-kind", "Kind", [["", "All kinds"], ...options(kinds)], kind) +
        select("claim-level", "Confidence", [["", "Any confidence"], ...levels.map((k) => [k, k + " confidence"])], level) + "</details>"
      : "";
  // What the address bar says about this tab, and back.
  const fields = () => ({ order: order === (trip ? "journey" : "doubt") ? "" : order, show: plan, status: state, evidence: checked, kind, level, q: query, stop: order === "journey" ? last : "" });
  function address() {
    if (focus) return "sources/claim/" + focus;
    const set = Object.entries(fields()).filter(([, v]) => v);
    return "sources" + (set.length ? "?" + new URLSearchParams(set) : "");
  }
  function apply(parts, params) {
    message = "";
    focus = parts[1] === "claim" && byId.has(parts[2]) ? parts[2] : "";
    // A single claim keeps the list it was opened from.
    if (focus) return;
    const one = (key, allowed) => (Object.hasOwn(allowed, params.get(key) ?? "") ? params.get(key) ?? "" : "");
    order = trip && params.get("order") !== "doubt" ? "journey" : "doubt";
    plan = one("show", plans);
    state = one("status", states);
    checked = one("evidence", checks);
    kind = one("kind", kinds);
    level = levels.includes(params.get("level")) ? params.get("level") : "";
    query = params.get("q") ?? "";
    last = stopOf.has(params.get("stop")) ? params.get("stop") : "";
    if (last) {
      opened.add(last);
      touched = true;
    }
  }
  // Short links from a thing in the Quests tab to its claims.
  const basis = (id) => {
    const list = (byRecord[id] ?? []).map((k) => byId.get(k)).filter(Boolean);
    if (!list.length) return "";
    const line = (c) => "<li>" + link("sources/claim/" + c.id, e(title(c))) + " · <small>" + e(c.advice ? acts[c.advice.act] : wording(c)) + "</small></li>";
    return "<h4>Real-world basis</h4>" + (list[0].advice ? "<p>" + e(list[0].advice.short) + "</p>" : "") +
      "<ul>" + list.slice(0, 3).map(line).join("") + "</ul>" +
      (list.length > 3 ? "<details><summary>" + (list.length - 3) + " more</summary><ul>" + list.slice(3).map(line).join("") + "</ul></details>" : "");
  };
  const cardsFor = (ids) => '<div class="insights">' + ids.map((id) => byId.get(id)).sort((a, b) => planned(a).localeCompare(planned(b)) || doubt(a) - doubt(b)).map((c) => card(c)).join("") + "</div>";
  const crumb = (id) => ({ title: title(byId.get(id)), stop: stopOf.get(trip?.meets[id]?.[0]) });
  function record(id) {
    const list = (byRecord[id] ?? []).map((k) => byId.get(k)).filter(Boolean);
    if (!list.length) return "";
    const [main, ...others] = list;
    return (
      '<div class="claim-record"><h3>Historical source</h3>' +
      row(badges(main)) +
      (main.advice ? "<h4>" + e(title(main)) + "</h4>" : "") +
      body(main) +
      others
        .map((c) => "<details><summary>" + e(c.advice ? title(c) : kinds[c.kind] + " context") + " · " + e(wording(c)) + "</summary>" + body(c) + "</details>")
        .join("") +
      link("sources/claim/" + main.id, "Review this claim", "btn") +
      "</div>"
    );
  }
  function download() {
    const missing = [...marks.values()].filter((m) => m.verdict === "revise" && !m.note.trim());
    if (!marks.size || missing.length) {
      message = missing.length
        ? "Say what should change for " + missing.map((m) => "“" + title(byId.get(m.id)) + "”").join(", ") + "."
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
    const [command, id, nth] = hit.dataset.claimAction.split(":");
    if (command === "export") return download();
    message = "";
    if (command === "stop") {
      opened.add(id);
      last = id;
      touched = true;
      if (order !== "journey" || !document.getElementById(id)) {
        order = "journey";
        state = kind = level = checked = query = plan = "";
      }
      ui.go("Sources");
      const at = document.getElementById(id);
      at?.scrollIntoView({ block: "start" });
      at?.querySelector("summary")?.focus({ preventScroll: true });
      return;
    }
    if (command === "order") {
      order = id;
      last = "";
      ui.reset();
    } else if (command === "plan") {
      plan = id;
      ui.reset();
    } else if (command === "mode") reviewing = !reviewing;
    else if (command === "clear") marks.delete(id);
    else if (command === "batch")
      for (const c of matching()) {
        if (batchable(c))
          marks.set(c.id, { id: c.id, digest: c.digest, verdict: "approved", note: "" });
      }
    else if (command === "ask" || command === "option") {
      // Add to a note already typed instead of replacing it.
      const c = byId.get(id), text = command === "ask" ? asks(c) : c.options[nth];
      const old = marks.get(id)?.note.trim() ?? "";
      marks.set(id, { id, digest: c.digest, verdict: "revise", note: old.includes(text) ? old : [old, text].filter(Boolean).join("\n").slice(0, 1000) });
    } else
      marks.set(id, {
        id,
        digest: byId.get(id).digest,
        verdict: command === "approve" ? "approved" : "revise",
        note: command === "approve" ? "" : (marks.get(id)?.note ?? ""),
      });
    // Marking the one claim on show starts a review.
    if (["approve", "revise", "ask", "option"].includes(command)) reviewing = true;
    if (command === "batch") for (const m of marks.values()) save(m.id);
    else save(id);
    ui.render();
    // The buttons were rebuilt, so put keyboard focus back where it was.
    const next = command === "revise"
      ? document.querySelector('[data-claim-note="' + id + '"]')
      : document.querySelector('[data-claim-action="' + [command, id, nth].filter((k) => k !== undefined).join(":") + '"]');
    next?.focus({ preventScroll: true });
  });
  // Redrawing after a mark keeps the reader's stops open. A filter opens every
  // match without changing them.
  document.addEventListener("click", (evt) => {
    const box = evt.target.closest("summary")?.parentElement;
    if (box?.classList.contains("more")) more = !box.open;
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
      save(note);
    } else if (evt.target.id === "claim-query") {
      query = evt.target.value;
      ui.reset();
      document.querySelector("#output").innerHTML = view();
      ui.sync();
    }
  });
  function saved() {
    for (const at of document.querySelectorAll(".desk-saved")) at.textContent = savedText();
    // Dictate appears once the study service has answered.
    if (desk.dictation && !document.querySelector('main [data-desk="dictate"]') && document.querySelector("main [data-claim-note]")
      && !document.activeElement?.dataset.claimNote) ui.render();
  }
  if (desk) {
    // The tutor's suggestion joins the note on that claim.
    desk.keep = (id, text) => {
      const c = byId.get(id), old = marks.get(id)?.note.trim() ?? "";
      marks.set(id, { id, digest: c.digest, verdict: "revise", note: [old, text].filter(Boolean).join("\n").slice(0, 1000) });
      save(id);
      ui.render();
    };
    desk.load().then((list) => {
      const local = [...marks.values()];
      marks.clear();
      dropped = 0;
      for (const m of list) {
        if (byId.get(m.id)?.digest === m.digest) marks.set(m.id, m);
        else dropped++;
      }
      // Marks made before the game saved them move over once.
      for (const m of local)
        if (!marks.has(m.id)) {
          marks.set(m.id, m);
          save(m.id);
        }
      try {
        localStorage.removeItem(storeKey);
      } catch {}
      ui.render();
    }, (error) => {
      message = "Your saved feedback could not be read. " + error.message;
      ui.render();
    });
  }
  return { saved, claim: (id) => ({ title: title(byId.get(id)), advice: byId.get(id).advice }), view, tools, record, basis, cards: cardsFor, address, apply, crumb };
};
