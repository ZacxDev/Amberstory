// Static lookup data only. Availability is calculated separately for the active character.
export type Formula = {
  id: string;
  name: string;
  output: string;
  inputs: Record<string, number>;
  category: string;
  group: string;
  station: string;
  tags: string;
  tier: number;
};
export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// One insertion, deletion, substitution or adjacent transposition.
function near(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  if (b.length < a.length) return a.slice(i + 1) === b.slice(i);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}

export function indexRecipes<T extends Formula>(
  rows: T[],
  labels: Record<string, string>,
  sources: Record<string, string>,
) {
  const byId = new Map<string, T>(),
    makes = new Map<string, T[]>(),
    uses = new Map<string, T[]>();
  function add(map: Map<string, T[]>, key: string, row: T) {
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(row);
  }
  for (const row of rows) {
    if (!row.id || byId.has(row.id)) throw Error("Duplicate recipe " + row.id);
    byId.set(row.id, row);
    add(makes, row.output, row);
    for (const [k, n] of Object.entries(row.inputs)) {
      if (!Object.hasOwn(labels, k) || !Number.isInteger(n) || n < 1)
        throw Error("Invalid ingredient " + k + " in " + row.id);
      add(uses, k, row);
    }
  }
  const closure = new Map<string, Set<string>>(),
    visiting = new Set<string>();
  function ingredients(row: T): Set<string> {
    if (visiting.has(row.id)) throw Error("Circular recipe " + row.id);
    const cached = closure.get(row.id);
    if (cached) return cached;
    visiting.add(row.id);
    const all = new Set(Object.keys(row.inputs));
    for (const k of Object.keys(row.inputs)) {
      if (!makes.has(k) && !sources[k]) throw Error("No source for " + k);
      for (const child of makes.get(k) ?? [])
        for (const input of ingredients(child)) all.add(input);
    }
    visiting.delete(row.id);
    closure.set(row.id, all);
    return all;
  }
  const documents = rows.map((row) => {
    const name = normalize(row.name);
    const body = normalize(
      [
        name,
        row.station,
        row.tags,
        row.category,
        row.group,
        "tier " + row.tier,
        ...Array.from(ingredients(row), (k) => labels[k]),
      ].join(" "),
    );
    return { row, name, body, words: body.split(" ") };
  });
  function search(query: string) {
    const q = normalize(query);
    if (!q) return rows;
    const terms = q.split(" ");
    const found: { row: T; rank: number }[] = [];
    outer: for (const d of documents) {
      let rank =
        d.name === q
          ? 0
          : d.name.startsWith(q)
            ? 1
            : d.name.includes(q)
              ? 2
              : 3;
      for (const t of terms) {
        if (d.body.includes(t)) continue;
        if (!d.words.some((word) => near(t, word))) continue outer;
        rank += 5;
      }
      found.push({ row: d.row, rank });
    }
    return found.sort((a, b) => a.rank - b.rank).map((x) => x.row);
  }
  return { byId, makes, uses, search, ingredients };
}
