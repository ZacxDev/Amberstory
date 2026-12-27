import { readFileSync } from "node:fs";

// A synchronous external script applies the theme before CSS and Pixi load.
// The production CSP disallows inline scripts. Keep public/ for reviewed art.
export default {
  plugins: [{
    name: "amberstory-appearance",
    apply: "build",
    buildStart() {
      this.emitFile({
        type: "asset",
        fileName: "theme-init.js",
        source: readFileSync(new URL("./theme-init.mjs", import.meta.url), "utf8"),
      });
    },
  }, {
    name: "amberstory-appearance-head",
    transformIndexHtml(_, context) {
      const src = context.server ? "/theme-init.mjs" : "/theme-init.js";
      return [{tag:"script", attrs:{src}, injectTo:"head-prepend"}];
    },
  }],
};
