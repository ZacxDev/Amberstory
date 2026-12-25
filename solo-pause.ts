// Session-only state. Neither checkpoints nor shared worlds own this clock.
export function soloPause(campaign: boolean) {
  let settings = false;
  let away = false;
  return {
    get paused() {
      return settings || away;
    },
    get away() {
      return away;
    },
    // A child panel inherits the pause. Its Back action returns to Settings.
    panel(current: string, next: string) {
      if (!campaign) return next;
      if (!next && settings && current !== "settings") return "settings";
      if (next === "settings" || next === "controls") settings = true;
      else if (!next || next === "death") settings = false;
      return next;
    },
    hide() {
      if (campaign && !settings) away = true;
    },
    resume() {
      away = false;
    },
  };
}
