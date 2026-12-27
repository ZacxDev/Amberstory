import { xpOrigin } from "./celebrations";
import { xpFlight, type Progress, type Measure } from "./xp-flight";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const layer = document.createElement("div");
layer.id = "xp-flights";
layer.setAttribute("popover", "manual");
layer.setAttribute("aria-hidden", "true");
document.body.append(layer);
const active = new Set<Meter>();
let frame = 0;
function update(now: number) {
  frame = 0;
  // Read all destination positions before changing any text or widths.
  const positions = Array.from(
    active,
    (meter) => [meter, meter.track.getBoundingClientRect()] as const,
  );
  for (const [meter, bounds] of positions) meter.tick(now, bounds);
  if (active.size) frame = requestAnimationFrame(update);
  else layer.hidePopover?.();
}

function settle() {
  if (document.hidden || reduced.matches)
    for (const meter of active) meter.reset(meter.target);
}
reduced.addEventListener("change", settle);
document.addEventListener("visibilitychange", settle);

export class Meter {
  readonly track: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly particles = document.createElement("div");
  private readonly pulse = document.createElement("i");
  private readonly motes: HTMLElement[] = [];
  private wave?: ReturnType<typeof xpFlight> & {
    started: number;
    origin: { x: number; y: number };
    to: number;
  };
  // Coalesce gains received during a flight into just one following wave.
  // The first wave always lands, even when harvesting continuously.
  target = 0;
  private nextQuest = false;
  constructor(
    readonly bar: HTMLElement,
    private measure: Measure,
    color: string,
    private render: (progress: Progress, total: number) => void,
  ) {
    this.track = bar.querySelector(".xp-track")!;
    this.fill = this.track.querySelector("i")!;
    this.particles.style.color = color;
    this.pulse.className = "xp-pulse";
    this.particles.append(this.pulse);
  }

  private draw(value: Progress, total: number) {
    this.fill.style.width = value.percent + "%";
    this.bar.setAttribute("aria-valuenow", String(value.current));
    this.bar.setAttribute("aria-valuemax", String(value.required));
    this.render(value, total);
  }

  reset(total: number) {
    this.target = total;
    this.nextQuest = false;
    this.wave = undefined;
    this.particles.remove();
    active.delete(this);
    this.draw(this.measure(total), total);
  }

  gain(total: number, quest: boolean) {
    const before = this.target;
    if (total === before) return;
    if (total < before || reduced.matches || document.hidden)
      return this.reset(total);
    this.target = total;
    if (this.wave) {
      this.nextQuest ||= quest;
      return;
    }
    this.launch(before, quest);
    active.add(this);

    if (!frame) frame = requestAnimationFrame(update);
  }

  private launch(from: number, quest: boolean) {
    this.nextQuest = false;
    const flight = xpFlight(from, this.target, this.measure, quest);
    this.wave = {
      ...flight,
      origin: xpOrigin(quest),
      started: performance.now(),
      to: this.target,
    };
    if (!flight.count) {
      this.particles.remove();
      return;
    }
    layer.append(this.particles);
    if (!layer.matches(":popover-open")) layer.showPopover?.();
    while (this.motes.length < flight.count) {
      const mote = document.createElement("i");
      mote.className = "xp-mote";
      this.particles.append(mote);
      this.motes.push(mote);
    }
    this.pulse.style.opacity = "0";
    for (const mote of this.motes) mote.style.opacity = "0";
  }

  tick(now: number, bounds: DOMRect) {
    const wave = this.wave!;
    const elapsed = now - wave.started;
    const { travel, fill, origin, count } = wave;
    if (!bounds.width || elapsed >= travel + fill) {
      if (bounds.width && wave.to < this.target) {
        this.draw(this.measure(wave.to), wave.to);
        this.launch(wave.to, this.nextQuest);
      } else this.reset(this.target);
      return;
    }
    const value = wave.sample(elapsed);
    if (elapsed >= travel) this.draw(value, value.total);
    if (!count) return;
    const ring = this.bar.id === "town-xp";
    const angle = 2 * Math.PI * value.percent / 100;
    const x = bounds.left + (ring ? bounds.width * (.5 + .46 * Math.sin(angle))
      : 1 + ((bounds.width - 2) * value.percent) / 100);
    const y = bounds.top + bounds.height * (ring ? .5 - .46 * Math.cos(angle) : .5);
    const spacing = fill / (count - 1);
    for (let i = 0; i < count; i++) {
      const mote = this.motes[i];
      const u = (elapsed - i * spacing) / travel;
      if (u <= 0 || u >= 1) {
        mote.style.opacity = "0";
        continue;
      }
      const t = u * (0.35 + 0.65 * u);
      const curve = Math.sin(Math.PI * t);
      const px = origin.x + (x - origin.x) * t + curve * ((i % 3) - 1) * 17;
      const py = origin.y + (y - origin.y) * t - curve * (38 + (i % 4) * 11);
      mote.style.transform = `translate(${px}px,${py}px) scale(${0.55 + 0.45 * curve})`;
      mote.style.opacity = String(Math.min(1, u * 6));
    }
    if (elapsed >= travel) {
      const beat =
        (1 + Math.cos(((elapsed - travel) * Math.PI * 2) / spacing)) / 2;
      this.pulse.style.transform = `translate(${x}px,${y}px) scale(${0.8 + beat * 0.55})`;
      this.pulse.style.opacity = String(0.58 + beat * 0.42);
    }
  }
}
