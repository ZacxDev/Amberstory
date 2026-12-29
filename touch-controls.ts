import { actions, type Action } from "./control-map";
import "./touch-controls.css";
import { secondaryButtons } from "./secondary-actions";

const storeKey = "maple.touch.1";
const initial = {
  enabled: false,
  left: false,
  size: 56,
  opacity: 90,
  inset: 14,
  bottom: 106,
};
const layout = { ...initial };
try {
  const saved = JSON.parse(localStorage.getItem(storeKey) ?? "{}");
  for (const key of ["enabled", "left"] as const)
    layout[key] = saved[key] === true;
  for (const key of ["size", "opacity", "inset", "bottom"] as const)
    if (Number.isFinite(saved[key])) layout[key] = saved[key];
} catch {}
const fields = [
  ["size", "Button size", 44, 70],
  ["opacity", "Opacity", 40, 100],
  ["inset", "Side inset", 4, 60],
  ["bottom", "Height from bottom", 86, 240],
] as const;
for (const [key, , min, max] of fields)
  layout[key] = Math.max(min, Math.min(max, layout[key]));
export function touchPanel() {
  return `<div class="touch-settings">
    <label class="touch-toggle">Touch controls<input role="switch" type="checkbox" data-touch="enabled" ${layout.enabled ? "checked" : ""}></label>
    <div class="touch-side"><b>Buttons on</b>
      ${["Left","Right"].map((side,i)=>`<button data-side-choice="${side}" aria-pressed="${layout.left===(i===0)}">${side}</button>`).join("")}
    </div>
    ${fields.map(([key, title, min, max]) => `<label>${title}<input data-touch="${key}" type="range" min="${min}" max="${max}" value="${layout[key]}"><output>${layout[key]}${key === "opacity" ? "%" : "px"}</output></label>`).join("")}
    <button data-touch-reset>Restore touch defaults</button></div>`;
}
export function touchControls(
  modal: HTMLDialogElement,
  press: (action: Action) => void,
  releaseGuard: () => void,
) {
  const pad = document.createElement("div");
  pad.id = "touch-pad";
  const buttons = ["use", "pickup", "guard"] as const;
  pad.innerHTML =
    '<div id="touch-stick" aria-label="Move"><i></i></div><div class="touch-actions">' +
    buttons
      .map(
        (key) =>
          `<button data-touch-action="${key}" aria-label="${actions[key]}">${key === "use" ? "Use" : actions[key]}</button>`,
      )
      .join("") + secondaryButtons(true) +
    "</div>";
  document.querySelector("#ui")!.append(pad);
  const stick = pad.querySelector<HTMLElement>("#touch-stick")!;
  const knob = stick.querySelector("i")!;
  const fingers = new Map<number, Action>();
  let id = -1,
    x = 0,
    y = 0,
    dx = 0,
    dy = 0;
  function reset() {
    if([...fingers.values()].includes("guard"))releaseGuard();
    fingers.clear();
    id = -1;
    dx = dy = 0;
    knob.style.transform = "";
    stick.style.transform = "";
  }
  function apply() {
    document.body.classList.toggle("touch-mode", layout.enabled);
    pad.hidden = !layout.enabled;
    pad.classList.toggle("southpaw", layout.left);
    document.body.classList.toggle("left-actions",layout.left);
    document.body.style.setProperty("--touch-size", layout.size + "px");
    document.body.style.setProperty("--touch-side", layout.inset + "px");
    document.body.style.setProperty("--touch-bottom", layout.bottom + "px");
    pad.style.opacity = String(layout.opacity / 100);
    reset();
  }
  apply();
  function save() {
    apply();
    try {
      localStorage.setItem(storeKey, JSON.stringify(layout));
    } catch {}
  }
  modal.addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement;
    const key = el.dataset.touch;
    if (!key) return;
    if (key === "left" || key === "enabled") layout[key] = el.checked;
    else
      for (const [k] of fields)
        if (key === k) {
          layout[k] = el.valueAsNumber;
          el.nextElementSibling!.textContent =
            el.value + (k === "opacity" ? "%" : "px");
        }
    save();
  });
  modal.addEventListener("click", (e) => {
    const side=(e.target as Element).closest<HTMLElement>("[data-side-choice]");
    if(side) {
      layout.left=side.dataset.sideChoice==="Left";
      for(const el of modal.querySelectorAll("[data-side-choice]"))
        el.setAttribute("aria-pressed",String(el===side));
      save();
      return;
    }
    if (!(e.target as Element).closest("[data-touch-reset]")) return;
    Object.assign(layout, initial);
    save();
    modal.querySelector<HTMLElement>("[data-bind-touch]")!.innerHTML =
      touchPanel();
  });
  pad.onpointerdown = (e) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button:disabled")) return;
    const button = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-touch-action]",
    );
    if (
      !button &&
      (!(e.target as HTMLElement).closest("#touch-stick") || id !== -1)
    )
      return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    if (button) {
      const action = button.dataset.touchAction as Action;
      fingers.set(e.pointerId, action);
      press(action);
    } else {
      id = e.pointerId;
      x = e.clientX;
      y = e.clientY;
      const rect = stick.getBoundingClientRect();
      stick.style.transform = `translate(${x - rect.x - rect.width / 2}px,${y - rect.y - rect.height / 2}px)`;
    }
  };
  pad.onpointermove = (e) => {
    if (id !== e.pointerId) return;
    const ax = e.clientX - x,
      ay = e.clientY - y;
    const distance = Math.hypot(ax, ay);
    dx = distance < 7 ? 0 : ax / distance;
    dy = distance < 7 ? 0 : ay / distance;
    const r = Math.min(distance, layout.size * 0.67);
    knob.style.transform = `translate(${dx * r}px,${dy * r}px)`;
  };
  pad.onlostpointercapture =
    pad.onpointercancel =
    pad.onpointerup =
      (e) => {
        const guard=fingers.get(e.pointerId)==="guard";
        fingers.delete(e.pointerId);
        if(guard && ![...fingers.values()].includes("guard")) releaseGuard();
        if (id === e.pointerId) {
          id = -1;
          dx = dy = 0;
          knob.style.transform = "";
          stick.style.transform = "";
        }
      };
  window.addEventListener("blur", reset);
  document.addEventListener("visibilitychange", reset);
  return {
    reset,
    move: () => ({ dx, dy }),
    held: (k: Action) => Array.from(fingers.values()).includes(k),
  };
}
