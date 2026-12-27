// Internal travel must never push the underlying game into browser history.
// The same-origin parent owns the toolbar and listens only on this frame.
document.addEventListener("keydown", (e) => {
  if (
    e.key === "Escape" &&
    !e.defaultPrevented &&
    !document.querySelector(".menu[open],:popover-open,dialog[open]")
  ) {
    e.preventDefault();
    frame.dispatchEvent(new Event("atlas-close"));
  }
});
globalThis.amberNavigation = (() => {
  const route = [{ hash: frame.dataset.route || "", state: null }];
  let pos = 0;
  function update() {
    frame.dataset.route = route[pos].hash;
    frame.dataset.back = String(pos > 0);
    frame.dataset.forward = String(pos < route.length - 1);
    frame.dispatchEvent(new Event("atlas-route"));
  }
  frame.addEventListener("atlas-go", (event) => {
    const next = pos + event.detail;
    if (!route[next]) return;
    route[pos].state = { ...route[pos].state, y: scrollY };
    pos = next;
    update();
    dispatchEvent(new PopStateEvent("popstate", { state: route[pos].state }));
  });
  update();
  return {
    get hash() {
      return route[pos].hash;
    },
    get state() {
      return route[pos].state;
    },
    replaceState(state, _, hash = route[pos].hash) {
      route[pos] = { hash, state };
      update();
    },
    pushState(state, _, hash) {
      route.splice(++pos, route.length, { hash, state });
      update();
    },
  };
})();
