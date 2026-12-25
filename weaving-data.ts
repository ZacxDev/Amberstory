export const basketCost = { reed: 3, fern: 2 } as const;

// Append these patches after all legacy deposits. Keep some beyond the
// building footprint limit so a fully developed town can still weave.
const riverbank = [
  [-693, 98],
  [-629, 160],
  [-502, 288],
  [-411, 316],
  [-302, 338],
  [-192, 349],
  [24, 389],
  [151, 412],
] as const;
const forestEdge = [
  [-337, -340],
  [-290, -260],
  [-159, -275],
  [30, -248],
  [191, -270],
  [218, -345],
  [503, -253],
] as const;

type Spots = readonly (readonly [number, number])[];
function patches(zone: string, bank: Spots, forest: Spots) {
  const patch = (kind: "reed" | "fern", [x, y]: readonly [number, number]) => ({
    kind,
    x,
    y,
    zone,
    level: 1,
    ready: 0,
    hits: 0,
  });
  return [
    ...bank.map((at) => patch("reed", at)),
    ...forest.map((at) => patch("fern", at)),
  ];
}

export const weavingNodes = (zone: string) =>
  patches(zone, riverbank, forestEdge);

// Enough fiber for replacement cords when the grass at home is cut.
export const outskirtsGrass = [
  [-460, -20], [-320, 20], [-180, 40], [-500, 120],
  [-360, 160], [-160, 180], [-40, 100], [-240, -180],
  [-280, 280], [-80, -80],
] as const;

// Separate patches on the far side of the east path. Their indices follow
// every home map, including when the layout is appended to a saved world.
export function outskirtsNodes() {
  return patches(
    "Outskirts",
    [
      [-651, 132],
      [-463, 297],
      [-380, 315],
      [-305, 333],
      [-219, 343],
      [41, 386],
      [141, 412],
    ],
    [
      [-485, 56],
      [-364, -269],
      [-236, -275],
      [-80, -220],
      [4, -307],
      [241, -266],
      [394, -258],
    ],
  );
}
