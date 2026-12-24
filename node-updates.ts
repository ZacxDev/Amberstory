import type { World } from "./world.ts";

// Full node snapshots establish the shared layout once. Between snapshots,
// send the absolute maturity tick so clients render the same growth stage.
export function nodeChanges(nodes: World["nodes"]) {
  const changes: number[] = [];
  nodes.forEach((n, i) => {
    if (n.hits || n.ready) changes.push(i, n.hits, n.ready);
  });
  return changes;
}
export function applyNodeChanges(nodes: World["nodes"], changes: number[]) {
  for (const n of nodes) {
    n.hits = 0;
    n.ready = 0;
  }
  for (let i = 0; i < changes.length; i += 3) {
    const n = nodes[changes[i]];
    n.hits = changes[i + 1];
    n.ready = changes[i + 2];
  }
}
