export type Crop = "barley" | "peas" | "flax";
export type Planting = Crop | "fallow";
export type Soil = {
  id: number;
  name: string;
  fertility: number;
  history: Crop[];
  plan: Planting[]; // repeating by spring/summer/autumn, winter always rests
  crop?: Crop;
  sown?: number;
  ripe?: number;
  tilled: boolean;
  debris: boolean;
  weeds: boolean;
  treated: boolean;
  lastSeason?: number; // absolute planting season, waits if already planted
};
export type Work = "clear" | "till" | "sow" | "weed" | "harvest" | "compost";
export type FarmState = {
  operator?: number;
  scraps?: number;
  savedSoil?: Record<number, Pick<Soil, "fertility" | "history" | "treated">>;
  established: boolean;
  fallback: "idle" | "food" | "wood" | "stone" | "fiber";
  grazer?: {
    day: number;
    kind: "rabbit" | "boar";
    index: number;
    cell: number;
  };
  mixing?: boolean;
  work?: Work;
  tiles: Record<number, Soil>;
  seeds: Record<Crop, number>;
  compost: number;
  hoe: number;
  queue: number[];
  progress: number;
  harvested: Record<Crop, number>;
  stolen: number;
  eaten: number;
  damaged: number;
  labor: number;
  fallbackTicks?: number;
};
