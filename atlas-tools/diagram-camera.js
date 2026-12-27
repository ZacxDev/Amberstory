"use strict";
// Apply only to the diagrams. Tables retain native scrolling and selection,
// and the playtest timeline owns its horizontal gesture for scrubbing.
globalThis.amberDiagrams = (() => {
  const saved = new Map();
  let observer;
  function attach(svg, key, selected) {
    const social = svg.classList.contains("social-network");
    if (social) {
      const holder = document.createElement("div");
      svg.replaceWith(holder);
      holder.append(svg);
    }
    const pane = svg.parentElement;
    pane.classList.add("diagram-pane");
    pane.tabIndex = 0;
    pane.setAttribute("role", "group");
    pane.setAttribute(
      "aria-label",
      "Diagram. Drag or use arrow keys to pan, plus and minus to zoom, zero to fit.",
    );
    const tools = document.createElement("div");
    tools.className = "diagram-tools";
    tools.innerHTML =
      '<span>Drag to pan</span><button type="button" aria-label="Zoom out">−</button><output></output><button type="button" aria-label="Zoom in">+</button><button type="button">Fit</button><button type="button">Center</button>';
    pane.before(tools);
    const [minus, plus, fit, center] = tools.querySelectorAll("button");
    const readout = tools.querySelector("output");
    const { width, height } = svg.viewBox.baseVal;
    const sheet = document.createElement("div");
    sheet.className = "diagram-sheet";
    pane.append(sheet);
    sheet.append(svg);
    const focus = social
      ? svg.querySelector(".focus")
      : [...svg.querySelectorAll("[data-id]")].find(
          (n) => n.dataset.id === selected,
        );
    let scale = 1,
      padX = 0,
      padY = 0;
    const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
    const state = () => ({
      x: (pane.scrollLeft + pane.clientWidth / 2 - padX) / scale,
      y: (pane.scrollTop + pane.clientHeight / 2 - padY) / scale,
      scale,
    });
    const remember = () => {
      if (!pane.isConnected || !pane.clientWidth) return;
      saved.set(key, state());
      if (saved.size > 100) saved.delete(saved.keys().next().value);
    };
    const minimum = () =>
      Math.min(pane.clientWidth / width, pane.clientHeight / height);
    function position(
      next,
      x,
      y,
      px = pane.clientWidth / 2,
      py = pane.clientHeight / 2,
    ) {
      scale = clamp(next, Math.min(0.3, minimum()), 3.5);
      // Leave a draggable margin at both ends, including when fully fitted.
      padX = pane.clientWidth / 2;
      padY = pane.clientHeight / 2;
      sheet.style.width = width * scale + 2 * padX + "px";
      sheet.style.height = height * scale + 2 * padY + "px";
      svg.style.width = width * scale + "px";
      svg.style.height = height * scale + "px";
      svg.style.left = padX + "px";
      svg.style.top = padY + "px";
      pane.scrollLeft = padX + x * scale - px;
      pane.scrollTop = padY + y * scale - py;
      readout.textContent = Math.round(scale * 100) + "%";
      remember();
    }
    function zoom(
      factor,
      x = pane.clientWidth / 2,
      y = pane.clientHeight / 2,
      dx = 0,
      dy = 0,
    ) {
      position(
        scale * factor,
        (pane.scrollLeft + x - padX) / scale,
        (pane.scrollTop + y - padY) / scale,
        x + dx,
        y + dy,
      );
    }
    function home() {
      const base = clamp(pane.clientWidth / width, 0.92, 1.25);
      position(base, width / 2, height / 2);
      if (focus) {
        const bounds = focus.getBoundingClientRect(),
          box = svg.getBoundingClientRect();
        // Keep a whole overview visible when it fits.
        position(
          base,
          width * base <= pane.clientWidth + 1
            ? width / 2
            : (bounds.left - box.left + bounds.width / 2) / base,
          height * base <= pane.clientHeight + 1
            ? height / 2
            : (bounds.top - box.top + bounds.height / 2) / base,
        );
      }
    }
    const reset = () => position(minimum(), width / 2, height / 2);
    minus.onclick = () => zoom(1 / 1.22);
    plus.onclick = () => zoom(1.22);
    fit.onclick = reset;
    center.onclick = home;
    svg.style.minWidth = "0";
    svg.style.maxWidth = "none";
    let lastWidth = 0;
    function resize() {
      if (!pane.clientWidth || pane.clientWidth === lastWidth) return;
      lastWidth = pane.clientWidth;
      pane.style.height =
        Math.max(
          180,
          Math.min(
            innerHeight * 0.6,
            height * clamp(lastWidth / width, 0.92, 1.25),
          ),
        ) + "px";
      const old = saved.get(key);
      if (old) position(old.scale, old.x, old.y);
      else home();
    }
    resize();
    observer = new ResizeObserver(resize);
    observer.observe(pane);
    pane.addEventListener("scroll", remember);
    pane.onkeydown = (e) => {
      if (e.key === "0") reset();
      else if (e.key === "+" || e.key === "=") zoom(1.22);
      else if (e.key === "-") zoom(1 / 1.22);
      else if (e.key === "Home") home();
      else return;
      e.preventDefault();
    };
    pane.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey || e.metaKey || !e.deltaY) return;
        e.preventDefault();
        const box = pane.getBoundingClientRect();
        zoom(
          Math.exp(
            -clamp(e.deltaY * (e.deltaMode ? 24 : 1), -160, 160) * 0.002,
          ),
          e.clientX - box.left,
          e.clientY - box.top,
        );
      },
      { passive: false },
    );
    const fingers = new Map();
    let dragged = false;
    pane.onpointerdown = (e) => {
      if (e.button !== 0) return;
      dragged = fingers.size > 0;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      e.target.setPointerCapture(e.pointerId);
    };
    pane.ondragstart = (e) => e.preventDefault();
    pane.onpointermove = (e) => {
      const a = fingers.get(e.pointerId);
      if (!a) return;
      const dx = e.clientX - a.x,
        dy = e.clientY - a.y;
      if (!dragged && Math.hypot(dx, dy) < 5) return;
      dragged = true;
      pane.classList.add("dragging");
      const b = [...fingers.values()].find((point) => point !== a);
      if (b) {
        const box = pane.getBoundingClientRect();
        const change =
          Math.hypot(e.clientX - b.x, e.clientY - b.y) /
          Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        zoom(
          change,
          (a.x + b.x) / 2 - box.left,
          (a.y + b.y) / 2 - box.top,
          dx / 2,
          dy / 2,
        );
      } else {
        pane.scrollLeft -= dx;
        pane.scrollTop -= dy;
      }
      a.x = e.clientX;
      a.y = e.clientY;
    };
    pane.onpointerup =
      pane.onpointercancel =
      pane.onlostpointercapture =
        (e) => {
          fingers.delete(e.pointerId);
          if (!fingers.size) {
            pane.classList.remove("dragging");
            remember();
          }
        };
    pane.addEventListener(
      "click",
      (e) => {
        if (dragged && e.detail) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true,
    );
  }
  return (root, address, selected) => {
    observer?.disconnect();
    const diagram = root.querySelector(".scroller > svg,svg.social-network");
    if (diagram) attach(diagram, address, selected);
  };
})();
