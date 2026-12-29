import { pathId, pathsFor, type Surface } from "./paths";
import type { Player, World } from "./world";
import { region, type Region } from "./geography";
import { catalog, type Item, type Slot } from "./equipment";
import { isMineOre } from "./mining";
import type { LevelEffects } from "./level-effects";
import type { Impact } from "./feedback";

type Channel = "music" | "effects";
const enabled = {
  music: localStorage.getItem("maple.music") !== "off",
  effects: localStorage.getItem("maple.effects") !== "off",
};
export function volume(k: Channel) {
  const n=Number(localStorage.getItem("maple.volume."+k) ?? 100);
  return Number.isFinite(n) ? Math.min(100,Math.max(0,n)) : 100;
}
export function setVolume(k: Channel, level: number) {
  if(!Number.isFinite(level))return;
  localStorage.setItem("maple.volume."+k,String(Math.min(100,Math.max(0,level))));
  mixer?.mix(k);
  audioPrompt();
}
export function audioLabel(k: Channel) {
  return (
    (enabled[k] ? "Mute " : "Enable ") +
    (k === "music" ? "music" : "sound effects")
  );
}
let mixer: ReturnType<typeof createMixer> | undefined;
let landscape = "";
// Measure the local walker, including interpolated multiplayer snapshots.
// A zone change, checkpoint, teleport or roll must not make a burst of steps.
let lastFoot:
  | {
      id: number;
      zone: string;
      x: number;
      y: number;
      tick: number;
      distance: number;
    }
  | undefined;
export function footsteps(w: World, p: Player, initial: boolean) {
  const previous = lastFoot;
  lastFoot = { id: p.id, zone: p.zone, x: p.x, y: p.y, tick: w.t, distance: 0 };
  if (
    !previous ||
    initial ||
    p.dead ||
    p.zone.includes("/") ||
    previous.zone !== p.zone ||
    previous.id !== p.id ||
    w.t < previous.tick ||
    p.motion.jumpUntil > w.t ||
    p.motion.rollUntil > w.t ||
    document.hidden ||
    !enabled.effects ||
    !mixer
  )
    return;
  const gap = Math.hypot(p.x - previous.x, (p.y - previous.y) * 1.45);
  if (gap > 80) return;
  lastFoot.distance = previous.distance + gap;
  if (lastFoot.distance < 48) return;
  lastFoot.distance %= 48;
  const surface = pathsFor(w, p.zone)[pathId(p.x, p.y)];
  if (surface) mixer.footstep(surface);
}

export function regionAmbience(zone: string) {
  landscape = zone;
  mixer?.ambience(zone);
}
// Gamepad input is polled, so it may arrive without a pointer or key event.
// Some mobile browsers still need a physical tap to resume Web Audio.
let promptTimer: number | undefined;
function audible() {
  return (enabled.music && volume("music") > 0) ||
    (enabled.effects && volume("effects") > 0);
}
function audioPrompt() {
  const hint = document.getElementById("enable-audio");
  if (hint) hint.hidden = document.hidden || !mixer || mixer.ctx.state === "running" || !audible();
}
function unlock() {
  if (!window.AudioContext || document.hidden) return;
  if (!mixer) {
    mixer = createMixer();
    mixer.ctx.addEventListener("statechange", audioPrompt);
  }
  if (mixer.ctx.state !== "running") void mixer.ctx.resume().catch(audioPrompt);
}
export function controllerAudio() {
  if (mixer?.ctx.state === "running" || !audible()) return;
  unlock();
  if (mixer && promptTimer === undefined) {
    promptTimer = window.setTimeout(() => {
      promptTimer = undefined;
      audioPrompt();
    }, 900);
  }
}
window.addEventListener("pointerdown", unlock, true);
window.addEventListener("keydown", unlock, true);
window.addEventListener("pointerup", unlock, true);
document.getElementById("enable-audio")?.addEventListener("click", unlock);
document.addEventListener("visibilitychange", () => {
  if (!mixer) return;
  if (document.hidden) void mixer.ctx.suspend();
  else unlock();
});
export function toggleAudio(k: Channel) {
  enabled[k] = !enabled[k];
  localStorage.setItem("maple." + k, enabled[k] ? "on" : "off");
  mixer?.mix(k);
  audioPrompt();
}
const fieldEffects = [
  "fall", "hide", "cord", "cut", "roast", "pelt", "tuft", "pluck", "slice", "bone", "antler", "feather", "blade",
] as const;
type FieldEffect = typeof fieldEffects[number];
export const fieldSound = (key:FieldEffect, knife = false, stroke = 0) => mixer?.field(key, knife, stroke);
export const goldSound = () => mixer?.coins();
export const sound = (e: Impact) => mixer?.play(e);
export const celebrateSound = (
  kind: "quest" | "player" | "town" | "skill",
  fx?: LevelEffects,
) => mixer?.fanfare(kind, fx);
export const beep = (hz = 520) => mixer?.tap(hz);

// "Lantern Brook" — 32 bars in 6/8. Bass, broken chords, then a
// breathy lead answered by a higher bell on the second pass.
const chords = [
  [38, 57, 61, 66, 69],
  [33, 56, 59, 64, 69],
  [35, 54, 57, 62, 66],
  [30, 52, 57, 61, 66],
  [31, 50, 57, 59, 66],
  [38, 54, 57, 62, 64],
  [40, 55, 59, 62, 66],
  [33, 52, 57, 59, 64],
  [35, 54, 57, 62, 66],
  [30, 52, 57, 61, 66],
  [31, 50, 57, 59, 62],
  [38, 54, 57, 61, 64],
  [40, 55, 59, 62, 66],
  [33, 52, 55, 61, 64],
  [38, 54, 57, 62, 64],
  [33, 52, 57, 59, 64],
];
const melody = [
  [0, 69, 74, 76, 78, 0],
  [76, 0, 0, 73, 0, 69],
  [71, 0, 74, 78, 0, 81],
  [0, 0, 78, 76, 0, 0],
  [74, 0, 0, 71, 69, 0],
  [66, 0, 69, 74, 0, 0],
  [71, 0, 0, 0, 74, 76],
  [0, 0, 0, 0, 0, 0],
  [78, 0, 81, 83, 0, 81],
  [78, 0, 0, 76, 73, 0],
  [74, 0, 71, 69, 0, 0],
  [0, 0, 66, 69, 0, 0],
  [67, 0, 71, 74, 0, 78],
  [76, 0, 0, 73, 0, 69],
  [74, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0],
];
// Rustle frequency, latch pitch and delay in seconds.
const equipmentSounds: Record<Slot, [number, number, number]> = {
  hat:[4200,360,0.062], body:[1550,275,0.093], pants:[2170,205,0.116],
  gloves:[3250,510,0.048], boots:[640,105,0.123], accessory:[5800,1740,0.036],
  ranged:[2300,380,0.055], spear:[2770,758,0.08], axe:[1040,450,0.051],
  pickaxe:[3850,940,0.06], hammer:[870,310,0.078],
};
function createMixer() {
  const ctx = new AudioContext();
  const buses = { music: ctx.createGain(), effects: ctx.createGain() };
  const fieldSamples = new Map<FieldEffect,AudioBuffer>();
  // Load the short Foley samples once, on the first user interaction.
  for (const key of fieldEffects) {
    void fetch(new URL(`./sounds/${key}.wav`,import.meta.url))
      .then(response=>response.arrayBuffer())
      .then(data=>ctx.decodeAudioData(data))
      .then(buffer=>fieldSamples.set(key,buffer))
      .catch(()=>{}); // A missing effect must never block input.
  }
  function field(key: FieldEffect, knife = false, stroke = 0) {
    if (!fieldSamples.has(key) || !enabled.effects || document.hidden) return;
    const gain = ctx.createGain();
    gain.connect(buses.effects);
    const nodes: AudioBufferSourceNode[] = [];
    const layer = (id: FieldEffect, volume: number, speed: number) => {
      const buffer = fieldSamples.get(id);
      if (!buffer) return;
      const node = ctx.createBufferSource(), level = ctx.createGain();
      node.buffer = buffer;
      node.playbackRate.value = speed;
      level.gain.value = volume;
      node.connect(level).connect(gain);
      node.start();
      nodes.push(node);
    };
    const pitch = stroke ? [1.04, 0.94, 1][stroke % 3] : 1;
    const rate = key === "antler" ? 0.65 : key === "bone" ? 0.84 : 1;
    layer(key, 1, pitch * rate * (knife ? 1.14 : 1));
    if (knife) layer("blade", 0.42, pitch * 1.3);
    return () => {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.004);
      for (const node of nodes) node.stop(ctx.currentTime + 0.02);
    };
  }
  function mix(k: Channel) {
    buses[k].gain.setTargetAtTime(enabled[k] ? volume(k) / 100 : 0, ctx.currentTime, 0.035);
  }
  for (const k of ["music", "effects"] as const) {
    buses[k].gain.value = 0;
    buses[k].connect(ctx.destination);
    mix(k);
  }
  const room = ctx.createGain(),
    echo = ctx.createDelay();
  echo.delayTime.value = 0.416;
  room.gain.value = 0.22;
  echo.connect(room).connect(echo);
  room.connect(buses.music);
  function envelope(
    node: AudioNode,
    bus: Channel,
    t: number,
    d: number,
    v: number,
    a = 0.005,
  ) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.00001, t + d);
    node.connect(g).connect(buses[bus]);
    if (bus === "music") g.connect(echo);
  }
  function tone(
    bus: Channel,
    t: number,
    hz: number,
    d: number,
    v: number,
    a = 0.005,
    end = hz,
    wave: OscillatorType = "sine",
  ) {
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(hz, t);
    if (hz !== end) o.frequency.exponentialRampToValueAtTime(end, t + d * 0.7);
    envelope(o, bus, t, d, v, a);
    o.start(t);
    o.stop(t + d);
  }
  const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
  let step = 0,
    next = ctx.currentTime + 0.08;
  function schedule() {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.03;
    while (next < ctx.currentTime + 0.55) {
      const bar = Math.floor(step / 6) % 16,
        beat = step % 6,
        second = step >= 96;
      const chord = chords[bar],
        lead = melody[bar][beat];
      if (enabled.music) {
        if (!beat) {
          tone("music", next, hz(chord[0]), 4.2, 0.065, 0.12);
          for (const n of chord.slice(1, 4))
            tone("music", next, hz(n), 4.6, 0.026, 0.46);
        }
        const n =
          chord[(second ? [2, 1, 3, 2, 4, 3] : [1, 2, 3, 4, 3, 2])[beat]];
        if (beat !== 5 || bar % 2 === 0) {
          tone("music", next, hz(n), 1.8, 0.036, 0.018, hz(n), "triangle");
          tone("music", next, hz(n) * 2.01, 0.7, 0.009);
        }
        if (lead) {
          tone("music", next, hz(lead), 2.3, 0.052, 0.085);
          tone("music", next, hz(lead) * 2, 1.2, 0.008, 0.09);
        } else if (second && beat === 4) {
          tone("music", next, hz(n + 12), 2.7, 0.021, 0.012);
        }
      }
      step = (step + 1) % 192;
      next += 0.32;
    }
  }
  schedule();
  setInterval(schedule, 140);
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  // Two very quiet bands of wind and rustling leaves. Ease between regional
  // mixes on the effects bus, and let both layers fall silent indoors.
  function breeze(frequency: number, speed: number) {
    const wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    wind.playbackRate.value = speed;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    const level = ctx.createGain();
    level.gain.value = 0;
    wind.connect(filter).connect(level).connect(buses.effects);
    wind.start();
    return level.gain;
  }
  const low = breeze(340, 0.24), high = breeze(1800, 0.57);
  const landscapeMix: Record<Region, [number, number]> = {
    town: [0.008, 0.004], Outskirts: [0.009, 0.008],
    Willowfen: [0.014, 0.006], Crossroads: [0.006, 0.003],
    Deepwood: [0.018, 0.004], Ridge: [0.012, 0.011],
  };
  function ambience(zone: string) {
    const [wind, leaves] = !zone || zone.includes("/") ? [0, 0] : landscapeMix[region(zone)];
    low.setTargetAtTime(wind, ctx.currentTime, 0.35);
    high.setTargetAtTime(leaves, ctx.currentTime, 0.35);
  }
  ambience(landscape);
  function noise(t: number, f: number, d: number, v: number) {
    const node = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    node.buffer = buffer;
    filter.type = "bandpass";
    filter.frequency.value = f;
    node.connect(filter);
    envelope(filter, "effects", t, d, v);
    node.start(t);
    node.stop(t + d);
  }
  let nextFootfall = 0;
  function footstep(surface: Surface) {
    const t = ctx.currentTime;
    if (t < nextFootfall || ctx.state !== "running") return;
    nextFootfall = t + 0.16;
    if (surface === "dirt") noise(t, 780, 0.082, 0.038);
    else if (surface === "boardwalk") {
      noise(t, 510, 0.07, 0.038);
      tone("effects", t, 218, 0.086, 0.016, 0.003, 132, "triangle");
    } else {
      noise(t, 1920, 0.042, 0.035);
      tone("effects", t, 340, 0.052, 0.009, 0.003, 228);
    }
  }
  // Two light strikes. The short, inharmonic upper partials give the
  // attack a metal edge while the second coin rings out above the first.
  function coins() {
    if (!enabled.effects || document.hidden) return;
    const t = ctx.currentTime;
    for (const [delay, pitch, length] of [
      [0, 1175, 0.19],
      [0.082, 1760, 0.36],
    ]) {
      const at = t + delay;
      noise(at, 4100, 0.027, 0.042);
      tone("effects", at, pitch, length, 0.074, 0.002);
      tone("effects", at, pitch * 2.41, length * 0.53, 0.024, 0.001);
      tone("effects", at, pitch * 3.86, 0.071, 0.012, 0.001);
    }
  }
  // A short fabric or handle movement, then the fastener, footfall or blade.
  // Removing a piece reverses the pitch contour and softens the landing.
  function equipSound(item: Item, removing: boolean, t: number) {
    const { slot, armor } = catalog[item];
    const [band, pitch, gap] = equipmentSounds[slot];
    const level = removing ? 0.68 : 1;
    const end = removing ? 0.62 : 1.22;
    noise(t, band, 0.105, 0.12 * level);
    noise(t + gap, band * 0.63, 0.069, 0.09 * level);
    if (item === "bow") {
      tone("effects", t + gap, 380, 0.18, 0.055, 0.003, 295 * end, "triangle");
    } else if (item === "club" || slot === "boots") {
      const hz = item === "club" ? 160 : 105;
      for (const at of [t, t + gap])
        tone("effects", at, hz, 0.082, 0.085 * level, 0.002, hz * 0.52);
    } else if (armor || ["spear","axe","hammer","pickaxe","accessory"].includes(slot)) {
      const hz = item === "flail" ? 1250 : pitch;
      for (const [i, ratio] of (item === "flail" ? [1,1.42,0.82] : [1,1.56]).entries())
        tone("effects", t + gap + i * 0.031, hz * ratio, 0.14, 0.041 * level, 0.002, hz * ratio * (removing ? 0.94 : 1.02));
    } else {
      tone("effects", t + gap, pitch, 0.067, 0.03 * level, 0.006, pitch * end, "triangle");
    }
  }
  function play(e: Impact) {
    if (!enabled.effects || document.hidden) return;
    const t = ctx.currentTime;
    const hit = (f: number, end: number, d: number, v: number, delay = 0) =>
      tone("effects", t + delay, f, d, v, 0.004, end);
    const pitch = 0.95 + Math.random() * 0.1;
    if (e.type === "equip") return equipSound(e.item, e.removing, t);
    if (e.type === "arrow") {
      noise(t, 3300, 0.14, 0.052);
      hit(450, 128, 0.13, 0.031);
    } else if (e.type === "jump" || e.type === "roll") {
      noise(t, e.type === "roll" ? 650 : 1350, 0.36, 0.11);
      if (e.type === "jump") hit(195, 410, 0.21, 0.047);
      hit(144, 71, 0.19, 0.067, e.type === "roll" ? 0.39 : 0.7);
    } else if (e.type === "build") {
      // A short mallet knock and the higher ring of the nail.
      noise(t, 1250, 0.085, 0.13);
      hit(215 * pitch, 78, 0.17, 0.16);
      hit(465 * pitch, 310, 0.105, 0.063);
      hit(1580 * pitch, 1520, 0.24, 0.024);
      if (e.final) {
        [392, 494, 587, 784, 988].forEach((f, i) => {
          const delay = 0.09 + i * 0.082;
          hit(f, f, 0.82, 0.053, delay);
          hit(f * 2, f * 2, 0.42, 0.012, delay);
        });
      }
    } else if (e.type === "craft") {
      if(e.item==="arrow"||e.item==="fletching"||e.item==="arrowShaft"||e.item==="arrowPoint"){
        // Dry feather brush, a cord pull and the clack of a finished bundle.
        if(e.item!=="arrowPoint"){
          noise(t,4700*pitch,.115,.044);
          noise(t+.066,2350*pitch,.076,.038);
        }
        if(e.item==="arrowPoint"||e.item==="arrowShaft")hit(1230*pitch,520,.041,.037,.022);
        if(e.item==="arrow")hit(315*pitch,560,.095,.036,.085);
        if(e.final)for(const [i,f] of [710,510,880,440].entries()){
          hit(f*pitch,f*.56,.055,.049,.11+i*.039);
          noise(t+.11+i*.039,1540,.033,.035);
        }
        return;
      }
      if (e.item === "food" && !e.final) return field("roast");
      if (e.final) {
        [523, 659, 784, 1047].forEach((f, i) =>
          hit(f, f, 0.6, 0.048, i * 0.085),
        );
      } else if (e.weaving) {
        // The scrape of a reed and the soft tap of the shuttle.
        noise(t, 2700 * pitch, 0.16, 0.063);
        noise(t + 0.18, 1550 * pitch, 0.13, 0.05);
        hit(410 * pitch, 204, 0.064, 0.061, 0.13);
      } else {
        noise(t, 1800, 0.08, 0.085);
        hit(280 * pitch, 95, 0.13, 0.11);
        hit(1120 * pitch, 1080, 0.21, 0.035);
        hit(540 * pitch, 320, 0.09, 0.04, 0.13);
      }
    } else if (e.type === "parry") {
      noise(t, 3800, 0.052, 0.086);
      hit(470, 210, 0.075, 0.08);
      hit(1480 * pitch, 1390 * pitch, 0.38, 0.055);
      hit(2260 * pitch, 2180 * pitch, 0.25, 0.035, 0.018);
    } else if (e.type === "latch") {
      // Metal catch, rising hinge and a soft wooden stop.
      noise(t, 3600, 0.055, 0.075);
      hit(1740, 980, 0.07, 0.042);
      hit(345, 590, 0.18, 0.023, 0.055);
      hit(192, 86, 0.16, 0.089, 0.224);
      noise(t + 0.225, 650, 0.095, 0.049);
    } else if (e.type === "treasure") {
      [523, 784, 1047, 1319].forEach((f, i) =>
        hit(f, f, 0.42, 0.041, 0.058 * i),
      );
    } else if (e.type === "pickup") {
      if (e.source === "gold") return; // Purse changes already play the coin sound.
      [659, 988, 1319].forEach((f, i) => hit(f, f, 0.44, 0.052, i * 0.075));
    } else if (e.type === "wildlife" && e.source === "boar") {
      noise(t, 810, 0.12, 0.08);
      hit(183 * pitch, 335, 0.18, 0.077);
      hit(225 * pitch, 130, 0.21, 0.067, 0.14);
    } else if (e.type === "wildlife") {
      noise(t, 3100, 0.32, 0.09);
      hit(e.source === "deer" ? 148 : 275, 85, 0.16, 0.07);
      hit(210, 95, 0.14, 0.055, 0.18);
    } else if (e.type === "combat" || e.type === "hurt") {
      noise(t, 1450, 0.21, 0.21);
      hit(
        e.type === "hurt" ? 145 : e.source === "slime" ? 510 : 290,
        66,
        0.24,
        0.15,
      );
      if (e.type === "combat" && e.source === "boar") {
        noise(t + 0.08, 650, 0.2, 0.12);
        hit(170 * pitch, 84, 0.19, 0.08, 0.08);
        hit(140 * pitch, 70, 0.13, 0.08, 0.23);
      }
      if (e.type === "combat" && e.final) {
        hit(392, 784, 0.36, 0.08, 0.09);
        hit(988, 988, 0.55, 0.05, 0.24);
      }
    } else if (e.type === "harvest") {
      if (e.source === "tree") {
        noise(t, 900, 0.15, 0.19);
        hit(240 * pitch, 112, 0.21, 0.16);
        hit(465 * pitch, 350, 0.1, 0.045);
      } else if (e.source === "rock" || e.source === "ore" || isMineOre(e.source)) {
        noise(t, 2300, 0.13, 0.15);
        const f = (e.source === "rock" ? 735 : 1175) * pitch;
        hit(f, f, 0.42, 0.058);
        hit(f * 1.54, f * 1.54, 0.24, 0.029);
        hit(190, 78, 0.15, 0.095);
      } else {
        noise(t, 3900, 0.29, 0.1);
        hit(385, 700, 0.17, 0.064);
      }
      if (e.final) {
        noise(t + 0.06, 640, 0.48, 0.17);
        hit(523, 659, 0.33, 0.07, 0.13);
        hit(784, 784, 0.45, 0.045, 0.23);
      }
    }
  }
  function fanfare(
    kind: "quest" | "player" | "town" | "skill",
    fx?: LevelEffects,
  ) {
    if (!enabled.effects || document.hidden) return;
    const t = ctx.currentTime;
    if (fx?.tier) {
      const skill = kind === "skill";
      const start = t + (skill ? 0.24 : 1.35);
      const harmony = skill ? [76, 81, 85, 88] : [74, 78, 81, 86, 90, 93];
      harmony
        .slice(0, fx.tier + 1)
        .forEach((note, i) =>
          tone("effects", start + i * 0.085, hz(note), 0.78, 0.022, 0.012),
        );
      if (fx.milestone) {
        for (const note of skill ? [69, 76, 81] : [50, 62, 69, 78, 86])
          tone(
            "effects",
            start + 0.55,
            hz(note),
            skill ? 0.82 : 1.25,
            0.026,
            0.04,
          );
      }
    }
    if (kind === "town") {
      // A peal of bells over an ascending D-major chord.
      for (const [i, n] of [57, 62, 66, 69, 74, 81, 86].entries()) {
        const at = t + i * 0.125;
        tone("effects", at, hz(n), 1.25, 0.057, 0.009);
        tone("effects", at, hz(n) * 2.01, 0.54, 0.021, 0.006);
      }
      for (const n of [50, 57, 62, 66, 74])
        tone("effects", t + 0.75, hz(n), 1.95, 0.036, 0.075, hz(n), "triangle");
      return;
    }
    if (kind !== "player") {
      const notes = kind === "quest" ? [523, 659, 784] : [880, 1319];
      notes.forEach((f, i) => tone("effects", t + i * 0.095, f, 0.48, 0.052));
      return;
    }
    // D major arpeggio, a held high D and a warm answering chord.
    [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => {
      const at = t + i * 0.104;
      tone(
        "effects",
        at,
        hz(n),
        i === 6 ? 1.6 : 0.55,
        0.065,
        0.012,
        hz(n),
        "triangle",
      );
      tone("effects", at, hz(n) * 2, 0.42, 0.019);
    });
    for (const n of [50, 57, 66, 69, 74]) {
      tone("effects", t + 0.62, hz(n), 1.85, 0.043, 0.07);
    }
    [93, 90, 86].forEach((n, i) =>
      tone("effects", t + 1.04 + i * 0.12, hz(n), 0.76, 0.022),
    );
  }
  return {
    ctx,
    field,
    mix,
    ambience,
    footstep,
    fanfare,
    coins,
    play,
    tap: (hz: number) => tone("effects", ctx.currentTime, hz, 0.16, 0.036),
  };
}
