// All rectangles are in viewport pixels. Prefer a full-size side placement,
// then a vertical one. A small window may require a compact comparison.
type Bounds = Pick<DOMRect, "left" | "top" | "right" | "bottom">;
export function previewPosition(
  anchor: Bounds,
  w: number,
  h: number,
  vw: number,
  vh: number,
) {
  const gap = 10,
    pad = 7;
  const left = anchor.left - gap - pad,
    right = vw - anchor.right - gap - pad;
  const above = anchor.top - gap - pad,
    below = vh - anchor.bottom - gap - pad;
  const horizontal = Math.min(1, Math.max(left, right) / w, (vh - 2 * pad) / h);
  const vertical = Math.min(1, Math.max(above, below) / h, (vw - 2 * pad) / w);
  const side = horizontal >= vertical;
  const scale = Math.max(0, side ? horizontal : vertical);
  const width = w * scale,
    height = h * scale;
  const x = side
    ? left >= right
      ? anchor.left - gap - width
      : anchor.right + gap
    : Math.max(
        pad,
        Math.min(vw - width - pad, (anchor.left + anchor.right - width) / 2),
      );
  const y = side
    ? Math.max(pad, Math.min(vh - height - pad, anchor.top - 12))
    : above >= height || above >= below
      ? anchor.top - gap - height
      : anchor.bottom + gap;
  return { x, y, scale };
}
export function positionPreview(tip: HTMLElement, source: Element) {
  const anchor = source.getBoundingClientRect();
  tip.style.transform = "none";
  tip.style.maxHeight = "none";
  tip.style.left = tip.style.top = "0px";
  const { x, y, scale } = previewPosition(
    anchor,
    tip.offsetWidth,
    tip.offsetHeight,
    innerWidth,
    innerHeight,
  );
  tip.style.left = x + "px";
  tip.style.top = y + "px";
  tip.style.transformOrigin = "top left";
  tip.style.transform = "scale(" + scale + ")";
}
