import { chapters, chapterFor } from "./chapters.ts";
import type { QuestEdge } from "./quest-graph.ts";
import type { QuestId } from "./quest-rewards.ts";

export type MapLink = { from: string; to: string; alternative: boolean };
export const groupId = (id: QuestId) =>
  "chapter-" + chapters.indexOf(chapterFor(id));

// Collapse only the visible nodes. A chapter can contain both an early
// prerequisite and a late reward, so the compressed graph can have cycles.
export function foldGraph(
  ids: QuestId[],
  edges: QuestEdge[],
  folded: Set<string>,
) {
  const key = (id: QuestId) => (folded.has(groupId(id)) ? groupId(id) : id);
  const groups = new Map<string, QuestId[]>(),
    links = new Map<string, MapLink>();
  for (const id of ids) {
    const k = key(id);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(id);
  }
  for (const edge of edges) {
    const from = key(edge.from),
      to = key(edge.to),
      pair = from + ">" + to;
    if (
      from === to ||
      !groups.get(from)?.includes(edge.from) ||
      !groups.get(to)?.includes(edge.to)
    )
      continue;
    links.set(pair, {
      from,
      to,
      alternative: edge.alternative && (links.get(pair)?.alternative ?? true),
    });
  }
  return { groups, links: [...links.values()] };
}

type Vertex = {
  id: string;
  rank: number;
  row: number;
  next: Vertex[];
  prev: Vertex[];
};
function vertex(id: string, rank = 0): Vertex {
  return { id, rank, row: 0, next: [], prev: [] };
}
export function layout(ids: string[], links: MapLink[], overview = false) {
  const cardWidth = overview ? 132 : 196,
    cardHeight = overview ? 124 : 84;
  const gap = overview ? 44 : 82,
    lane = cardHeight + 30,
    stride = cardWidth + gap;
  const margin = overview ? 28 : 52;
  const vertices = new Map(ids.map((id) => [id, vertex(id)]));
  const visiting = new Set<string>(),
    done = new Set<string>(),
    back = new Set<MapLink>();
  const order: Vertex[] = [];
  function walk(v: Vertex) {
    if (done.has(v.id)) return;
    visiting.add(v.id);
    for (const e of links) {
      if (e.from !== v.id) continue;
      if (visiting.has(e.to)) back.add(e);
      else walk(vertices.get(e.to)!);
    }
    visiting.delete(v.id);
    done.add(v.id);
    order.push(v);
  }
  for (const v of vertices.values()) walk(v);
  for (const v of order.reverse())
    for (const e of links)
      if (e.from === v.id && !back.has(e)) {
        const target = vertices.get(e.to)!;
        target.rank = Math.max(target.rank, v.rank + 1);
      }
  const columns = Array.from(
    { length: 1 + Math.max(0, ...order.map((v) => v.rank)) },
    () => [] as Vertex[],
  );
  for (const v of vertices.values()) columns[v.rank].push(v);

  // Reserve space in every intervening column so long paths cannot run
  // underneath unrelated cards, even at joins across chapter boundaries.
  const routes = links.map((e) => {
    const start = vertices.get(e.from)!,
      end = vertices.get(e.to)!;
    const route = [start];
    if (!back.has(e)) {
      for (let i = start.rank + 1; i < end.rank; i++) {
        const point = vertex("", i);
        columns[i].push(point);
        route.push(point);
      }
      route.push(end);
      for (let i = 1; i < route.length; i++) {
        route[i - 1].next.push(route[i]);
        route[i].prev.push(route[i - 1]);
      }
    }
    return { e, route, end };
  });
  const span = (v: Vertex) => (v.id ? lane : 26);
  const heightOf = (col: Vertex[]) => col.reduce((n, v) => n + span(v), 0);
  const rows = Math.max(1, ...columns.map(heightOf));
  function place(col: Vertex[]) {
    let offset = (rows - heightOf(col)) / 2;
    for (const v of col) {
      v.row = offset + span(v) / 2 - lane / 2;
      offset += span(v);
    }
  }
  columns.forEach(place);
  for (let pass = 0; pass < 6; pass++) {
    const forward = pass % 2 === 0;
    const mean = (v: Vertex) => {
      const near = forward ? v.prev : v.next;
      return near.length
        ? near.reduce((sum, a) => sum + a.row, 0) / near.length
        : v.row;
    };
    for (const col of forward ? columns : [...columns].reverse()) {
      col.sort((a, b) => mean(a) - mean(b));
      place(col);
    }
  }
  const x = (v: Vertex) => margin + v.rank * stride,
    y = (v: Vertex) => 40 + back.size * 14 + v.row;
  const nodes = Array.from(vertices.values(), (v) => ({
    id: v.id,
    x: x(v),
    y: y(v),
  }));
  let upper = 0;
  const paths = routes.map(({ e, route, end }) => {
    const start = route[0];
    let a = x(start) + cardWidth,
      b = y(start) + cardHeight / 2;
    let d = "M" + a + " " + b;
    if (back.has(e)) {
      const top = 18 + 14 * upper++;
      d +=
        "h24 V" +
        top +
        " H" +
        (x(end) - 24) +
        " V" +
        (y(end) + cardHeight / 2) +
        " h22";
    } else
      for (const v of route.slice(1)) {
        const left = x(v) - 2,
          mid = y(v) + cardHeight / 2;
        d +=
          " C" +
          (a + gap / 2) +
          " " +
          b +
          " " +
          (left - gap / 2) +
          " " +
          mid +
          " " +
          left +
          " " +
          mid;
        a = x(v) + cardWidth;
        b = mid;
        if (!v.id) d += " H" + a;
      }
    return { ...e, d };
  });
  return {
    nodes,
    paths,
    cardWidth,
    cardHeight,
    width: margin * 2 + (columns.length - 1) * stride + cardWidth,
    height: 80 + back.size * 14 + rows - lane + cardHeight,
  };
}
