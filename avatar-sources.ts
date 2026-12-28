import { axeTemplate } from "./axe-model.ts";
import { toolSlots } from "./equipment.ts";
import { paintedName } from "./material-art.ts";

// Both the build and the runtime use this list. A saved resident may have
// any of these equipped on the first frame.
export const sheets = ["heads", "clothes", "gear", "bare", "hats", "base"];
export const implementsList = [
  "woodenSpear",
  "ironSpear",
  "bow",
  "reinforcedBow",
  "basket",
  "sickle",
  "hoe",
  "fletcherKnife",
]
  .map((id) => [id, paintedName("kit-" + id)])
  .concat(
    ["stone", "copper", "bronze"].flatMap((material) =>
      [
        "club",
        "flail",
        "weight",
        ...(material === "stone" ? [] : toolSlots),
      ].map((tool) => {
        const id = material + "-" + tool;
        return [id, id];
      }),
    ),
  );
export const avatarSources = [
  ...[...sheets, ...toolSlots].map((key) => "avatar-" + key),
  ...implementsList.map(([, source]) => source),
  ...Object.values(axeTemplate.parts).map(({ layer }) => layer),
  "basket",
  "reed",
  "branch",
  "pebble",
];
