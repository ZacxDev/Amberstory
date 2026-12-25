// Five adjoining, irregular cuts through the original painted deposit.
// Retain the original bounds so all edges meet at the instant of impact.
const cuts = [
  [
    [0, 0],
    [0.46, 0],
    [0.35, 0.38],
    [0.44, 0.52],
    [0, 0.7],
  ],
  [
    [0.46, 0],
    [1, 0],
    [0.69, 0.48],
    [0.44, 0.52],
    [0.35, 0.38],
  ],
  [
    [0, 0.7],
    [0.44, 0.52],
    [0.31, 1],
    [0, 1],
  ],
  [
    [0.44, 0.52],
    [0.69, 0.48],
    [0.74, 0.7],
    [0.59, 1],
    [0.31, 1],
  ],
  [
    [1, 0],
    [1, 1],
    [0.59, 1],
    [0.74, 0.7],
    [0.69, 0.48],
  ],
];
export function rockFragment(image: HTMLImageElement, index: number) {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d")!;
  for (const [x, y] of cuts[index])
    ctx.lineTo(x * image.width, y * image.height);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(image, 0, 0);
  return canvas;
}
