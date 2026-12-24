// One clock drives the incoming motes, counters and fill. A roll-over pauses
// briefly at a full bar before the new level starts at its own threshold.
export type Progress = {
  level: number;
  current: number;
  required: number;
  percent: number;
};
export type Measure = (total: number) => Progress;
export function xpFlight(
  from: number,
  to: number,
  measure: Measure,
  quest: boolean,
) {
  const levels = measure(to).level - measure(from).level;
  const travel = quest ? 440 : levels ? 290 : 0;
  const fill = (quest ? 490 : 235) + Math.min(levels, 4) * 155;
  const count = quest || levels ? 8 : 0;
  // A pathological imported jump must not allocate a table of every level.
  const wraps: number[] = [];
  if (levels <= 8) {
    for (let xp = from; xp < to;) {
      const { current, required } = measure(xp);
      xp += required - current;
      if (xp <= to) wraps.push(xp);
    }
  }
  function sample(elapsed: number) {
    let phase = Math.min(1, Math.max(0, (elapsed - travel) / fill));
    if (phase === 1) return { ...measure(to), total: to };
    const hold = 62 / fill;
    const span = 1 - hold * wraps.length;
    // Split the fill in proportion to actual XP. Only the short crest at
    // 100% belongs to the previous level.
    for (const boundary of wraps) {
      const edge = span * ((boundary - from) / (to - from));
      if (phase < edge) break;
      if (phase < edge + hold) {
        const { level, required } = measure(boundary - 1);
        return {
          level,
          current: required,
          required,
          percent: 100,
          total: boundary,
        };
      }
      phase -= hold;
    }
    const total = from + ((to - from) * phase) / span;
    const whole = Math.floor(total);
    const progress = measure(whole);
    return {
      ...progress,
      total: whole,
      percent: progress.percent + (100 * (total - whole)) / progress.required,
    };
  }
  return { travel, fill, count, sample };
}
