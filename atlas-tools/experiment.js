// Shared by the self-contained report and Node tests. Never execute scenario code.
(() => {
  const sessions = new WeakMap();
  const key = (s) =>
    typeof s === "string" &&
    /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/.test(s) &&
    !(s in Object.prototype);
  const count = (n) => Number.isSafeInteger(n) && n > 0 && n <= 1000000;
  const fields = (value, names) =>
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).every((k) => names.includes(k));
  function catalog(snapshot) {
    return snapshot.nodes
      .filter((n) => n.kind === "recipe" || n.kind === "kit")
      .map(({ id, label, details: d }) => ({
        id,
        label,
        output: d.output ?? null,
        cost: d.cost,
        ticks: d.ticks,
        amount: d.amount ?? 1,
      }));
  }
  function validate(scenario, base) {
    if (
      !fields(scenario, ["version", "sourceHash", "recipes"]) ||
      scenario.version !== 1 ||
      !Array.isArray(scenario.recipes) ||
      scenario.recipes.length > 150 ||
      (scenario.sourceHash !== undefined &&
        typeof scenario.sourceHash !== "string")
    )
      throw Error("Choose a version 1 scenario with up to 150 recipe edits.");
    const seen = new Set();
    for (const r of scenario.recipes) {
      if (
        !fields(r, ["id", "label", "output", "ticks", "amount", "cost"]) ||
        typeof r.id !== "string" ||
        seen.has(r.id)
      )
        throw Error("Invalid or duplicate recipe.");
      seen.add(r.id);
      const original = base.find((b) => b.id === r.id);
      if (
        original
          ? original.label !== r.label || original.output !== r.output
          : !r.id.startsWith("draft:") ||
            !key(r.id.slice(6)) ||
            !key(r.output) ||
            typeof r.label !== "string" ||
            !r.label.trim() ||
            r.label.length > 72
      )
        throw Error(
          "Check recipe identity and output. New keys must start with a letter and use letters, numbers or underscores.",
        );
      if (!count(r.ticks) || !count(r.amount) || (!r.output && r.amount !== 1))
        throw Error(
          "Use positive whole yields and positive times in steps of 0.05 seconds, up to 1 million ticks.",
        );
      if (
        !r.cost ||
        typeof r.cost !== "object" ||
        Array.isArray(r.cost) ||
        !Object.keys(r.cost).length ||
        Object.keys(r.cost).length > 32 ||
        !Object.entries(r.cost).every(([k, n]) => key(k) && count(n))
      )
        throw Error(
          "Use 1–32 material keys with positive whole quantities, up to 1 million.",
        );
    }
  }

  // Same producer priority and batch rounding as production.ts. Draft alternatives
  // follow established producers so introducing a choice cannot silently replace one.
  function model(snapshot, recipes) {
    const sources = new Set(
      snapshot.edges
        .filter(
          (e) =>
            ["yields", "rewards"].includes(e.kind) &&
            e.to.startsWith("material:"),
        )
        .map((e) => e.to.slice(9)),
    );
    const producers = new Map();
    const priority = (r) =>
      r.id.startsWith("recipe:hand:") ? 0 : r.id.startsWith("draft:") ? 2 : 1;
    for (const r of [...recipes].sort(
      (a, b) => priority(a) - priority(b) || (a.id < b.id ? -1 : 1),
    )) {
      if (!r.output) continue;
      if (!producers.has(r.output)) producers.set(r.output, []);
      producers.get(r.output).push(r);
    }
    const plans = new Map();
    for (const root of recipes) {
      const raw = new Map(),
        stock = new Map(),
        path = [],
        steps = [],
        choices = new Set();
      let ticks = 0,
        calls = 0;
      const guard = (n) => {
        if (!Number.isSafeInteger(n))
          throw Error("Calculation exceeds safe integer range");
        return n;
      };
      function visit(r, runs) {
        if (++calls > 1500) throw Error("Expansion limit reached");
        if (path.includes(r.id))
          throw Error("Cycle · " + [...path, r.id].join(" → "));
        path.push(r.id);
        for (const k of Object.keys(r.cost).sort()) {
          const need = guard(r.cost[k] * runs) - (stock.get(k) || 0);
          stock.delete(k);
          if (need <= 0) {
            if (need < 0) stock.set(k, -need);
            continue;
          }
          const options = producers.get(k);
          if (!options) {
            if (!sources.has(k))
              throw Error("Missing source · " + [...path, k].join(" → "));
            raw.set(k, guard((raw.get(k) || 0) + need));
            continue;
          }
          if (options.length > 1)
            choices.add(k + " via " + options.map((o) => o.id).join(" or "));
          const next = options[0],
            batches = Math.ceil(need / next.amount);
          visit(next, batches);
          const extra = guard(batches * next.amount) - need;
          if (extra) stock.set(k, extra);
        }
        path.pop();
        ticks = guard(ticks + r.ticks * runs);
        steps.push({ id: r.id, batches: runs });
      }
      try {
        visit(root, 1);
        plans.set(root.id, {
          inputs: root.cost,
          output: root.output,
          ticks,
          amount: root.amount,
          materials: Object.fromEntries(raw),
          surplus: Object.fromEntries(stock),
          steps,
          choices: [...choices],
        });
      } catch (e) {
        plans.set(root.id, { error: e.message });
      }
    }
    return plans;
  }
  function analyze(snapshot, scenario = { version: 1, recipes: [] }) {
    const base = catalog(snapshot);
    validate(scenario, base);
    const merged = new Map(base.map((r) => [r.id, r]));
    for (const r of scenario.recipes) merged.set(r.id, r);
    const before = model(snapshot, base),
      after = model(snapshot, [...merged.values()]);
    const changes = [],
      issues = [];
    if (scenario.sourceHash && scenario.sourceHash !== snapshot.sourceHash)
      issues.push(
        "This scenario originated on another game revision. Check the updated comparison.",
      );
    for (const [id, r] of merged) {
      const a = before.get(id) ?? null,
        b = after.get(id);
      if (b.error) issues.push(r.label + " · " + b.error);
      if (
        JSON.stringify(a) !== JSON.stringify(b) ||
        scenario.recipes.some((s) => s.id === id)
      )
        changes.push({ id, title: r.label, before: a, after: b });
    }
    return { changes, issues };
  }

  function mount(container, snapshot) {
    const base = catalog(snapshot);
    const blank = () => ({
      version: 1,
      sourceHash: snapshot.sourceHash,
      recipes: [],
    });
    let scenario = sessions.get(snapshot) ?? blank();
    container.innerHTML = `<div class="exp-layout">
    <form class="panel exp-form">
    <div class="eyebrow">Recipe experiment</div>
    <label>Recipe<select id="exp-recipe"></select></label>
    <div id="exp-new"><label>Recipe key<input id="exp-id" placeholder="dryBark"></label>
    <label>Name<input id="exp-name" maxlength="72" placeholder="Dry bark"></label>
    <label>Output material key<input id="exp-output" placeholder="barkStrip"></label></div>
    <div class="exp-pair"><label>Seconds<input type="number" id="exp-seconds" step=".05" min=".05" required></label>
    <label>Yield<input type="number" id="exp-amount" step="1" min="1" required></label></div>
    <label>Inputs · one key=quantity per line<textarea required rows="4" id="exp-cost" placeholder="wood=2"></textarea></label>
    <details><summary>Material keys</summary><p id="exp-keys"></p></details>
    <div class="row"><button id="exp-apply" class="primary">Apply to draft</button><button id="exp-remove" type="button">Undo recipe</button></div>
    <p role="status" id="exp-message"></p>
    <div class="row"><button id="exp-save" type="button">Save JSON</button><button id="exp-reset" type="button">Reset draft</button></div>
    <label>Replace draft from JSON<input id="exp-load" type="file" accept=".json,application/json"></label>
    </form>
    <section class="panel"><div class="eyebrow">Production model</div>
    <p>Compare one batch per recipe. Each chain reuses surplus and follows the first producer, preferring hand crafts. New alternatives come last. Raw inputs require a mapped yield or reward.</p>
    <p>These estimates exclude travel, availability, unlocks, fuel and parallel work. A broken chain here may have another route in play. Drafts stay in this tab until you close or reload the report.</p>
    <div id="exp-results"></div></section></div>`;
    const el = (k) => container.querySelector("#exp-" + k);
    const msg = (s) => (el("message").textContent = s);
    const add = (parent, tag, t, cls = "") => {
      const n = document.createElement(tag);
      n.textContent = t;
      n.className = cls;
      parent.append(n);
      return n;
    };
    const list = (obj) =>
      Object.entries(obj)
        .map(([k, v]) => v + " × " + k)
        .join(", ");
    const select = el("recipe");
    function edit() {
      const r = scenario.recipes.find((r) => r.id === select.value),
        row = r ?? base.find((b) => b.id === select.value);
      el("new").hidden = !!row && !row.id.startsWith("draft:");
      el("id").disabled = !!row;
      el("id").value = row?.id.slice(6) ?? "";
      el("name").value = row?.label ?? "";
      el("output").value = row?.output ?? "";
      el("seconds").value = (row?.ticks ?? 20) / 20;
      el("amount").disabled = !!row && !row.output;
      el("amount").value = row?.amount ?? 1;
      el("cost").value = Object.entries(row?.cost ?? {})
        .map(([k, n]) => k + "=" + n)
        .join("\n");
      el("remove").disabled = !r;
      msg("");
    }
    function render(next, id = "recipe:bronzeAxe") {
      const { changes, issues } = analyze(snapshot, next);
      scenario = next;
      sessions.set(snapshot, next);
      select.replaceChildren(new Option("+ New recipe and output", "+"));
      const all = [
        ...base,
        ...next.recipes.filter((r) => r.id.startsWith("draft:")),
      ];
      for (const r of all)
        select.add(
          new Option(
            (next.recipes.some((s) => s.id === r.id) ? "• " : "") +
              r.label +
              " · " +
              r.id,
            r.id,
          ),
        );
      select.value = all.some((r) => r.id === id) ? id : all[0].id;
      el("keys").textContent = [
        ...new Set([
          ...snapshot.nodes
            .filter((n) => n.kind === "material")
            .map((n) => n.id.slice(9)),
          ...all.map((r) => r.output).filter(Boolean),
        ]),
      ]
        .sort()
        .join(", ");
      edit();
      const results = el("results");
      results.replaceChildren();
      add(
        results,
        "h3",
        next.recipes.length +
          (next.recipes.length === 1 ? " edit · " : " edits · ") +
          changes.length +
          (changes.length === 1
            ? " recipe in comparison"
            : " recipes in comparison"),
      );
      if (!changes.length)
        add(
          results,
          "p",
          "Try changing the bronze axe assembly time, or add a recipe with a new output key and use it in another recipe. Apply each edit before switching recipes.",
        );
      if (issues.length)
        add(
          results,
          "p",
          issues.length +
            (issues.length === 1 ? " model warning" : " model warnings") +
            " · inspect the chains below",
          "exp-warning",
        );
      if (next.sourceHash && next.sourceHash !== snapshot.sourceHash)
        add(results, "p", issues[0], "exp-warning");
      for (const change of changes.sort(
        (a, b) => Number(b.id === id) - Number(a.id === id),
      )) {
        const card = add(results, "article", "", "exp-card");
        add(card, "h3", change.title + " · " + change.id);
        const pair = add(card, "div", "", "exp-pair");
        for (const [name, plan] of [
          ["Current", change.before],
          ["Draft", change.after],
        ]) {
          const side = add(pair, "div", "");
          add(side, "div", name, "eyebrow");
          if (!plan) {
            add(side, "p", "New recipe");
            continue;
          }
          if (plan.error) {
            add(side, "p", plan.error, "exp-warning");
            continue;
          }
          add(
            side,
            "strong",
            plan.ticks / 20 +
              " s · " +
              plan.amount +
              " × " +
              (plan.output ?? change.title),
          );
          add(side, "p", "Inputs · " + list(plan.inputs));
          add(side, "p", "Raw · " + list(plan.materials));
          if (Object.keys(plan.surplus).length)
            add(side, "p", "Surplus · " + list(plan.surplus));
          const detail = add(side, "details", "");
          add(detail, "summary", "Dependencies");
          add(
            detail,
            "p",
            plan.steps.map((s) => s.batches + " × " + s.id).join(" → "),
          );
          for (const choice of plan.choices) add(detail, "p", choice);
        }
      }
    }
    select.onchange = edit;
    container.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      try {
        const inputs = new Map();
        for (const line of el("cost").value.trim().split("\n")) {
          const parts = line.split("=").map((v) => v.trim());
          if (parts.length !== 2 || inputs.has(parts[0]))
            throw Error("Enter each ingredient once, for example wood=2.");
          inputs.set(parts[0], Number(parts[1]));
        }
        const id =
          select.value === "+"
            ? "draft:" + el("id").value.trim()
            : select.value;
        if (select.value === "+" && scenario.recipes.some((r) => r.id === id))
          throw Error("That recipe key already exists.");
        const original = base.find((r) => r.id === id);
        const row = {
          id,
          label: el("name").value.trim(),
          output: original ? original.output : el("output").value.trim(),
          ticks: Number(el("seconds").value) * 20,
          amount: Number(el("amount").value),
          cost: Object.fromEntries(inputs),
        };
        render(
          {
            ...scenario,
            recipes: [...scenario.recipes.filter((r) => r.id !== id), row],
          },
          id,
        );
        msg("Draft updated. Review the comparison or apply another edit.");
      } catch (err) {
        msg(err.message);
      }
    };
    el("remove").onclick = () =>
      render(
        {
          ...scenario,
          recipes: scenario.recipes.filter((r) => r.id !== select.value),
        },
        select.value,
      );
    el("reset").onclick = () => render(blank());
    el("save").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(scenario, null, 2)], {
          type: "application/json",
        }),
      );
      a.download = "Amberstory-experiment.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    el("load").onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      e.target.value = "";
      try {
        if (file.size > 1000000) throw Error("Scenario exceeds 1 MB.");
        render(JSON.parse(await file.text()));
        msg("Scenario loaded.");
      } catch (err) {
        msg("Could not load scenario. " + err.message);
      }
    };
    render(scenario);
  }
  globalThis.amberExperiment = { mount, analyze };
})();
