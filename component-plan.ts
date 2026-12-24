// Each step is one batch. A batch can produce several different components
// together (e.g. a flake and a core). Repeated entries represent quantities.
// Steps are ordered from preparation to assembly, with one producer per part.
export type ProcessStep = {
  readonly inputs: readonly string[];
  readonly outputs: readonly string[];
};

export function planComponents<Raw extends string>(
  steps: readonly ProcessStep[],
  target: string,
  raw: readonly Raw[],
  // A null replacement means we retain that component from the old item.
  substitutions: Readonly<Partial<Record<string, Raw | null>>> = {},
) {
  const materials = new Set<string>(raw);
  const demand = new Map<string, number>([[target, 1]]);
  const cost: Partial<Record<Raw, number>> = {};
  const batches = steps.map(() => 0);
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    const yields = new Map<string, number>();
    for (const part of step.outputs) yields.set(part, (yields.get(part) ?? 0) + 1);
    for (const [part, n] of yields) {
      batches[i] = Math.max(batches[i], Math.ceil((demand.get(part) ?? 0) / n));
      demand.delete(part);
    }
    if (!batches[i]) continue;
    for (const input of step.inputs) {
      const part = Object.hasOwn(substitutions, input) ? substitutions[input] : input;
      if (part === null || part === undefined) continue;
      if (materials.has(part)) {
        const key = part as Raw;
        cost[key] = (cost[key] ?? 0) + batches[i];
      } else demand.set(part, (demand.get(part) ?? 0) + batches[i]);
    }
  }
  if (demand.size) throw new Error("Unresolved components: " + [...demand.keys()].join(", "));
  return { cost, batches };
}
