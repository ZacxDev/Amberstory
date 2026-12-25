// Drives real worlds with random command sequences and checks the books after
// every command and tick. Test support for sequences.test.ts.
import * as fc from "fast-check";
import { audit, minus, show, type Totals } from "./sequence-census.ts";
import { Causes, explain, moment, type Moment } from "./sequence-ledger.ts";
import { decodeRun, encodeRun, type Run } from "./playtest.ts";
import { command, dist, tick, type Command, type Player, type Point, type World } from "./world.ts";

export type Tally = Record<string, { tried: number; worked: number }>;
export type Stats = { runs: number; ticks: number; spoiled: Tally[string]; actions: Tally; causes: Record<string, number>; loads: number; savedLoads: number; refused: Record<string, number> };
export const newStats = (): Stats => ({ runs: 0, ticks: 0, spoiled: { tried: 0, worked: 0 }, actions: {}, causes: {}, loads: 0, savedLoads: 0, refused: {} });

type Expect = (before: Moment, after: Moment) => [string, Totals] | undefined;
// Text and timers that change even when a command is refused.
const chatter = new Set(["notice", "until", "interacted", "resumeAt", "terrain", "foodLog"]);

export class Play {
  w: World;
  run?: Run;
  online?: Set<number>;
  last: Moment;
  trace: string[] = [];
  spoil = 0;
  ticking = false;
  stats: Stats;
  // Facts that must hold after every command and tick.
  checks: ((play: Play) => void)[] = [];

  constructor(start: Run | World, stats: Stats, online?: Set<number>) {
    if ("world" in start) this.run = start;
    this.w = "world" in start ? start.world : start;
    this.stats = stats;
    this.online = online;
    this.last = moment(this.w);
    audit(this.w);
  }
  get p() {
    return this.w.players[0];
  }
  digest() {
    const state = [this.w.players.filter((p) => !p.bot), this.w.drops, this.w.throws, this.w.chests];
    return JSON.stringify(state, (k, v) => (chatter.has(k) || (k === "paused" && typeof v === "string") ? undefined : v));
  }
  verify() {
    for (const check of this.checks) check(this);
  }
  // Apply one instantaneous change. Unless "expect" names a cause, nothing
  // may appear or disappear.
  act(name: string, change: () => void, expect?: Expect) {
    this.trace.push(name);
    const before = this.last,
      was = this.digest();
    change();
    const after = moment(this.w);
    const causes = new Causes();
    const reason = expect?.(before, after);
    if (reason) causes.add(...reason);
    this.note(explain(this.w, before, after, false, causes));
    this.last = after;
    audit(this.w);
    this.verify();
    return this.digest() !== was;
  }
  // Some commands are deliberately broken on the way in.
  send(c: Command, expect?: Expect, p: Player = this.p) {
    const sent = { ...c };
    if (this.spoil) {
      const n = this.spoil % 6;
      if (n === 0) sent.i = (c.i ?? 0) + 7;
      else if (n === 1) sent.x = 100;
      else if (n === 2) sent.y = 9999;
      else if (n === 3) sent.y = 1.5;
      else if (n === 4) sent.key = "nonsense";
      else sent.member = 424242;
    }
    const text = (p.id ? "town " + p.id + " " : "") + JSON.stringify(sent);
    return this.act(text, () => command(this.w, p, sent), expect);
  }
  tick(n = 1, label = "tick", until = () => false) {
    const from = this.trace.length;
    this.trace.push(label);
    for (let i = 1; i <= n && !until(); i++) {
      tick(this.w, this.online);
      this.stats.ticks++;
      if (this.w.players.some((p) => p.buildings.some((b) => b.industry?.queue[0]?.load))) this.stats.loads++;
      this.trace[from] = label + " " + i;
      const after = moment(this.w);
      this.note(explain(this.w, this.last, after, true));
      this.last = after;
      this.ticking = true;
      this.verify();
      this.ticking = false;
    }
    audit(this.w);
  }
  private note(c: Causes) {
    for (const name of c.names) {
      const kind = name.replace(/ ?-?\d+/g, "");
      this.stats.causes[kind] = (this.stats.causes[kind] ?? 0) + 1;
    }
  }
  // Walk there as a click on the map would. A spoiled command may stay put.
  approach(at: Point, p: Player = this.p) {
    if (this.spoil % 2 || p.dead || dist(p, at) < 100) return;
    this.trace.push(`walk to ${Math.round(at.x)},${Math.round(at.y)}`);
    command(this.w, p, { op: "go", x: at.x, y: at.y, key: "" });
    this.last = moment(this.w);
    this.tick(200, "walking", () => !p.target);
  }
  // Accept a change the test itself made to the world.
  rebase() {
    this.last = moment(this.w);
  }
  reload(restore?: (w: World) => World) {
    const before = this.last.totals;
    this.trace.push("reload");
    if (restore) this.w = restore(this.w);
    else {
      this.run = decodeRun(encodeRun(this.run!));
      this.w = this.run.world;
    }
    this.last = moment(this.w);
    const wrong = minus(this.last.totals, before);
    if (Object.keys(wrong).length) throw Error("Reload changed " + show(wrong));
    audit(this.w);
    this.verify();
  }
}

// Returns whether the command took effect, or undefined when there was
// nothing to aim it at.
export type Action = (play: Play, a: number, b: number, c: number) => boolean | undefined | void;
export class Step implements fc.Command<object, Play> {
  constructor(
    readonly name: string,
    readonly action: Action,
    readonly args: [number, number, number],
    readonly spoil: number,
  ) {}
  check = () => true;
  run(_: object, play: Play) {
    // Two in twenty commands are broken, half of those sent from the wrong place.
    play.spoil = this.spoil >= 18 ? this.args[2] + 1 : 0;
    const spoiled = !!play.spoil;
    play.trace.push("· " + this.name);
    const worked = this.action(play, ...this.args);
    play.spoil = 0;
    if (worked === undefined) return;
    const tally = spoiled ? play.stats.spoiled : (play.stats.actions[this.name] ??= { tried: 0, worked: 0 });
    tally.tried++;
    if (worked) tally.worked++;
    else if (!spoiled) {
      const why = this.name + ": " + play.p.notice.replace(/\d+/g, "#");
      play.stats.refused[why] = (play.stats.refused[why] ?? 0) + 1;
    }
  }
  toString = () => `${this.name}(${this.args}${this.spoil >= 18 ? " spoiled" : ""})`;
}
export type Menu = Record<string, [weight: number, action: Action]>;
export type Suite = { start: () => { play: (stats: Stats) => Play; finish?: (play: Play) => void }; menu: Menu };
export type Options = { runs: number; seed: number; length?: number; replayPath?: string; path?: string; quick?: boolean };

export async function explore(suite: Suite, { runs, seed, length = 40, replayPath, path, quick }: Options) {
  const stats = newStats();
  const steps = Object.entries(suite.menu).flatMap(([name, [weight, action]]) => {
    const step = fc
      .tuple(fc.tuple(fc.nat(23), fc.nat(23), fc.nat(23)), fc.nat(19))
      .map(([args, spoil]) => new Step(name, action, args, spoil));
    return Array.from({ length: weight }, () => step);
  });
  let failure: { message: string; trace: string[] } | undefined;
  // Assertions are asynchronous in this version. Unawaited, every run passes.
  await fc.assert(
    fc.property(fc.commands(steps, { maxCommands: length, size: "max", replayPath }), (commands) => {
      stats.runs++;
      const { play: begin, finish } = suite.start();
      const play = begin(stats);
      try {
        fc.modelRun(() => ({ model: {}, real: play }), commands);
        if (finish) {
          play.trace.push("· finish");
          finish(play);
        }
      } catch (e) {
        // fast-check reports the arguments. This reports what they became.
        failure = { message: (e as Error).message, trace: play.trace };
        throw Error(failure.message + "\n  " + play.trace.join("\n  "), { cause: e });
      }
    }),
    { numRuns: runs, seed, path, endOnFailure: quick || !!path },
  );
  return stats;
}
export function report(name: string, s: Stats) {
  const all = Object.values(s.actions);
  const tried = all.reduce((n, a) => n + a.tried, 0),
    worked = all.reduce((n, a) => n + a.worked, 0);
  return { name, runs: s.runs, ticks: s.ticks, loads: s.loads, savedLoads: s.savedLoads, tried, worked, rate: worked / Math.max(1, tried), spoiled: s.spoiled };
}
