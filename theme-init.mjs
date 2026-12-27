// Synchronous before first paint in the game. Also embedded in the offline Atlas.
(() => {
  const root = document.documentElement;
  const key = "amberstory.theme.v1";
  const media = matchMedia("(prefers-color-scheme: dark)");
  const defaults = {
    theme: "auto",
    light: "07:00",
    dark: "19:00",
    motion: true,
  };
  const valid = (value) =>
    typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  const read = () => {
    try {
      const raw = localStorage.getItem(key);
      const config = raw
        ? JSON.parse(raw)
        : { theme: localStorage.getItem("amberstory.atlas.theme") };
      const times =
        valid(config.light) &&
        valid(config.dark) &&
        config.light !== config.dark;
      return {
        theme: ["auto", "system", "dark", "light"].includes(config.theme)
          ? config.theme
          : defaults.theme,
        light: times ? config.light : defaults.light,
        dark: times ? config.dark : defaults.dark,
        motion: config.motion !== false,
      };
    } catch {
      return { ...defaults };
    }
  };
  let pref = read(),
    timer,
    transient = false;
  function mode(now) {
    if (pref.theme === "system") return media.matches ? "dark" : "light";
    if (pref.theme !== "auto") return pref.theme;
    const time = [now.getHours(), now.getMinutes()]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
    const light =
      pref.light < pref.dark
        ? time >= pref.light && time < pref.dark
        : time >= pref.light || time < pref.dark;
    return light ? "light" : "dark";
  }
  const field = (id) => document.getElementById(id);
  function sync() {
    const select = field("theme");
    if (!select) return;
    select.value = pref.theme;
    if (!field("theme-motion")) return;
    field("theme-motion").checked = pref.motion;
    field("theme-schedule").hidden = pref.theme !== "auto";
    for (const name of ["light", "dark"]) {
      const input = field("theme-" + name);
      if (input !== document.activeElement) input.value = pref[name];
    }
    field("theme-mode").textContent =
      root.dataset.mode === "dark" ? "Dark" : "Light";
    field("theme-save").hidden = !transient;
  }
  function apply() {
    const now = new Date();
    root.dataset.theme = pref.theme;
    root.dataset.motion = pref.motion ? "on" : "off";
    root.dataset.mode = mode(now);
    sync();
    clearTimeout(timer);
    // Recompute from the local wall clock, including DST jumps and zone changes.
    if (pref.theme === "auto")
      timer = setTimeout(
        apply,
        60000 - (now.getSeconds() * 1000 + now.getMilliseconds()),
      );
  }
  function reload() {
    if (!transient) pref = read();
    apply();
  }
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.id === "theme") pref.theme = el.value;
    else if (el.id === "theme-motion") pref.motion = el.checked;
    else if (el.id === "theme-light" || el.id === "theme-dark") {
      const name = el.id.slice(6);
      const error = field("theme-error");
      if (
        !valid(el.value) ||
        el.value === pref[name === "light" ? "dark" : "light"]
      ) {
        el.value = pref[name];
        error.textContent = "Choose two different start times.";
        return;
      }
      pref[name] = el.value;
    } else return;
    if (field("theme-error")) field("theme-error").textContent = "";
    try {
      localStorage.setItem(key, JSON.stringify(pref));
      transient = false;
    } catch {
      transient = true;
    }
    apply();
  });
  media.addEventListener("change", apply);
  addEventListener("storage", (e) => {
    if (!e.key || e.key === key) {
      transient = false;
      reload();
    }
  });
  addEventListener("focus", reload);
  addEventListener("pageshow", reload);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) reload();
  });
  document.addEventListener("DOMContentLoaded", sync);
  document.addEventListener("amberstory:display", sync);
  apply();
})();
