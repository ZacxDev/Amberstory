// All legacy sprite commands use the same validated, staged exporter.
import {rebuild} from "./scripts/art.mjs";
rebuild(true);
console.log("Sprites exported. Review any changes with npm run art:review.");
