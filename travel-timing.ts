// These are real milliseconds, independent of simulation speed and render FPS.
export function crossing(from: string, to: string, reduced: boolean) {
  const indoor = from.includes("/") || to.includes("/");
  return {
    to,
    out: reduced ? 0 : indoor ? 110 : 250,
    enter: reduced ? 0 : indoor ? 160 : 350,
    title: indoor ? 0 : reduced ? 1300 : 1560,
  };
}

export function travelFrame(
  plan: ReturnType<typeof crossing>,
  elapsed: number,
) {
  const arrival = elapsed - plan.out;
  return {
    hold: arrival < 0,
    blocked: arrival < plan.enter,
    done: arrival >= Math.max(plan.title, plan.enter),
  };
}
