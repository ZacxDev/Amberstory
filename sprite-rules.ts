// All wildlife sheets face left. A phase is one full stride in [0, 1).
export function animalPose(
  kind: "rabbit" | "deer" | "boar",
  left: boolean,
  phase: number,
  reduced: boolean,
) {
  const step = reduced ? 0 : phase;
  const frame = Math.floor(step * 4);
  const lift =
    kind === "rabbit"
      ? Math.sin(Math.PI * step) ** 2 * 8
      : kind === "deer"
        ? Math.sin(2 * Math.PI * step) ** 2 * 2
        : 0;
  return {
    texture: kind === "boar" && !frame ? kind : kind + frame,
    scaleX: left ? 1 : -1,
    lift,
  };
}

export function maskColumn(u: number, width: number, scaleX: number) {
  const x = Math.floor(u * width);
  return scaleX < 0 ? width - 1 - x : x;
}
