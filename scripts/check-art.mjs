import { checkArt, rebuild, approved } from "./art.mjs";
checkArt();
if (process.argv.includes("--rebuild")) rebuild();
console.log(
  "Maple art OK · " +
    Object.keys(approved.originals).length +
    " originals · " +
    Object.keys(approved.sprites).length +
    " sheet sprites",
);
