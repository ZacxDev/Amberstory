"use strict";
// The social study contains a synthetic roster, not a player's observations.
// Every bookmark selects by a bounded array index; names never enter paths.
globalThis.amberSocial = (
  data,
  { e, link, badge, panel, table, stats, num, source },
) => {
  if (!data) return null;
  const { residents, relationships, days, history, gossip, standing } = data;
  const tabs = new Map([
    ["relationships", "Relationships"],
    ["events", "Events"],
    ["reputation", "Reputation"],
    ["gossip", "Gossip"],
  ]);
  const names = new Map(residents.map((r, i) => [r.id, { ...r, index: i }]));
  let tab = "relationships",
    index = 0,
    day = 1;
  const title = () => tabs.get(tab);
  const path = (view, n = index) =>
    "social/" +
    view +
    (view === "gossip" ? "" : "/" + (view === "events" ? day : n));
  const apply = (parts) => {
    tab = tabs.has(parts[1]) ? parts[1] : "relationships";
    const n = Number(parts[2]);
    if (tab === "events")
      day = Number.isInteger(n) && n >= 1 && n <= days.length ? n : 1;
    else if (tab !== "gossip")
      index = Number.isInteger(n) && residents[n] ? n : 0;
  };
  const name = (id) =>
    link(path("relationships", names.get(id).index), e(names.get(id).name));
  const signed = (n) => e((n > 0 ? "+" : "") + num(n));
  const dimensions = ["trust", "affection", "respect", "fear"];
  const metrics = (s) =>
    stats(
      dimensions.map((k) => [k[0].toUpperCase() + k.slice(1), signed(s[k])]),
    );
  const selected = () => residents[index];
  const choose = () =>
    '<nav class="row social-roster" aria-label="Residents">' +
    residents
      .map((r, i) =>
        link(
          path(tab, i),
          e(r.name),
          "btn",
          r.role,
          i === index ? "true" : undefined,
        ),
      )
      .join("") +
    "</nav>";
  const attitudes = () =>
    relationships.filter((r) => r.subject === selected().id);
  const scores = () =>
    table(
      ["Observer", "Trust", "Affection", "Respect", "Fear", "Opinion"],
      attitudes().map((a) => [
        name(a.observer),
        ...dimensions.map((k) => signed(a[k])),
        e(a.label),
      ]),
    );
  function graph() {
    const focus = selected();
    const edge = attitudes();
    const coordinate = (i, r) => {
      const a = (i * 2 * Math.PI) / edge.length - Math.PI / 2;
      return [208 + Math.cos(a) * r, 187 + Math.sin(a) * r];
    };
    const node = (id, x, y, current = false) => {
      const p = names.get(id);
      const html =
        '<g transform="translate(' +
        x +
        " " +
        y +
        ')"><rect x="-49" y="-23" width="98" height="46" rx="14" />' +
        '<text text-anchor="middle" y="5">' +
        e(p.name) +
        "</text></g>";
      return current
        ? '<g class="focus">' + html + "</g>"
        : link(path("relationships", p.index), html, "", p.name);
    };
    const spokes = edge
      .map((a, i) => {
        const [x, y] = coordinate(i, 127);
        const [endX, endY] = coordinate(
          i,
          edge.length === 4 && i % 2 ? 56 : 34,
        );
        const [midX, labelY] = coordinate(
          i,
          edge.length === 4 && i % 2 ? 76 : 72,
        );
        const midY = labelY - (edge.length === 4 && i % 2 ? 16 : 0);
        const color =
          a.trust > 0 ? "--incoming" : a.trust < 0 ? "--outgoing" : "--muted";
        return (
          '<g style="color:var(' +
          color +
          ')"><path d="M' +
          x +
          " " +
          y +
          " L" +
          endX +
          " " +
          endY +
          '" stroke="currentColor" stroke-width="2" marker-end="url(#social-arrow)"/>' +
          '<rect x="' +
          (midX - 19) +
          '" y="' +
          (midY - 10) +
          '" width="38" height="20" rx="5" fill="var(--paper)"/>' +
          '<text text-anchor="middle" x="' +
          midX +
          '" y="' +
          (midY + 5) +
          '" fill="currentColor">' +
          signed(a.trust) +
          "</text></g>"
        );
      })
      .join("");
    return (
      '<svg class="social-network" viewBox="0 0 416 374" role="group" aria-label="Trust in ' +
      e(focus.name) +
      ' at the end of the month">' +
      '<defs><marker id="social-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6z" fill="var(--muted)"/></marker></defs>' +
      spokes +
      edge.map((a, i) => node(a.observer, ...coordinate(i, 145))).join("") +
      node(focus.id, 208, 187, true) +
      "</svg>"
    );
  }
  function network() {
    const focus = selected();
    return (
      choose() +
      '<div class="social-pair">' +
      panel(
        "<h3>Who trusts " +
          e(focus.name) +
          "?</h3><p>Arrows point from the observer to the person they judge. Select a name to change the focus.</p>" +
          graph(),
      ) +
      panel(
        "<h3>How trust changed</h3><p>Day 1 through day " +
          days.length +
          ". Each person can remember a different set of events.</p>" +
          attitudes()
            .map((a) => {
              const reverse = relationships.find(
                (b) => b.observer === a.subject && b.subject === a.observer,
              );
              return (
                '<div class="social-direction"><strong>' +
                name(a.observer) +
                " → " +
                e(focus.name) +
                "</strong>" +
                badge(a.label) +
                "<div>Trust " +
                signed(a.initial) +
                " → " +
                signed(a.trust) +
                "</div><small>In return, " +
                e(focus.name) +
                " has " +
                signed(reverse.trust) +
                " trust in " +
                e(names.get(a.observer).name) +
                ".</small></div>"
              );
            })
            .join("") +
          "<p>" +
          link(path("reputation"), "Compare all four scores →") +
          "</p>",
      ) +
      "</div>"
    );
  }
  function events() {
    const entries = history.filter((a) => a.day === day);
    const highest = Math.max(1, ...days.map((d) => d.events));
    const timeline =
      '<nav class="social-days" aria-label="Choose a day">' +
      days
        .map((d) =>
          link(
            "social/events/" + d.day,
            '<span style="height:' +
              Math.round((32 * d.events) / highest) +
              'px"></span>' +
              d.day,
            "",
            d.events + " incidents",
            day === d.day ? "date" : undefined,
          ),
        )
        .join("") +
      "</nav>";
    return (
      panel(
        "<h3>Resident incidents by day</h3><p>Choose a day. A bar counts original incidents between these residents. Sharing an account does not create a second incident.</p>" +
          timeline,
      ) +
      panel(
        "<h3>Day " +
          day +
          " · " +
          entries.length +
          " incidents</h3><p>" +
          days[day - 1].participants +
          " participants. The game retained " +
          e(data.retained) +
          " local incidents at month end. This log includes earlier events as well.</p>" +
          (entries.length
            ? table(
                ["Tick", "Actor", "Event", "Target", "ID"],
                entries.map((a) => [
                  e(a.tick),
                  name(a.actor),
                  e(a.kind),
                  name(a.target),
                  "#" + e(a.id),
                ]),
              )
            : "<p>No incidents recorded.</p>"),
      )
    );
  }
  function reputation() {
    const record = standing.find((r) => r.subject === selected().id);
    return (
      choose() +
      panel(
        '<div class="social-standing"><h3>' +
          e(selected().name) +
          " in " +
          e(data.town) +
          "</h3><p>" +
          badge(record.label) +
          " · Known by " +
          e(record.known) +
          " in town</p>" +
          metrics(record) +
          "</div>",
      ) +
      panel(
        "<h3>Individual opinions</h3><p>The town averages each score across people who have formed an opinion, then rounds it. These are the individual scores at the end of the month.</p>" +
          scores() +
          "<p>" +
          link(path("relationships"), "View trust on the graph") +
          "</p>",
      )
    );
  }
  function chain() {
    return (
      panel(
        "<h3>One incident, two witnesses</h3><p>In a separate run, the founder harms " +
          e(gossip.target) +
          ". " +
          e(gossip.first) +
          " and " +
          e(gossip.second) +
          " witness it. " +
          e(gossip.listener) +
          " returns to hear their accounts.</p>" +
          '<ol class="social-chain">' +
          gossip.stages
            .map(
              (s) =>
                "<li><strong>" +
                e(s.name) +
                "</strong><p>" +
                e(
                  s.via
                    ? s.via + " → " + gossip.listener
                    : gossip.listener + " is away",
                ) +
                "</p>" +
                badge(s.source) +
                "<dl><dt>Confidence</dt><dd>" +
                e(num(s.confidence)) +
                "%</dd><dt>Trust in founder</dt><dd>" +
                signed(s.trust) +
                "</dd><dt>Memories</dt><dd>" +
                e(s.copies) +
                "</dd></dl></li>",
            )
            .join("") +
          "</ol>",
      ) +
      panel(
        "<h3>Where the report went</h3><p>" +
          e(gossip.first) +
          " → " +
          e(gossip.listener) +
          " → " +
          e(gossip.relay.name) +
          " · " +
          e(gossip.relay.confidence) +
          "% confidence in the second-hand account.</p>" +
          data.checks
            .filter(
              (c) =>
                ![
                  "social-month",
                  "social-reputation",
                  "social-retention",
                ].includes(c.id),
            )
            .map(
              (c) =>
                "<p>" +
                badge(c.status) +
                " <strong>" +
                e(c.title) +
                "</strong> " +
                e(c.detail) +
                "</p>",
            )
            .join(""),
      )
    );
  }
  function view() {
    const menu =
      '<nav class="row social-tabs" aria-label="Social views">' +
      [...tabs]
        .map(([id, text]) =>
          link(path(id), text, "btn", "", tab === id ? "page" : undefined),
        )
        .join("") +
      "</nav>";
    const note =
      tab === "gossip"
        ? "Controlled witness study"
        : "One month in " +
          e(data.town) +
          " · " +
          residents.length +
          " residents · " +
          history.length +
          " incidents";
    return (
      menu +
      '<div class="eyebrow">' +
      note +
      " · Seed " +
      e(data.seed) +
      "</div>" +
      { relationships: network, events, reputation, gossip: chain }[tab]() +
      panel(
        "<h3>How to read this study</h3><p>The month uses the town preset with residents in speaking range. The founder stays away. Only the social clock runs, once every " +
          e(data.period) +
          " ticks. Food, movement and combat stay fixed. Gossip uses a separate copy with one deliberately introduced incident.</p>" +
          '<div class="row">' +
          link("map/system:social", "Mechanics map") +
          link("simulations/sim:social-month", "Daily measurements") +
          link("health", "Health checks") +
          source("atlas-tools/social-study.ts") +
          "</div>",
      )
    );
  }
  return { view, apply, title, address: () => path(tab) };
};
