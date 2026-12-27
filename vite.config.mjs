import { embeddedClient } from "./atlas-tools/viewer.mjs";
import { readFileSync } from "node:fs";

// A synchronous external script applies the theme before CSS and Pixi load.
// The production CSP disallows inline scripts. Keep public/ for reviewed art.
export default {
  plugins: [
    {
      name: "amberstory-embedded-atlas",
      apply: "serve",
      configureServer(server) {
        server.middlewares.use("/atlas-client.js", (_req, res) => {
          res.setHeader("Content-Type", "text/javascript");
          res.end(embeddedClient());
        });
      },
    },
    {
      name: "amberstory-appearance",
      apply: "build",
      buildStart() {
        this.emitFile({
          type: "asset",
          fileName: "atlas-client.js",
          source: embeddedClient(),
        });
        this.emitFile({
          type: "asset",
          fileName: "theme-init.js",
          source: readFileSync(
            new URL("./theme-init.mjs", import.meta.url),
            "utf8",
          ),
        });
      },
    },
    {
      name: "amberstory-appearance-head",
      transformIndexHtml(_, context) {
        const src = context.server ? "/theme-init.mjs" : "/theme-init.js";
        return [{ tag: "script", attrs: { src }, injectTo: "head-prepend" }];
      },
    },
  ],
};
