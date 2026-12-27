// Only visible changes should churn textures or remote appearance snapshots.
export function quiverCount(n = 0) {
  return n >= 15 ? 15 : n >= 5 ? 5 : n > 0 ? 1 : 0;
}

export function wearStage(fraction = 1) {
  return fraction <= 0.3 ? 2 : fraction <= 0.65 ? 1 : 0;
}
