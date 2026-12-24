// Keep the modal stable during a gesture even when a worker's live status changes.
export function priorityControls(
  modal: HTMLDialogElement,
  send: (op: string, key: string, id: number) => void,
  refresh: () => void,
) {
  let cancel: (() => void) | undefined;
  const reset = () => cancel?.();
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
      send(panel.dataset.rankCommand ?? "priorities", [...jobs, job].join(), Number(panel.dataset.worker));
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
        send(panel!.dataset.rankCommand ?? "priorities", order.join(), Number(panel!.dataset.worker));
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
  return { reset, busy: () => !!cancel };
}
