// Keep the modal stable during a gesture even when a worker's live status changes.
export function priorityControls(
  modal: HTMLDialogElement,
  send: (op: string, key: string, id: number) => void,
  refresh: () => void,
) {
  let cancel: (() => void) | undefined;
  let picker: HTMLDialogElement | undefined;
  const reset = () => {
    cancel?.();
    picker?.close();
    picker = undefined;
  };
  modal.addEventListener("close", reset);

  // Handle a normal selection before the single-job command. Drag,
  // Shift+Enter and reorder buttons retain their direct operations.
  modal.addEventListener("click", (event) => {
    const source = (event.target as Element).closest<HTMLButtonElement>(
      '.duty-grid button[data-op^="job:"]:enabled',
    );
    const panel = modal.querySelector<HTMLElement>(
      ".activity-priorities[data-worker]:not([data-rank-command])",
    );
    if (!source || !panel) return;
    const rows = Array.from(
      panel.querySelectorAll<HTMLElement>("[data-priority]"),
    );
    if (!rows.length) return;
    event.stopPropagation();
    event.preventDefault();
    if (picker) return;
    const job = source.dataset.op!.split(":")[1];
    const jobs = rows.map((r) => r.dataset.priority!);
    const labels = rows.map((r) => r.querySelector("b")!.textContent!);
    const existing = jobs.indexOf(job);
    if (existing >= 0) {
      const row = rows[existing];
      row.scrollIntoView({ block: "nearest" });
      const move = row.querySelector<HTMLButtonElement>("button:enabled");
      move?.focus({ preventScroll: true });
      return;
    }
    const worker = Number(panel.dataset.worker);
    const title = source.dataset.duty ?? job;
    const choice = (picker = document.createElement("dialog"));
    choice.className = "priority-choice";
    choice.setAttribute("aria-labelledby", "priority-choice-title");
    const heading = document.createElement("h2");
    heading.id = "priority-choice-title";
    heading.textContent = "Assign " + title;
    const icon = source.querySelector("img");
    if (icon) heading.prepend(icon.cloneNode());
    const info = document.createElement("p");
    const options = document.createElement("div");
    choice.append(heading, info, options);
    const returnTo = source.dataset.op!;
    function button(label: string, key: string, run: () => void) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.priorityChoice = key;
      b.textContent = label;
      b.onclick = run;
      options.append(b);
      return b;
    }
    function commit(order: string[]) {
      if (
        panel?.isConnected &&
        picker === choice &&
        modal.open &&
        new Set(order).size === order.length
      )
        send("priorities", order.join(","), worker);
      choice.close();
    }
    function replaceAt(i: number) {
      commit(jobs.map((id, n) => (n === i ? job : id)));
    }
    function list() {
      options.replaceChildren();
      info.textContent =
        "Select the priority to replace with " +
        title +
        ". The other duties stay in order.";
      labels.forEach((name, i) =>
        button(i + 1 + " · " + name, "slot-" + i, () => replaceAt(i)),
      );
      button("Back", "back", actions);
      options.querySelector("button")?.focus();
    }
    function actions() {
      options.replaceChildren();
      info.textContent = "Current order · " + labels.join(" → ");
      const add = button("Add to end", "add", () => commit([...jobs, job]));
      add.className = "primary";
      button(
        labels.length === 1 ? "Replace " + labels[0] : "Replace…",
        "replace",
        labels.length === 1 ? () => replaceAt(0) : list,
      );
      button("Cancel", "cancel", () => choice.close());
      add.focus();
    }
    choice.onclick = (e) => {
      e.stopPropagation();
      if (e.target === choice) choice.close();
    };
    choice.oncancel = (e) => {
      if (options.querySelector('[data-priority-choice="back"]')) {
        e.preventDefault();
        actions();
      }
    };
    choice.onclose = () => {
      choice.remove();
      if (picker !== choice) return;
      picker = undefined;
      refresh();
      modal
        .querySelector<HTMLElement>('[data-op="' + CSS.escape(returnTo) + '"]')
        ?.focus({ preventScroll: true });
    };
    document.body.append(choice);
    actions();
    choice.showModal();
  });

  modal.addEventListener("keydown", (e) => {
    if (!e.shiftKey || e.key !== "Enter") return;
    const button = (e.target as Element).closest<HTMLElement>(
      '.duty-grid button[data-op^="job:"]:enabled,.duty-grid button[data-op^="partyTask:"]:enabled',
    );
    const panel = modal.querySelector<HTMLElement>(".activity-priorities");
    if (!button || !panel) return;
    e.preventDefault();
    const job = button.dataset.op!.split(":")[1];
    const jobs = Array.from(
      panel.querySelectorAll<HTMLElement>("[data-priority]"),
      (row) => row.dataset.priority!,
    );
    if (!jobs.includes(job)) {
      send(
        panel.dataset.rankCommand ?? "priorities",
        [...jobs, job].join(),
        Number(panel.dataset.worker),
      );
      refresh();
    }
  });
  modal.addEventListener("pointerdown", (start) => {
    const target = start.target as Element;
    const panel = modal.querySelector<HTMLElement>(".activity-priorities");
    const source = target.closest<HTMLElement>(
      '[data-priority],.duty-grid button[data-op^="job:"]:enabled,.duty-grid button[data-op^="partyTask:"]:enabled',
    );
    if (
      !panel ||
      !source ||
      cancel ||
      start.button ||
      !start.isPrimary ||
      target.closest(".priority-controls")
    )
      return;
    const job = source.dataset.priority ?? source.dataset.op!.split(":")[1];
    const rows = Array.from(
      panel.querySelectorAll<HTMLElement>("[data-priority]"),
    );
    const jobs = rows.map((r) => r.dataset.priority!);
    const ghost = document.createElement("div");
    ghost.className = "priority-ghost";
    const image = source.querySelector("img");
    if (image) ghost.append(image.cloneNode());
    ghost.append(
      source.querySelector("b,span:not(.priority-rank)")?.textContent || job,
    );
    let marker: HTMLElement | undefined;
    let index = -1,
      timer = 0;
    const { pointerId } = start;
    function position(x: number, y: number) {
      ghost.style.left = x + "px";
      ghost.style.top = y + "px";
      marker?.classList.remove("insert-before", "insert-after");
      const rect = panel!.getBoundingClientRect();
      index = -1;
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom)
        return;
      index = rows.findIndex((row) => {
        const box = row.getBoundingClientRect();
        return y < box.top + box.height / 2;
      });
      if (index < 0) index = rows.length;
      marker = rows[index] ?? rows.at(-1);
      marker?.classList.add(
        index === rows.length ? "insert-after" : "insert-before",
      );
    }
    function move(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      const { clientX: x, clientY: y } = e;
      if (!ghost.isConnected) {
        if (Math.hypot(x - start.clientX, y - start.clientY) < 6) return;
        modal.setPointerCapture(pointerId);
        modal.append(ghost);
        panel!.classList.add("ranking");
        source!.classList.add("lifting");
      }
      position(x, y);
      window.clearInterval(timer);
      const bounds = modal.getBoundingClientRect();
      const dy = y < bounds.top + 55 ? -10 : y > bounds.bottom - 36 ? 10 : 0;
      if (dy && x >= bounds.left && x <= bounds.right)
        timer = window.setInterval(() => {
          modal.scrollTop += dy;
          position(x, y);
        }, 24);
    }
    function finish(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      const dragged = ghost.isConnected;
      if (dragged) position(e.clientX, e.clientY);
      reset();
      if (!dragged || index < 0) return;
      const order = jobs.filter((k) => k !== job);
      const old = jobs.indexOf(job);
      order.splice(old >= 0 && old < index ? index - 1 : index, 0, job);
      if (order.join() !== jobs.join()) {
        send(
          panel!.dataset.rankCommand ?? "priorities",
          order.join(),
          Number(panel!.dataset.worker),
        );
        refresh();
      }
    }
    function lost(e: PointerEvent) {
      if (e.type === "lostpointercapture" && e.target !== modal) return;
      if (e.pointerId === pointerId) reset();
    }
    cancel = () => {
      cancel = undefined;
      window.clearInterval(timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", lost);
      modal.removeEventListener("lostpointercapture", lost);
      window.removeEventListener("blur", reset);
      ghost.remove();
      source.classList.remove("lifting");
      panel.classList.remove("ranking");
      marker?.classList.remove("insert-before", "insert-after");
      if (modal.hasPointerCapture(pointerId))
        modal.releasePointerCapture(pointerId);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", lost);
    modal.addEventListener("lostpointercapture", lost);
    window.addEventListener("blur", reset);
  });
  modal.addEventListener("dragstart", (e) => {
    if (cancel) e.preventDefault();
  });
  return { reset, busy: () => !!cancel || !!picker };
}
